import { and, desc, eq, sql } from 'drizzle-orm'
import type { DB } from '@/db/client'
import { user } from '@/features/auth/auth.schema'
import { catalogServices, findService, normalizeEmail, type CatalogService } from './catalog'
import { catalogPurchase, waffoWebhookEvents } from './catalog.schema'
import { activeSlugs, hasService } from './entitlement'
import { catalogHooks, runCatalogHooks, type CatalogHooks, type CatalogTransition } from './hooks'
import type { CatalogDomainEvent, CatalogPurchaseEvent } from './waffo-event'

const STALE_CLAIM_MS = 60_000

export interface CatalogPurchaseRow {
  orderId: string
  serviceSlug: string | null
  buyerEmail: string
  userId: string | null
  status: string
  mode: string
  productName: string | null
  eventId: string | null
  amount: string | null
  currency: string | null
  createdAt: Date
}

export type AttachResult =
  | { ok: true }
  | { ok: false; reason: 'missing' | 'revoked' | 'unmatched' | 'no-user' }

function markerWhere(event: CatalogPurchaseEvent) {
  return and(
    eq(waffoWebhookEvents.mode, event.mode),
    eq(waffoWebhookEvents.eventType, event.eventType),
    eq(waffoWebhookEvents.eventId, event.eventId),
  )
}

async function findUserByEmail(db: DB, email: string): Promise<{ id: string; email: string } | null> {
  const normalized = normalizeEmail(email)
  const rows = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(sql`lower(${user.email}) = ${normalized}`)
  return rows[0] ?? null
}

async function insertPurchase(
  db: DB,
  event: CatalogPurchaseEvent,
  status: 'unclaimed' | 'active' | 'revoked' | 'unmatched',
  userId: string | null,
  now: number,
): Promise<boolean> {
  try {
    await db.insert(catalogPurchase).values({
      orderId: event.orderId,
      serviceSlug: event.serviceSlug,
      buyerEmail: event.buyerEmail,
      userId,
      status,
      mode: event.mode,
      productName: event.productName,
      paymentId: event.paymentId,
      eventId: event.eventId,
      amount: event.amount,
      currency: event.currency,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    })
    return true
  } catch (err) {
    const existing = await db.select({ orderId: catalogPurchase.orderId }).from(catalogPurchase).where(eq(catalogPurchase.orderId, event.orderId))
    if (existing[0]) return false
    throw err
  }
}

/** Apply one translated event. Same order id is written once; a prior revoke wins over a late payment. */
export async function applyCatalogEvent(
  db: DB,
  event: CatalogDomainEvent,
  now: number,
  services: readonly CatalogService[] = catalogServices,
): Promise<CatalogTransition | null> {
  if (event.type === 'ignored') return null
  const rows = await db.select().from(catalogPurchase).where(eq(catalogPurchase.orderId, event.orderId))
  const row = rows[0]

  if (event.type === 'purchase.refunded') {
    if (!row) {
      await insertPurchase(db, event, 'revoked', null, now)
      return null
    }
    if (row.status === 'revoked') return null
    await db.update(catalogPurchase).set({
      status: 'revoked',
      eventId: event.eventId,
      updatedAt: new Date(now),
    }).where(eq(catalogPurchase.orderId, row.orderId))
    return {
      kind: 'revoked',
      userId: row.userId,
      email: row.buyerEmail,
      slug: row.serviceSlug,
      orderId: row.orderId,
    }
  }

  if (row) return null
  const service = event.serviceSlug ? findService(event.serviceSlug, services) : undefined
  if (!service) {
    await insertPurchase(db, event, 'unmatched', null, now)
    return null
  }
  const account = await findUserByEmail(db, event.buyerEmail)
  if (!account) {
    await insertPurchase(db, event, 'unclaimed', null, now)
    return null
  }
  const inserted = await insertPurchase(db, event, 'active', account.id, now)
  if (!inserted) return null
  return { kind: 'activated', userId: account.id, email: event.buyerEmail, slug: service.slug, orderId: event.orderId }
}

export async function handleCatalogWebhook(
  db: DB,
  event: CatalogDomainEvent,
  now: number,
  options?: {
    services?: readonly CatalogService[]
    hooks?: CatalogHooks
    apply?: typeof applyCatalogEvent
  },
): Promise<number> {
  if (event.type === 'ignored') return 200
  const services = options?.services ?? catalogServices
  const hooks = options?.hooks ?? catalogHooks
  const apply = options?.apply ?? applyCatalogEvent
  try {
    await db.insert(waffoWebhookEvents).values({
      mode: event.mode,
      eventType: event.eventType,
      eventId: event.eventId,
      processedAt: new Date(now),
      status: 'pending',
    })
  } catch {
    const markers = await db.select().from(waffoWebhookEvents).where(markerWhere(event))
    const marker = markers[0]
    if (!marker) return 500
    if (marker.status === 'done') return 200
    if (now - marker.processedAt.getTime() < STALE_CLAIM_MS) return 500
    await db.update(waffoWebhookEvents).set({ processedAt: new Date(now) }).where(markerWhere(event))
  }

  let transition: CatalogTransition | null
  try {
    transition = await apply(db, event, now, services)
  } catch {
    try { await db.delete(waffoWebhookEvents).where(markerWhere(event)) } catch { /* retry must be able to claim again */ }
    return 500
  }
  try {
    await db.update(waffoWebhookEvents).set({ status: 'done' }).where(markerWhere(event))
  } catch (err) {
    console.error('[catalog] failed to finalize webhook marker', err)
  }
  if (transition) await runCatalogHooks(transition, hooks)
  return 200
}

/** Attach every unclaimed purchase for this email. Safe to call on every sign-in. */
export async function claimPurchasesForUser(
  db: DB,
  account: { id: string; email: string },
  now: number,
  services: readonly CatalogService[] = catalogServices,
  hooks: CatalogHooks = catalogHooks,
): Promise<CatalogTransition[]> {
  const email = normalizeEmail(account.email)
  const rows = await db.select().from(catalogPurchase).where(and(
    eq(catalogPurchase.buyerEmail, email),
    eq(catalogPurchase.status, 'unclaimed'),
  ))
  const transitions: CatalogTransition[] = []
  for (const row of rows) {
    if (!row.serviceSlug || !findService(row.serviceSlug, services)) continue
    await db.update(catalogPurchase).set({
      userId: account.id,
      status: 'active',
      updatedAt: new Date(now),
    }).where(and(eq(catalogPurchase.orderId, row.orderId), eq(catalogPurchase.status, 'unclaimed')))
    const transition: CatalogTransition = {
      kind: 'activated',
      userId: account.id,
      email,
      slug: row.serviceSlug,
      orderId: row.orderId,
    }
    transitions.push(transition)
    await runCatalogHooks(transition, hooks)
  }
  return transitions
}

export async function claimPurchasesForUserId(db: DB, userId: string, now: number): Promise<void> {
  const rows = await db.select({ id: user.id, email: user.email }).from(user).where(eq(user.id, userId))
  const account = rows[0]
  if (!account) return
  await claimPurchasesForUser(db, account, now)
}

/** Account deletion drops the user id. A later signup with the same email can claim again. */
export async function releasePurchasesForUser(db: DB, userId: string, now: number): Promise<void> {
  await db.update(catalogPurchase).set({
    userId: null,
    status: 'unclaimed',
    updatedAt: new Date(now),
  }).where(and(eq(catalogPurchase.userId, userId), eq(catalogPurchase.status, 'active')))
}

export async function listActiveSlugsForUser(
  db: DB,
  userId: string,
  services: readonly CatalogService[] = catalogServices,
): Promise<string[]> {
  const rows = await db.select({
    serviceSlug: catalogPurchase.serviceSlug,
    status: catalogPurchase.status,
  }).from(catalogPurchase).where(and(eq(catalogPurchase.userId, userId), eq(catalogPurchase.status, 'active')))
  return activeSlugs(rows, services)
}

export async function userHasService(
  db: DB,
  userId: string,
  slug: string,
  services: readonly CatalogService[] = catalogServices,
): Promise<boolean> {
  const slugs = await listActiveSlugsForUser(db, userId, services)
  return hasService(slugs, slug, services)
}

export async function listPurchases(
  db: DB,
  params: { page: number; pageSize: number },
): Promise<{ rows: CatalogPurchaseRow[]; total: number }> {
  const rows = await db.select().from(catalogPurchase)
    .orderBy(desc(catalogPurchase.createdAt))
    .limit(params.pageSize)
    .offset(params.page * params.pageSize)
  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(catalogPurchase)
  return {
    rows: rows.map((row) => ({
      orderId: row.orderId,
      serviceSlug: row.serviceSlug,
      buyerEmail: row.buyerEmail,
      userId: row.userId,
      status: row.status,
      mode: row.mode,
      productName: row.productName,
      eventId: row.eventId,
      amount: row.amount,
      currency: row.currency,
      createdAt: row.createdAt,
    })),
    total: Number(count),
  }
}

export async function attachPurchase(db: DB, orderId: string, now: number): Promise<AttachResult> {
  const rows = await db.select().from(catalogPurchase).where(eq(catalogPurchase.orderId, orderId))
  const row = rows[0]
  if (!row) return { ok: false, reason: 'missing' }
  if (row.status === 'revoked') return { ok: false, reason: 'revoked' }
  if (row.status === 'unmatched' || !row.serviceSlug || !findService(row.serviceSlug)) {
    return { ok: false, reason: 'unmatched' }
  }
  if (row.status === 'active' && row.userId) return { ok: true }
  const account = await findUserByEmail(db, row.buyerEmail)
  if (!account) return { ok: false, reason: 'no-user' }
  await claimPurchasesForUser(db, account, now)
  return { ok: true }
}

export async function revokePurchase(db: DB, orderId: string, now: number): Promise<AttachResult> {
  const rows = await db.select().from(catalogPurchase).where(eq(catalogPurchase.orderId, orderId))
  const row = rows[0]
  if (!row) return { ok: false, reason: 'missing' }
  if (row.status === 'revoked') return { ok: true }
  await db.update(catalogPurchase).set({ status: 'revoked', updatedAt: new Date(now) }).where(eq(catalogPurchase.orderId, orderId))
  await runCatalogHooks({
    kind: 'revoked',
    userId: row.userId,
    email: row.buyerEmail,
    slug: row.serviceSlug,
    orderId: row.orderId,
  })
  return { ok: true }
}
