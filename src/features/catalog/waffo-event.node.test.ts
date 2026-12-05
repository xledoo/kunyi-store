import { test, expect } from 'vitest'
import { translateWaffoEvent, type WaffoEnvelope } from './waffo-event'

function envelope(overrides: Partial<WaffoEnvelope> & { data?: Partial<WaffoEnvelope['data']> } = {}): WaffoEnvelope {
  const { data, ...rest } = overrides
  return {
    eventType: 'order.completed',
    eventId: 'PAY_1',
    storeId: 'STO_1',
    mode: 'test',
    ...rest,
    data: {
      orderId: 'ORD_1',
      buyerEmail: 'Buyer@Example.com',
      productName: 'Signal desk',
      productMetadata: { serviceSlug: 'signal-desk' },
      currency: 'USD',
      chargedAmount: '19.00',
      amount: '19.00',
      paymentId: 'PAY_1',
      ...data,
    },
  }
}

test('order.completed becomes a purchase keyed by productMetadata.serviceSlug', () => {
  const event = translateWaffoEvent(envelope())
  expect(event).toMatchObject({
    type: 'purchase.completed',
    mode: 'test',
    eventType: 'order.completed',
    eventId: 'PAY_1',
    orderId: 'ORD_1',
    buyerEmail: 'buyer@example.com',
    serviceSlug: 'signal-desk',
    productName: 'Signal desk',
    amount: '19.00',
    currency: 'USD',
    paymentId: 'PAY_1',
  })
})

test('a slug that is not a stable key is dropped so the purchase stays unmatched', () => {
  const event = translateWaffoEvent(envelope({ data: { productMetadata: { serviceSlug: 'Not A Slug' } } }))
  expect(event).toMatchObject({ type: 'purchase.completed', serviceSlug: null })
})

test('productName alone never selects a service', () => {
  const event = translateWaffoEvent(envelope({ data: { productMetadata: {}, productName: 'signal-desk' } }))
  expect(event).toMatchObject({ type: 'purchase.completed', serviceSlug: null, productName: 'signal-desk' })
})

test('subscription and checkout events are ignored', () => {
  expect(translateWaffoEvent(envelope({ eventType: 'subscription.activated' })).type).toBe('ignored')
  expect(translateWaffoEvent(envelope({ eventType: 'checkout.completed' })).type).toBe('ignored')
  expect(translateWaffoEvent(envelope({ eventType: 'refund.failed' })).type).toBe('ignored')
})

test('refund.succeeded revokes by order id', () => {
  const event = translateWaffoEvent(envelope({
    eventType: 'refund.succeeded',
    eventId: 'REF_1',
    data: { refundedAmount: '19.00', chargedAmount: undefined, paymentId: 'PAY_1' },
  }))
  expect(event).toMatchObject({
    type: 'purchase.refunded',
    eventId: 'REF_1',
    orderId: 'ORD_1',
    buyerEmail: 'buyer@example.com',
    amount: '19.00',
  })
})

test('a payment event without an order id is refused so the delivery can retry', () => {
  expect(() => translateWaffoEvent(envelope({ data: { orderId: ' ' } }))).toThrow(/order/)
})
