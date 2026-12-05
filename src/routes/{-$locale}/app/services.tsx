import { createFileRoute } from '@tanstack/react-router'
import { requireUser } from '@/features/auth/middleware'
import { getEntitlement } from '@/features/billing/middleware'
import { getMyServicesFn } from '@/features/catalog/actions'
import { MyServices } from '@/features/catalog/components/my-services'
import { AppShell } from '@/components/app/app-shell'
import { useTranslation } from '@/features/i18n/provider'

export const Route = createFileRoute('/{-$locale}/app/services')({
  head: () => ({ meta: [{ name: 'robots', content: 'noindex' }] }),
  loader: async ({ params }) => {
    const locale = (params as { locale?: string }).locale
    const [user, ent, services] = await Promise.all([
      requireUser({ data: { locale } }),
      getEntitlement(),
      getMyServicesFn({ data: { locale } }),
    ])
    return { user, ent, services }
  },
  component: MyServicesPage,
})

function MyServicesPage() {
  const { user, ent, services } = Route.useLoaderData()
  const { t } = useTranslation()
  return (
    <AppShell user={user} isPro={ent.plan === 'pro'} active="services" crumb={t('catalog.mine')} paymentFailed={ent.paymentFailed}>
      <div className="mb-6">
        <h1 className="page-h">{t('catalog.mine')}</h1>
        <p className="mt-1.5 text-[14.5px] text-fg-2">{t('catalog.mineSub')}</p>
      </div>
      <MyServices services={services} />
    </AppShell>
  )
}
