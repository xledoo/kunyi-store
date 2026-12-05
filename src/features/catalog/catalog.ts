/**
 * Services sold through Waffo Pancake.
 *
 * Pancake is the merchant of record: the buyer pays on Pancake, and this site
 * never creates a checkout session. Each Pancake product must set
 * `productMetadata.serviceSlug` to the same `slug` registered here. The
 * display name is not an identifier — `productName` is shown in admin only.
 *
 * Add a service by appending one entry and the matching `catalog.items.<slug>`
 * copy in both dictionaries. `checkoutUrl` is the hosted Pancake page.
 */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export interface CatalogService {
  slug: string
  checkoutUrl: string
}

/** Empty until a real service is registered. Do not invent prices or product ids here. */
export const catalogServices: readonly CatalogService[] = []

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function serviceSlugFromMetadata(metadata: Record<string, string> | undefined): string | null {
  const raw = metadata?.serviceSlug?.trim() ?? ''
  return SLUG.test(raw) ? raw : null
}

export function findService(slug: string, services: readonly CatalogService[] = catalogServices): CatalogService | undefined {
  return services.find((service) => service.slug === slug)
}

export function assertCatalog(services: readonly CatalogService[]): void {
  const seen = new Set<string>()
  for (const service of services) {
    if (!SLUG.test(service.slug)) throw new Error(`catalog slug invalid: ${service.slug}`)
    if (seen.has(service.slug)) throw new Error(`catalog slug duplicated: ${service.slug}`)
    seen.add(service.slug)
    let url: URL
    try {
      url = new URL(service.checkoutUrl)
    } catch {
      throw new Error(`catalog checkoutUrl must be https: ${service.slug}`)
    }
    if (url.protocol !== 'https:') throw new Error(`catalog checkoutUrl must be https: ${service.slug}`)
  }
}
