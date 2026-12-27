ALTER TYPE "public"."notification_type" ADD VALUE 'ticket_received';--> statement-breakpoint
ALTER TABLE "ticket" ADD COLUMN "passed_on" boolean DEFAULT false NOT NULL;