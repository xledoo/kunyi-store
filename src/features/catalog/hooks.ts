export interface CatalogTransition {
  kind: 'activated' | 'revoked'
  userId: string | null
  email: string
  slug: string | null
  orderId: string
}

export interface CatalogHooks {
  onActivated?(transition: CatalogTransition): Promise<void>
  onRevoked?(transition: CatalogTransition): Promise<void>
}

/**
 * Side effects after a grant or revoke. Failures are logged and never fail the webhook:
 * a 500 would make Pancake redeliver and repeat the side effect.
 * Locale is fixed to English — the user table does not store a locale preference.
 */
export const catalogHooks: CatalogHooks = {
  async onActivated(transition) {
    if (!transition.email) return
    const { env } = await import('@/lib/env')
    const { sendEmail } = await import('@/features/email/email.server')
    const base = new URL(env.BETTER_AUTH_URL).origin
    await sendEmail({
      to: transition.email,
      locale: 'en',
      template: 'catalog-activated',
      data: { url: `${base}/app/services` },
    })
  },
}

export async function runCatalogHooks(transition: CatalogTransition, hooks: CatalogHooks = catalogHooks): Promise<void> {
  try {
    if (transition.kind === 'activated') await hooks.onActivated?.(transition)
    else await hooks.onRevoked?.(transition)
  } catch (err) {
    console.error('[catalog-hooks] failed', err)
  }
}
