CREATE TABLE "coupon_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coupon_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"status" text DEFAULT 'held' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_at" timestamp with time zone,
	"released_at" timestamp with time zone,
	CONSTRAINT "coupon_redemptions_order_id_unique" UNIQUE("order_id")
);
--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "coupons" ADD COLUMN "per_user_limit" integer DEFAULT 1;--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coupon_redemptions_coupon_idx" ON "coupon_redemptions" USING btree ("coupon_id","status");--> statement-breakpoint
CREATE INDEX "coupon_redemptions_user_idx" ON "coupon_redemptions" USING btree ("coupon_id","user_id");--> statement-breakpoint
-- Backfill: one redemption for every existing order that used a code, so the
-- per-user limit sees past orders and cancelling an old order releases its use.
INSERT INTO "coupon_redemptions" ("coupon_id", "user_id", "order_id", "status", "created_at", "used_at", "released_at")
SELECT c."id", o."user_id", o."id",
  CASE WHEN o."status" = 'pending_payment' THEN 'held' WHEN o."status" = 'cancelled' THEN 'released' ELSE 'used' END,
  o."created_at",
  CASE WHEN o."status" NOT IN ('pending_payment', 'cancelled') THEN o."created_at" END,
  CASE WHEN o."status" = 'cancelled' THEN coalesce(o."cancelled_at", now()) END
FROM "orders" o
JOIN "coupons" c ON c."code" = o."coupon_code"
WHERE o."user_id" IS NOT NULL
ON CONFLICT ("order_id") DO NOTHING;--> statement-breakpoint
-- `used` was counted at checkout and never given back. It now counts only paid
-- and cash-on-delivery orders, so take off the uses of unpaid and cancelled ones.
UPDATE "coupons" c SET "used" = greatest(0, c."used" - (
  SELECT count(*)::int FROM "coupon_redemptions" r
  WHERE r."coupon_id" = c."id" AND r."status" IN ('held', 'released')
));
