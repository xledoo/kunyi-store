import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * One row per Waffo order.
 * `unclaimed` — paid, known service, no account yet.
 * `active` — claimed by `userId`.
 * `revoked` — refunded (including a refund that arrived before the payment event).
 * `unmatched` — paid, but `productMetadata.serviceSlug` is not in the catalog.
 */
export const catalogPurchase = sqliteTable('catalog_purchase', {
  orderId: text('order_id').primaryKey(),
  serviceSlug: text('service_slug'),
  buyerEmail: text('buyer_email').notNull(),
  userId: text('user_id'),
  status: text('status').notNull(),
  mode: text('mode').notNull(),
  productName: text('product_name'),
  paymentId: text('payment_id'),
  eventId: text('event_id'),
  amount: text('amount'),
  currency: text('currency'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [
  index('catalog_purchase_buyer_email_idx').on(t.buyerEmail),
  index('catalog_purchase_user_id_idx').on(t.userId),
])

/** Idempotency for Waffo deliveries. Keyed by mode + event type + event id, separate from Stripe. */
export const waffoWebhookEvents = sqliteTable('waffo_webhook_events', {
  mode: text('mode').notNull(),
  eventType: text('event_type').notNull(),
  eventId: text('event_id').notNull(),
  processedAt: integer('processed_at', { mode: 'timestamp_ms' }).notNull(),
  status: text('status').notNull().default('pending'),
}, (t) => [
  primaryKey({ columns: [t.mode, t.eventType, t.eventId] }),
])

export type CatalogPurchase = typeof catalogPurchase.$inferSelect
