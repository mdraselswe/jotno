ALTER TABLE "consults" ADD COLUMN "follow_up_of" uuid;--> statement-breakpoint
ALTER TABLE "consults" ADD CONSTRAINT "consults_follow_up_of_consults_id_fk" FOREIGN KEY ("follow_up_of") REFERENCES "public"."consults"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consults_follow_up_idx" ON "consults" USING btree ("follow_up_of");