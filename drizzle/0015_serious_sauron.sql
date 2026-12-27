ALTER TABLE "event_message" ADD COLUMN "state" text DEFAULT 'sent' NOT NULL;--> statement-breakpoint
ALTER TABLE "report" ADD COLUMN "automatic" boolean DEFAULT false NOT NULL;