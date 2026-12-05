import { Link } from '@tanstack/react-router'
import { useTranslation } from '@/features/i18n/provider'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { CatalogService } from '@/features/catalog/catalog'

function serviceLabel(t: (key: string) => string, slug: string): string {
  const key = `catalog.items.${slug}.name`
  const label = t(key)
  return label === key ? slug : label
}

export function ServiceCatalog({ services }: { services: readonly CatalogService[] }) {
  const { t } = useTranslation()
  return (
    <section className="mx-auto max-w-5xl px-5 py-14 md:px-7">
      <h1 className="font-display text-[34px] font-semibold tracking-[-1px]">{t('catalog.title')}</h1>
      <p className="mt-3 max-w-[40em] text-base leading-relaxed text-fg-2">{t('catalog.subtitle')}</p>
      {services.length === 0 ? (
        <p className="mt-8 text-sm text-fg-3">{t('catalog.empty')}</p>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {services.map((service) => (
            <Card key={service.slug} className="flex flex-col gap-3 p-5">
              <h2 className="text-lg font-semibold">{serviceLabel(t, service.slug)}</h2>
              <p className="text-sm text-fg-2">{t('catalog.payOnWaffo')}</p>
              <div className="mt-auto flex flex-wrap gap-2">
                <Link to="/{-$locale}/services/$slug" params={{ slug: service.slug }} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                  {t('catalog.details')}
                </Link>
                <a href={service.checkoutUrl} className={buttonVariants({ size: 'sm' })}>
                  {t('catalog.buy')}
                </a>
              </div>
            </Card>
          ))}
        </div>
      )}
      <p className="mt-8 text-sm text-fg-2">
        {t('catalog.signInHint')}{' '}
        <Link to="/{-$locale}/login" className="text-primary underline">{t('catalog.signIn')}</Link>
      </p>
    </section>
  )
}
