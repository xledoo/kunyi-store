CREATE TABLE `catalog_purchase` (
	`order_id` text PRIMARY KEY NOT NULL,
	`service_slug` text,
	`buyer_email` text NOT NULL,
	`user_id` text,
	`status` text NOT NULL,
	`mode` text NOT NULL,
	`product_name` text,
	`payment_id` text,
	`event_id` text,
	`amount` text,
	`currency` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `catalog_purchase_buyer_email_idx` ON `catalog_purchase` (`buyer_email`);--> statement-breakpoint
CREATE INDEX `catalog_purchase_user_id_idx` ON `catalog_purchase` (`user_id`);--> statement-breakpoint
CREATE TABLE `waffo_webhook_events` (
	`mode` text NOT NULL,
	`event_type` text NOT NULL,
	`event_id` text NOT NULL,
	`processed_at` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	PRIMARY KEY(`mode`, `event_type`, `event_id`)
);
