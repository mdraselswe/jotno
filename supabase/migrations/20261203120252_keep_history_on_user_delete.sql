-- Deleting a person no longer deletes their chats, bookings, quick-help questions, reviews or
-- pets (with the pets' health records): those deletes now fail instead, like payments and
-- orders already did. Vets keep their consult history and the records stay for disputes.
-- To remove someone, delete or anonymise their activity on purpose first (scripts/clear-demo.ts).
SET lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "appointments" DROP CONSTRAINT "appointments_owner_id_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "consults" DROP CONSTRAINT "consults_owner_id_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "patients" DROP CONSTRAINT "patients_owner_id_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "quick_requests" DROP CONSTRAINT "quick_requests_owner_id_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "reviews" DROP CONSTRAINT "reviews_owner_id_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consults" ADD CONSTRAINT "consults_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quick_requests" ADD CONSTRAINT "quick_requests_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;