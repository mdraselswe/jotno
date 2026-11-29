ALTER TABLE "consults" ADD COLUMN "discounted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "offer_fee" integer;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "offer_days" integer;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "follow_up_reminded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "offer_reminded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "follow_up_asked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "providers" ADD COLUMN "follow_up_fee" integer;--> statement-breakpoint
ALTER TABLE "providers" ADD COLUMN "follow_up_days" integer DEFAULT 7 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "consults_one_discount_uq" ON "consults" USING btree ("follow_up_of") WHERE discounted and status in ('pending_payment', 'active', 'closed');