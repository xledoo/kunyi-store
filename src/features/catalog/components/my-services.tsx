import { Link } from '@tanstack/react-router'
import { useTranslation } from '@/features/i18n/provider'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'

export function MyServices({ services }: { services: readonly { slug: string }[] }) {
  const { t } = useTranslation()
  if (services.length === 0) {
    return (
      <p className="text-sm text-fg-2">
        {t('catalog.noneYet')}{' '}
        <Link to="/{-$locale}/services" className="text-primary underline">{t('catalog.browse')}</Link>
      </p>
    )
  }
  return (
    <div className="grid max-w-3xl gap-3">
      {services.map((service) => {
        const key = `catalog.items.${service.slug}.name`
        const label = t(key)
        return (
          <Card key={service.slug} className="flex items-center justify-between gap-3 p-4">
            <div>
              <h2 className="font-semibold">{label === key ? service.slug : label}</h2>
              <p className="mt-1 text-sm text-fg-2">{t('catalog.activeBody')}</p>
            </div>
            <Badge variant="ok">{t('catalog.status.active')}</Badge>
          </Card>
        )
      })}
    </div>
  )
}
