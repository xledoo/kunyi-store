import { createFileRoute } from '@tanstack/react-router'
import { env } from '@/lib/env'
import { createDb } from '@/db/client'
import { handleCatalogWebhook } from '@/features/catalog/catalog.server'
import { deliveryMatchesEndpoint, readWaffoWebhookConfig } from '@/features/catalog/waffo-config'
import { translateWaffoEvent, type WaffoEnvelope } from '@/features/catalog/waffo-event'
import { verifyWaffoDelivery } from '@/features/catalog/verify'

const handler = async ({ request }: { request: Request }) => {
  const config = readWaffoWebhookConfig(env)
  if (!config) return new Response('unconfigured', { status: 503 })

  const rawBody = await request.text()
  const signature = request.headers.get('x-waffo-signature')
  let verified: WaffoEnvelope
  try {
    verified = verifyWaffoDelivery(rawBody, signature, config)
  } catch (err) {
    console.error('[catalog] webhook signature rejected', err instanceof Error ? err.message : 'invalid')
    return new Response('error', { status: 400 })
  }
  if (!deliveryMatchesEndpoint(verified, config)) return new Response('forbidden', { status: 403 })

  let event
  try {
    event = translateWaffoEvent(verified)
  } catch (err) {
    console.error('[catalog] webhook payload rejected', err instanceof Error ? err.message : 'invalid')
    return new Response('error', { status: 500 })
  }

  try {
    const status = await handleCatalogWebhook(createDb(env.DB), event, Date.now())
    return new Response(status === 200 ? 'ok' : 'error', { status })
  } catch (err) {
    console.error('[catalog] webhook handling failed', err)
    return new Response('error', { status: 500 })
  }
}

export const Route = createFileRoute('/api/webhooks/waffo')({
  server: { handlers: { POST: handler } },
})
