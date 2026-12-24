CREATE TABLE "wallet_entries" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "wallet_entries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"amount" integer NOT NULL,
	"order_id" text,
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "confirmations" ADD COLUMN "payment_method" text;--> statement-breakpoint
ALTER TABLE "confirmations" ADD COLUMN "voucher" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "voucher" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "discount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "wallet_entries" ADD CONSTRAINT "wallet_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_entries" ADD CONSTRAINT "wallet_entries_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wallet_entries_user_idx" ON "wallet_entries" USING btree ("user_id");--> statement-breakpoint
-- Refunds from before the wallet existed.
INSERT INTO "wallet_entries" ("user_id", "kind", "amount", "order_id", "note", "created_at")
SELECT o."user_id", 'refund', sum(p."refund"), o."id", 'Missing or wrong dishes. ' || r."name", max(p."created_at")
FROM "order_problems" p JOIN "orders" o ON o."id" = p."order_id" JOIN "restaurants" r ON r."id" = o."restaurant_id"
GROUP BY o."id", o."user_id", r."name";
--> statement-breakpoint
INSERT INTO "wallet_entries" ("user_id", "kind", "amount", "order_id", "note", "created_at")
SELECT "user_id", 'cancelled', "total", "id", 'Cancelled order', "cancelled_at"
FROM "orders" WHERE "cancelled_at" IS NOT NULL AND "payment_method" <> 'cash';
