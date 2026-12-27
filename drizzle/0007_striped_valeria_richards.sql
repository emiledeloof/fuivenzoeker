ALTER TYPE "public"."notification_type" ADD VALUE 'event_changed' BEFORE 'organisation_approved';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'event_reminder' BEFORE 'organisation_approved';--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "known_details" jsonb;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "announce_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "reminded_for" date;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "changes" jsonb;