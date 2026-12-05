import { normalizeEmail, serviceSlugFromMetadata } from './catalog'

/**
 * Fields this site reads from a verified Waffo envelope.
 * Signature verification lives in `verify.ts` and must run on the raw body first.
 */
export interface WaffoEnvelope {
  eventType: string
  eventId: string
  storeId: string
  mode: string
  data: {
    orderId?: string
    buyerEmail?: string
    productName?: string
    productMetadata?: Record<string, string>
    currency?: string
    chargedAmount?: string
    refundedAmount?: string
    amount?: string
    paymentId?: string
  }
}

export interface CatalogPurchaseEvent {
  type: 'purchase.completed' | 'purchase.refunded'
  mode: 'test' | 'prod'
  eventType: string
  eventId: string
  orderId: string
  buyerEmail: string
  serviceSlug: string | null
  productName: string
  amount: string | null
  currency: string | null
  paymentId: string | null
}

export type CatalogDomainEvent = { type: 'ignored' } | CatalogPurchaseEvent

const HANDLED = new Set(['order.completed', 'refund.succeeded'])

function amountFor(eventType: string, data: WaffoEnvelope['data']): string | null {
  if (eventType === 'refund.succeeded') return data.refundedAmount ?? data.amount ?? null
  return data.chargedAmount ?? data.amount ?? null
}

/** Pure translation. Throws when a handled event has no order identity, so the caller can retry. */
export function translateWaffoEvent(event: WaffoEnvelope): CatalogDomainEvent {
  if (!HANDLED.has(event.eventType)) return { type: 'ignored' }
  if (event.mode !== 'test' && event.mode !== 'prod') {
    throw new Error(`waffo event mode is not test or prod: ${event.mode}`)
  }
  const orderId = event.data.orderId?.trim() ?? ''
  const buyerEmail = normalizeEmail(event.data.buyerEmail ?? '')
  if (!orderId || !buyerEmail) throw new Error('waffo event is missing order id or buyer email')
  return {
    type: event.eventType === 'order.completed' ? 'purchase.completed' : 'purchase.refunded',
    mode: event.mode,
    eventType: event.eventType,
    eventId: event.eventId,
    orderId,
    buyerEmail,
    serviceSlug: serviceSlugFromMetadata(event.data.productMetadata),
    productName: event.data.productName?.trim() || orderId,
    amount: amountFor(event.eventType, event.data),
    currency: event.data.currency?.trim() || null,
    paymentId: event.data.paymentId?.trim() || null,
  }
}
