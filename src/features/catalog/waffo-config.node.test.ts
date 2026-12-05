import { test, expect } from 'vitest'
import { deliveryMatchesEndpoint, readWaffoWebhookConfig } from './waffo-config'
import { verifyWaffoDelivery } from './verify'

test('webhook config is off until store id and environment are both set', () => {
  expect(readWaffoWebhookConfig({})).toBeNull()
  expect(readWaffoWebhookConfig({ WAFFO_STORE_ID: '  ', WAFFO_WEBHOOK_ENVIRONMENT: '' })).toBeNull()
  expect(readWaffoWebhookConfig({ WAFFO_STORE_ID: 'STO_1' })).toBeNull()
  expect(readWaffoWebhookConfig({ WAFFO_WEBHOOK_ENVIRONMENT: 'test' })).toBeNull()
  expect(readWaffoWebhookConfig({ WAFFO_STORE_ID: 'STO_1', WAFFO_WEBHOOK_ENVIRONMENT: 'staging' })).toBeNull()
})

test('a complete pair enables verification, and a public key is only an override', () => {
  expect(readWaffoWebhookConfig({
    WAFFO_STORE_ID: ' STO_1 ',
    WAFFO_WEBHOOK_ENVIRONMENT: 'prod',
  })).toEqual({ storeId: 'STO_1', environment: 'prod', publicKey: undefined })
  expect(readWaffoWebhookConfig({
    WAFFO_STORE_ID: 'STO_1',
    WAFFO_WEBHOOK_ENVIRONMENT: 'test',
    WAFFO_WEBHOOK_PUBLIC_KEY: '-----BEGIN PUBLIC KEY-----\nabc\n-----END PUBLIC KEY-----',
  })).toEqual({
    storeId: 'STO_1',
    environment: 'test',
    publicKey: '-----BEGIN PUBLIC KEY-----\nabc\n-----END PUBLIC KEY-----',
  })
})

test('a delivery for another store or environment is rejected', () => {
  const config = { storeId: 'STO_1', environment: 'prod' as const }
  expect(deliveryMatchesEndpoint({ storeId: 'STO_1', mode: 'prod' }, config)).toBe(true)
  expect(deliveryMatchesEndpoint({ storeId: 'STO_2', mode: 'prod' }, config)).toBe(false)
  expect(deliveryMatchesEndpoint({ storeId: 'STO_1', mode: 'test' }, config)).toBe(false)
})

test('verifyWebhook rejects a body that was not signed by Waffo', () => {
  const now = Date.now()
  expect(() => verifyWaffoDelivery('{"eventType":"order.completed"}', `t=${now},v1=bm90LXZhbGlk`, {
    storeId: 'STO_1',
    environment: 'test',
  })).toThrow()
})
