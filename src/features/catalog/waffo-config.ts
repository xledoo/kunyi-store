export interface WaffoWebhookEnv {
  WAFFO_STORE_ID?: string
  WAFFO_WEBHOOK_ENVIRONMENT?: string
  WAFFO_WEBHOOK_PUBLIC_KEY?: string
}

export interface WaffoWebhookConfig {
  storeId: string
  environment: 'test' | 'prod'
  /** Set only for `pancake listen` local forwarding. Registered endpoints use the SDK's built-in key. */
  publicKey?: string
}

/**
 * Blank env keeps the catalog pages up and refuses webhook grants.
 * A half-configured pair is treated as off here; startup validation rejects it.
 */
export function readWaffoWebhookConfig(env: WaffoWebhookEnv): WaffoWebhookConfig | null {
  const storeId = env.WAFFO_STORE_ID?.trim() ?? ''
  const environment = env.WAFFO_WEBHOOK_ENVIRONMENT?.trim() ?? ''
  const publicKey = env.WAFFO_WEBHOOK_PUBLIC_KEY?.trim() ?? ''
  if (!storeId || (environment !== 'test' && environment !== 'prod')) return null
  return { storeId, environment, publicKey: publicKey || undefined }
}

export function deliveryMatchesEndpoint(
  event: { storeId: string; mode: string },
  config: WaffoWebhookConfig,
): boolean {
  return event.storeId === config.storeId && event.mode === config.environment
}
