ALTER TABLE "articles" ADD COLUMN "lang" text DEFAULT 'bn' NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "lang" text DEFAULT 'bn' NOT NULL;--> statement-breakpoint
-- Existing rows: Bangla when the text has at least as many Bangla characters as Latin
-- letters, else English (the rule textLocale in src/lib/metadata.ts uses for new rows).
UPDATE "questions" SET "lang" = CASE
  WHEN length(regexp_replace("title" || ' ' || "body", '[^ঀ-৿]', '', 'g'))
    >= length(regexp_replace("title" || ' ' || "body", '[^A-Za-z]', '', 'g')) THEN 'bn'
  ELSE 'en' END;--> statement-breakpoint
UPDATE "articles" SET "lang" = CASE
  WHEN length(regexp_replace("title" || ' ' || "body", '[^ঀ-৿]', '', 'g'))
    >= length(regexp_replace("title" || ' ' || "body", '[^A-Za-z]', '', 'g')) THEN 'bn'
  ELSE 'en' END;
