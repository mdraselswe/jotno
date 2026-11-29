ALTER TYPE "public"."consult_status" ADD VALUE 'transferred';--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "transferred_from" uuid;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "auto_reassign" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "handoff_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "handoff_to" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "auto_tried_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "consults" ADD COLUMN "switch_offered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "moved_to" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_of" uuid;--> statement-breakpoint
ALTER TABLE "consults" ADD CONSTRAINT "consults_transferred_from_consults_id_fk" FOREIGN KEY ("transferred_from") REFERENCES "public"."consults"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_refund_of_payments_id_fk" FOREIGN KEY ("refund_of") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consults_transferred_idx" ON "consults" USING btree ("transferred_from");--> statement-breakpoint
CREATE INDEX "payments_moved_idx" ON "payments" USING btree ("moved_to");--> statement-breakpoint
CREATE INDEX "payments_refund_of_idx" ON "payments" USING btree ("refund_of");