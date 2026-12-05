/** Mirrors the catalog tables. The workers pool does not apply Drizzle migrations. */
export async function applyCatalogSchema(d1: D1Database): Promise<void> {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS "user" (
      "id" TEXT PRIMARY KEY NOT NULL,
      "name" TEXT NOT NULL,
      "email" TEXT NOT NULL UNIQUE,
      "email_verified" INTEGER DEFAULT 0 NOT NULL,
      "image" TEXT,
      "created_at" INTEGER DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
      "updated_at" INTEGER DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
      "role" TEXT,
      "banned" INTEGER DEFAULT 0,
      "ban_reason" TEXT,
      "ban_expires" INTEGER
    )`,
    `CREATE TABLE IF NOT EXISTS "catalog_purchase" (
      "order_id" TEXT PRIMARY KEY NOT NULL,
      "service_slug" TEXT,
      "buyer_email" TEXT NOT NULL,
      "user_id" TEXT,
      "status" TEXT NOT NULL,
      "mode" TEXT NOT NULL,
      "product_name" TEXT,
      "payment_id" TEXT,
      "event_id" TEXT,
      "amount" TEXT,
      "currency" TEXT,
      "created_at" INTEGER NOT NULL,
      "updated_at" INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS "catalog_purchase_buyer_email_idx" ON "catalog_purchase" ("buyer_email")`,
    `CREATE INDEX IF NOT EXISTS "catalog_purchase_user_id_idx" ON "catalog_purchase" ("user_id")`,
    `CREATE TABLE IF NOT EXISTS "waffo_webhook_events" (
      "mode" TEXT NOT NULL,
      "event_type" TEXT NOT NULL,
      "event_id" TEXT NOT NULL,
      "processed_at" INTEGER NOT NULL,
      "status" TEXT DEFAULT 'pending' NOT NULL,
      PRIMARY KEY ("mode", "event_type", "event_id")
    )`,
  ]
  for (const sql of stmts) await d1.prepare(sql).run()
}
