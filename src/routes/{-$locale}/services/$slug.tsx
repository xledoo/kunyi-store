import { createFileRoute, getRouteApi, Link, notFound } from '@tanstack/react-router'
import { localeHead } from '@/features/seo/seo'
import { getOrigin } from '@/features/seo/seo.fns'
import { findService } from '@/features/catalog/catalog'
import { SiteNav } from '@/components/marketing/site-nav'
import { Footer } from '@/components/marketing/footer'
import { buttonVariants } from '@/components/ui/button'
import { useTranslation } from '@/features/i18n/provider'
import type { Locale } from '@/features/i18n/locale'

const rootRoute = getRouteApi('__root__')

export const Route = createFileRoute('/{-$locale}/services/$slug')({
  loader: async ({ params }) => {
    const service = findService(params.slug)
    if (!service) throw notFound()
    return { origin: await getOrigin(), service }
  },
  head: ({ loaderData, params }) => {
    const origin = loaderData?.origin ?? ''
    const locale = ((params as { locale?: string }).locale ?? 'en') as Locale
    const slug = (params as { slug: string }).slug
    const { meta, links } = localeHead({
      origin,
      locale,
      path: `/services/${slug}`,
      title: locale === 'zh' ? `${slug} — FlareStarter` : `${slug} — FlareStarter`,
      description: locale === 'zh'
        ? '付款在 Waffo Pancake 完成。本站在收到付款通知后开通这项服务。'
        : 'Payment happens on Waffo Pancake. This site activates the service after the payment notice.',
    })
    return { meta, links }
  },
  component: ServiceDetail,
})

function ServiceDetail() {
  const { service } = Route.useLoaderData()
  const { theme, user } = rootRoute.useLoaderData()
  const { t } = useTranslation()
  const nameKey = `catalog.items.${service.slug}.name`
  const name = t(nameKey)
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav theme={theme} loggedIn={!!user} />
      <article className="mx-auto max-w-2xl px-5 py-14 md:px-7">
        <Link to="/{-$locale}/services" className="text-sm text-primary underline">{t('catalog.back')}</Link>
        <h1 className="mt-4 font-display text-[34px] font-semibold tracking-[-1px]">{name === nameKey ? service.slug : name}</h1>
        <p className="mt-3 text-base leading-relaxed text-fg-2">{t('catalog.payOnWaffo')}</p>
        <a href={service.checkoutUrl} className={`${buttonVariants({ size: 'lg' })} mt-6`}>
          {t('catalog.buy')}
        </a>
      </article>
      <Footer theme={theme} />
    </div>
  )
}
