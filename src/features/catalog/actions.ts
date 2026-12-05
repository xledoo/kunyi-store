import { createServerFn } from '@tanstack/react-start'
import { redirect } from '@tanstack/react-router'
import { env } from '@/lib/env'
import { createDb } from '@/db/client'
import { readUser } from '@/features/auth/readUser.server'
import { assertAdmin } from '@/features/admin/assert-admin.server'
import { clampPage, clampPageSize } from '@/features/admin/params'
import { findService } from './catalog'
import {
  attachPurchase,
  claimPurchasesForUser,
  listActiveSlugsForUser,
  listPurchases,
  revokePurchase,
  type AttachResult,
  type CatalogPurchaseRow,
} from './catalog.server'

export type { CatalogPurchaseRow, AttachResult }

export const getMyServicesFn = createServerFn({ method: 'GET' })
  .inputValidator((d?: { locale?: string }) => ({ locale: d?.locale === 'zh' ? 'zh' as const : undefined }))
  .handler(async ({ data }) => {
    const user = await readUser()
    if (!user) throw redirect({ to: '/{-$locale}/login', params: { locale: data.locale } })
    const db = createDb(env.DB)
    await claimPurchasesForUser(db, user, Date.now())
    const slugs = await listActiveSlugsForUser(db, user.id)
    return slugs.flatMap((slug) => {
      const service = findService(slug)
      return service ? [{ slug: service.slug, checkoutUrl: service.checkoutUrl }] : []
    })
  })

export const getCatalogPurchasesFn = createServerFn({ method: 'GET' })
  .inputValidator((d: { page?: number; pageSize?: number }) => ({
    page: clampPage(d?.page),
    pageSize: clampPageSize(d?.pageSize),
  }))
  .handler(async ({ data }): Promise<{ rows: CatalogPurchaseRow[]; total: number }> => {
    await assertAdmin()
    return listPurchases(createDb(env.DB), data)
  })

export const attachPurchaseFn = createServerFn({ method: 'POST' })
  .inputValidator((d: { orderId?: string }) => ({ orderId: typeof d?.orderId === 'string' ? d.orderId.slice(0, 128) : '' }))
  .handler(async ({ data }): Promise<AttachResult> => {
    await assertAdmin()
    if (!data.orderId) return { ok: false, reason: 'missing' }
    return attachPurchase(createDb(env.DB), data.orderId, Date.now())
  })

export const revokePurchaseFn = createServerFn({ method: 'POST' })
  .inputValidator((d: { orderId?: string }) => ({ orderId: typeof d?.orderId === 'string' ? d.orderId.slice(0, 128) : '' }))
  .handler(async ({ data }): Promise<AttachResult> => {
    await assertAdmin()
    if (!data.orderId) return { ok: false, reason: 'missing' }
    return revokePurchase(createDb(env.DB), data.orderId, Date.now())
  })
