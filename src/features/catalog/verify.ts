import { verifyWebhook, type WebhookEvent } from '@waffo/pancake-ts'
import type { WaffoWebhookConfig } from './waffo-config'

/**
 * Verify a raw webhook body with `@waffo/pancake-ts`.
 * Pass `environment` so the SDK uses its built-in test or prod public key.
 * `publicKey` overrides that for the local `pancake listen` session PEM.
 * The body must be the exact request text — never re-serialized JSON.
 */
export function verifyWaffoDelivery(
  rawBody: string,
  signature: string | null,
  config: WaffoWebhookConfig,
): WebhookEvent {
  if (config.publicKey) {
    return verifyWebhook(rawBody, signature, { publicKey: config.publicKey, environment: config.environment })
  }
  return verifyWebhook(rawBody, signature, { environment: config.environment })
}
