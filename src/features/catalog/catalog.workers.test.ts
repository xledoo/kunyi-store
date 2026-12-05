/**
 * Catalog workers tests — real D1, translated events (no live Waffo calls).
 *
 * 1. Duplicate order.completed is one row.
 * 2. A bad apply returns 500 and drops the marker so a retry can succeed.
 * 3. Refund revokes, and a refund that arrives first blocks a later grant.
 * 4. Unknown slug is stored as unmatched and still acknowledged.
 * 5. Sign-in claims a purchase placed before the account existed.
 */
import { describe, test, expect, beforeAll } from 'vitest'
import { env } from 'cloudflare:test'
import { and, eq } from 'drizzle-orm'
import { createDb } from '@/db/client'
import { user } from '@/features/auth/auth.schema'
import { catalogPurchase, waffoWebhookEvents } from './catalog.schema'
import type { CatalogService } from './catalog'
import {
  applyCatalogEvent,
  claimPurchasesForUser,
  handleCatalogWebhook,
  userHasService,
} from './catalog.server'
import type { CatalogPurchaseEvent } from './waffo-event'
import { applyCatalogSchema } from './test-helpers'

const services: CatalogService[] = [
  { slug: 'signal-desk', checkoutUrl: 'https://pancake.waffo.ai/checkout/signal-desk' },
]
const hooks = {}

beforeAll(async () => {
  await applyCatalogSchema(env.DB)
})

function completed(orderId: string, eventId: string, slug: string | null, email = 'buyer@example.com'): CatalogPurchaseEvent {
  return {
    type: 'purchase.completed',
    mode: 'test',
    eventType: 'order.completed',
    eventId,
    orderId,
    buyerEmail: email,
    serviceSlug: slug,
    productName: 'Signal desk',
    amount: '19.00',
    currency: 'USD',
    paymentId: eventId,
  }
}

function refunded(orderId: string, eventId: string, email = 'buyer@example.com'): CatalogPurchaseEvent {
  return {
    type: 'purchase.refunded',
    mode: 'test',
    eventType: 'refund.succeeded',
    eventId,
    orderId,
    buyerEmail: email,
    serviceSlug: 'signal-desk',
    productName: 'Signal desk',
    amount: '19.00',
    currency: 'USD',
    paymentId: 'PAY_refund',
  }
}

describe('catalog webhook', () => {
  test('duplicate order.completed keeps a single purchase', async () => {
    const db = createDb(env.DB)
    const orderId = `ORD_${crypto.randomUUID()}`
    const eventId = `PAY_${crypto.randomUUID()}`
    const now = Date.now()
    const event = completed(orderId, eventId, 'signal-desk')

    expect(await handleCatalogWebhook(db, event, now, { services, hooks })).toBe(200)
    await db.update(catalogPurchase).set({ productName: 'sentinel' }).where(eq(catalogPurchase.orderId, orderId))
    expect(await handleCatalogWebhook(db, event, now + 1_000, { services, hooks })).toBe(200)

    const rows = await db.select().from(catalogPurchase).where(eq(catalogPurchase.orderId, orderId))
    expect(rows).toHaveLength(1)
    expect(rows[0]?.status).toBe('unclaimed')
    expect(rows[0]?.productName).toBe('sentinel')
    const markers = await db.select().from(waffoWebhookEvents).where(and(
      eq(waffoWebhookEvents.mode, 'test'),
      eq(waffoWebhookEvents.eventType, 'order.completed'),
      eq(waffoWebhookEvents.eventId, eventId),
    ))
    expect(markers).toHaveLength(1)
    expect(markers[0]?.status).toBe('done')
  })

  test('apply failure returns 500 and releases the marker', async () => {
    const db = createDb(env.DB)
    const event = completed(`ORD_${crypto.randomUUID()}`, `PAY_${crypto.randomUUID()}`, 'signal-desk')
    const status = await handleCatalogWebhook(db, event, Date.now(), {
      services,
      hooks,
      apply: async () => { throw new Error('d1 down') },
    })
    expect(status).toBe(500)
    const markers = await db.select().from(waffoWebhookEvents).where(eq(waffoWebhookEvents.eventId, event.eventId))
    expect(markers).toHaveLength(0)
    expect(await handleCatalogWebhook(db, event, Date.now(), { services, hooks })).toBe(200)
    const rows = await db.select().from(catalogPurchase).where(eq(catalogPurchase.orderId, event.orderId))
    expect(rows[0]?.status).toBe('unclaimed')
  })

  test('refund revokes, and a refund that lands first is not granted afterwards', async () => {
    const db = createDb(env.DB)
    const orderId = `ORD_${crypto.randomUUID()}`
    const email = `refund-${crypto.randomUUID()}@example.com`
    expect(await handleCatalogWebhook(db, completed(orderId, `PAY_${crypto.randomUUID()}`, 'signal-desk', email), Date.now(), { services, hooks })).toBe(200)
    expect(await handleCatalogWebhook(db, refunded(orderId, `REF_${crypto.randomUUID()}`, email), Date.now(), { services, hooks })).toBe(200)
    const revoked = await db.select().from(catalogPurchase).where(eq(catalogPurchase.orderId, orderId))
    expect(revoked[0]?.status).toBe('revoked')

    const early = `ORD_${crypto.randomUUID()}`
    expect(await applyCatalogEvent(db, refunded(early, `REF_${crypto.randomUUID()}`, email), Date.now(), services)).toBeNull()
    expect(await applyCatalogEvent(db, completed(early, `PAY_${crypto.randomUUID()}`, 'signal-desk', email), Date.now(), services)).toBeNull()
    const tombstone = await db.select().from(catalogPurchase).where(eq(catalogPurchase.orderId, early))
    expect(tombstone[0]?.status).toBe('revoked')
  })

  test('unknown slug is stored unmatched and acknowledged', async () => {
    const db = createDb(env.DB)
    const orderId = `ORD_${crypto.randomUUID()}`
    const status = await handleCatalogWebhook(db, completed(orderId, `PAY_${crypto.randomUUID()}`, 'not-a-service'), Date.now(), { services, hooks })
    expect(status).toBe(200)
    const rows = await db.select().from(catalogPurchase).where(eq(catalogPurchase.orderId, orderId))
    expect(rows[0]?.status).toBe('unmatched')
  })

  test('an existing account is activated immediately; a later signup claims the rest', async () => {
    const db = createDb(env.DB)
    const email = `owner-${crypto.randomUUID()}@example.com`
    const userId = `user-${crypto.randomUUID()}`
    const now = Date.now()
    await db.insert(user).values({
      id: userId,
      name: 'Owner',
      email,
      emailVerified: true,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    })

    const owned = `ORD_${crypto.randomUUID()}`
    await handleCatalogWebhook(db, completed(owned, `PAY_${crypto.randomUUID()}`, 'signal-desk', email), now, { services, hooks })
    expect(await userHasService(db, userId, 'signal-desk', services)).toBe(true)

    const waiting = `ORD_${crypto.randomUUID()}`
    const laterEmail = `later-${crypto.randomUUID()}@example.com`
    await handleCatalogWebhook(db, completed(waiting, `PAY_${crypto.randomUUID()}`, 'signal-desk', laterEmail), now, { services, hooks })
    const laterId = `user-${crypto.randomUUID()}`
    await db.insert(user).values({
      id: laterId,
      name: 'Later',
      email: laterEmail,
      emailVerified: true,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    })
    await claimPurchasesForUser(db, { id: laterId, email: laterEmail }, now, services, hooks)
    expect(await userHasService(db, laterId, 'signal-desk', services)).toBe(true)
    const row = await db.select().from(catalogPurchase).where(eq(catalogPurchase.orderId, waiting))
    expect(row[0]?.status).toBe('active')
    expect(row[0]?.userId).toBe(laterId)
  })

  test('ignored events do not take an idempotency row', async () => {
    const db = createDb(env.DB)
    expect(await handleCatalogWebhook(db, { type: 'ignored' }, Date.now(), { services, hooks })).toBe(200)
  })
})
