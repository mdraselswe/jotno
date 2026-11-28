CREATE TYPE "public"."adoption_status" AS ENUM('available', 'adopted', 'closed', 'hidden');--> statement-breakpoint
CREATE TABLE "adoption_interests" (
	"post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"rules_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "adoption_interests_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "adoption_interests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "adoption_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"patient_id" uuid,
	"name" text NOT NULL,
	"species_id" integer NOT NULL,
	"breed_id" integer,
	"sex" "sex" DEFAULT 'unknown' NOT NULL,
	"birth_date" date,
	"vaccinated" boolean DEFAULT false NOT NULL,
	"neutered" boolean DEFAULT false NOT NULL,
	"district_id" integer NOT NULL,
	"area_id" integer,
	"description" text NOT NULL,
	"photo_paths" text[] DEFAULT '{}'::text[] NOT NULL,
	"contact_phone" text NOT NULL,
	"on_whatsapp" boolean DEFAULT true NOT NULL,
	"status" "adoption_status" DEFAULT 'available' NOT NULL,
	"interest_count" integer DEFAULT 0 NOT NULL,
	"report_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"pledged_at" timestamp with time zone NOT NULL,
	"rules_version" text NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "adoption_posts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "adoption_interests" ADD CONSTRAINT "adoption_interests_post_id_adoption_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."adoption_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adoption_interests" ADD CONSTRAINT "adoption_interests_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adoption_posts" ADD CONSTRAINT "adoption_posts_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adoption_posts" ADD CONSTRAINT "adoption_posts_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adoption_posts" ADD CONSTRAINT "adoption_posts_species_id_species_id_fk" FOREIGN KEY ("species_id") REFERENCES "public"."species"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adoption_posts" ADD CONSTRAINT "adoption_posts_breed_id_breeds_id_fk" FOREIGN KEY ("breed_id") REFERENCES "public"."breeds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adoption_posts" ADD CONSTRAINT "adoption_posts_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adoption_posts" ADD CONSTRAINT "adoption_posts_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adoption_interest_user_idx" ON "adoption_interests" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "adoption_list_idx" ON "adoption_posts" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "adoption_owner_idx" ON "adoption_posts" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "adoption_expiry_idx" ON "adoption_posts" USING btree ("expires_at");