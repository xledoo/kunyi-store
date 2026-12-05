import type { CatalogService } from './catalog'

export function activeSlugs(
  rows: readonly { serviceSlug: string | null; status: string }[],
  services: readonly CatalogService[],
): string[] {
  const known = new Set(services.map((service) => service.slug))
  const slugs: string[] = []
  for (const row of rows) {
    if (row.status !== 'active' || !row.serviceSlug || !known.has(row.serviceSlug)) continue
    if (!slugs.includes(row.serviceSlug)) slugs.push(row.serviceSlug)
  }
  return slugs
}

/** Feature gate for a later service slice. Access is an active purchase of a slug still in the catalog. */
export function hasService(active: readonly string[], slug: string, services: readonly CatalogService[]): boolean {
  return services.some((service) => service.slug === slug) && active.includes(slug)
}
