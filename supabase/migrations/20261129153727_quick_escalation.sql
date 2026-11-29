ALTER TABLE "consults" ADD COLUMN "from_quick" uuid;--> statement-breakpoint
ALTER TABLE "quick_requests" ADD COLUMN "repushed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quick_requests" ADD COLUMN "convert_offered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "consults" ADD CONSTRAINT "consults_from_quick_quick_requests_id_fk" FOREIGN KEY ("from_quick") REFERENCES "public"."quick_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consults_from_quick_idx" ON "consults" USING btree ("from_quick");