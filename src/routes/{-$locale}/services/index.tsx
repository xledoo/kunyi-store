import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { localeHead } from '@/features/seo/seo'
import { getOrigin } from '@/features/seo/seo.fns'
import { assertCatalog, catalogServices } from '@/features/catalog/catalog'
import { ServiceCatalog } from '@/features/catalog/components/service-catalog'
import { SiteNav } from '@/components/marketing/site-nav'
import { Footer } from '@/components/marketing/footer'
import type { Locale } from '@/features/i18n/locale'

const rootRoute = getRouteApi('__root__')

export const Route = createFileRoute('/{-$locale}/services/')({
  loader: async () => {
    assertCatalog(catalogServices)
    return { origin: await getOrigin() }
  },
  head: ({ loaderData, params }) => {
    const origin = loaderData?.origin ?? ''
    const locale = ((params as { locale?: string }).locale ?? 'en') as Locale
    const { meta, links } = localeHead({
      origin,
      locale,
      path: '/services',
      title: locale === 'zh' ? '服务 — FlareStarter' : 'Services — FlareStarter',
      description: locale === 'zh'
        ? '在 Waffo Pancake 付款。回到这里用同一邮箱登录后开通服务。'
        : 'Pay on Waffo Pancake. Sign in here with the same email and the service turns on.',
    })
    return { meta, links }
  },
  component: ServicesPage,
})

function ServicesPage() {
  const { theme, user } = rootRoute.useLoaderData()
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav theme={theme} loggedIn={!!user} />
      <ServiceCatalog services={catalogServices} />
      <Footer theme={theme} />
    </div>
  )
}
