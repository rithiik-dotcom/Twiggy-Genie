ALTER TABLE "group_members" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "group_orders" ADD COLUMN "split" text DEFAULT 'host' NOT NULL;