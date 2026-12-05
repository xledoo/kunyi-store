import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { authClient } from '@/features/auth/auth.client'
import { AppShell } from '@/components/app/app-shell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useTranslation } from '@/features/i18n/provider'
import { fmtDateTime } from '@/lib/format-date'
import { attachPurchaseFn, getCatalogPurchasesFn, revokePurchaseFn, type CatalogPurchaseRow } from '@/features/catalog/actions'

interface PurchaseSearch { page?: number; pageSize?: number }

export const Route = createFileRoute('/{-$locale}/admin/purchases')({
  validateSearch: (s: Record<string, unknown>): PurchaseSearch => {
    const out: PurchaseSearch = {}
    if (typeof s.page === 'number') out.page = s.page
    if (typeof s.pageSize === 'number') out.pageSize = s.pageSize
    return out
  },
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getCatalogPurchasesFn({ data: { page: deps.page ?? 0, pageSize: deps.pageSize ?? 20 } }),
  component: PurchasesAdmin,
})

const STATUS_VARIANT = {
  unclaimed: 'warn',
  active: 'ok',
  revoked: 'free',
  unmatched: 'pro',
} as const

function Row({ row, onSaved }: { row: CatalogPurchaseRow; onSaved: () => void }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  async function run(action: 'attach' | 'revoke') {
    setBusy(true)
    try {
      const result = action === 'attach'
        ? await attachPurchaseFn({ data: { orderId: row.orderId } })
        : await revokePurchaseFn({ data: { orderId: row.orderId } })
      if (!result.ok) toast.error(t(`catalog.attachReason.${result.reason}`))
      else toast.success(t('admin.saved'))
      onSaved()
    } finally {
      setBusy(false)
    }
  }
  const variant = STATUS_VARIANT[row.status as keyof typeof STATUS_VARIANT] ?? 'free'
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{row.productName || row.orderId}</span>
            <Badge variant={variant}>{t(`catalog.status.${row.status}`)}</Badge>
            <Badge variant="free">{row.mode}</Badge>
          </div>
          <p className="mb-0 mt-1.5 font-mono text-xs text-fg-3">
            {row.buyerEmail} · {row.serviceSlug || '—'} · {row.amount ? `${row.amount} ${row.currency ?? ''}` : '—'} · {fmtDateTime(row.createdAt)}
          </p>
          <p className="mb-0 mt-1 font-mono text-xs text-fg-3">{row.orderId}{row.eventId ? ` · ${row.eventId}` : ''}</p>
        </div>
        <div className="flex gap-2">
          {row.status === 'unclaimed' && (
            <Button size="sm" disabled={busy} onClick={() => void run('attach')}>{t('catalog.attach')}</Button>
          )}
          {row.status !== 'revoked' && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void run('revoke')}>{t('catalog.revoke')}</Button>
          )}
        </div>
      </div>
    </Card>
  )
}

function PurchasesAdmin() {
  const { rows, total } = Route.useLoaderData()
  const search = Route.useSearch()
  const router = useRouter()
  const { data: session } = authClient.useSession()
  const { t } = useTranslation()
  const page = search.page ?? 0
  const pageSize = search.pageSize ?? 20
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  function setSearch(patch: Partial<PurchaseSearch>) {
    void router.navigate({ to: '/{-$locale}/admin/purchases', search: { ...search, ...patch } })
  }
  return (
    <AppShell
      user={{ name: session?.user?.name, email: session?.user?.email ?? '', role: session?.user?.role ?? 'admin', image: session?.user?.image ?? null }}
      active="admin-purchases"
      crumb={t('admin.navAdmin')}
    >
      <div className="mb-5">
        <h1 className="page-h">{t('admin.purchases')} ({total})</h1>
        <p className="mt-1.5 text-[14.5px] text-fg-2">{t('admin.purchasesSub')}</p>
      </div>
      {rows.length === 0 && <p className="text-sm text-fg-3">{t('admin.purchasesEmpty')}</p>}
      <div className="grid max-w-3xl gap-3">
        {rows.map((row) => <Row key={row.orderId} row={row} onSaved={() => void router.invalidate()} />)}
      </div>
      <div className="mt-4 flex max-w-3xl items-center justify-end gap-2">
        <span className="text-sm text-fg-3">{t('admin.pageOf', { page: page + 1, total: totalPages })}</span>
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setSearch({ page: page - 1, pageSize })}><ChevronLeft size={15} /></Button>
        <Button variant="outline" size="sm" disabled={page + 1 >= totalPages} onClick={() => setSearch({ page: page + 1, pageSize })}><ChevronRight size={15} /></Button>
      </div>
    </AppShell>
  )
}
