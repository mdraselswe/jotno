CREATE TABLE "vet_coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"code" text NOT NULL,
	"kind" text NOT NULL,
	"value" integer NOT NULL,
	"owner_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"max_uses" integer NOT NULL,
	"uses" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "vet_coupons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "coupon_id" uuid;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "discount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "vet_coupons" ADD CONSTRAINT "vet_coupons_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vet_coupons" ADD CONSTRAINT "vet_coupons_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "vet_coupons_code_uq" ON "vet_coupons" USING btree ("provider_id","code");--> statement-breakpoint
ALTER TABLE "consults" ADD CONSTRAINT "consults_coupon_id_vet_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."vet_coupons"("id") ON DELETE set null ON UPDATE no action;