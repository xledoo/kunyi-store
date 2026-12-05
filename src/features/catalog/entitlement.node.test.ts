import { test, expect } from 'vitest'
import { hasService, activeSlugs } from './entitlement'
import { assertCatalog, type CatalogService } from './catalog'

const services: CatalogService[] = [
  { slug: 'signal-desk', checkoutUrl: 'https://pancake.waffo.ai/checkout/signal-desk' },
]

test('hasService is true only for an active slug that is still in the catalog', () => {
  expect(hasService(['signal-desk'], 'signal-desk', services)).toBe(true)
  expect(hasService(['signal-desk'], 'other', services)).toBe(false)
  expect(hasService(['retired'], 'retired', services)).toBe(false)
  expect(hasService([], 'signal-desk', services)).toBe(false)
})

test('activeSlugs keeps one entry per granted catalog service', () => {
  expect(activeSlugs([
    { serviceSlug: 'signal-desk', status: 'active' },
    { serviceSlug: 'signal-desk', status: 'active' },
    { serviceSlug: 'signal-desk', status: 'unclaimed' },
    { serviceSlug: 'signal-desk', status: 'revoked' },
    { serviceSlug: 'unknown', status: 'active' },
    { serviceSlug: null, status: 'active' },
  ], services)).toEqual(['signal-desk'])
})

test('catalog entries must be unique https checkout urls', () => {
  expect(() => assertCatalog(services)).not.toThrow()
  expect(() => assertCatalog([{ slug: 'Bad', checkoutUrl: 'https://pancake.waffo.ai/x' }])).toThrow(/slug/)
  expect(() => assertCatalog([{ slug: 'ok', checkoutUrl: 'http://pancake.waffo.ai/x' }])).toThrow(/https/)
  expect(() => assertCatalog([
    { slug: 'ok', checkoutUrl: 'https://pancake.waffo.ai/a' },
    { slug: 'ok', checkoutUrl: 'https://pancake.waffo.ai/b' },
  ])).toThrow(/duplicated/)
})
