ALTER TABLE "messages" ADD COLUMN "audio_path" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "audio_ms" integer;--> statement-breakpoint
-- Voice messages live in the private bucket next to chat photos (read through short signed URLs).
UPDATE storage.buckets
SET allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'audio/mp4', 'audio/webm', 'audio/ogg']
WHERE id = 'private';
