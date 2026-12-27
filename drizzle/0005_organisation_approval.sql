ALTER TYPE "public"."notification_type" ADD VALUE 'organisation_approved';--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "organisation_id" uuid;--> statement-breakpoint
ALTER TABLE "organisation" ADD COLUMN "proof" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "organisation" ADD COLUMN "created_by_id" text;--> statement-breakpoint
ALTER TABLE "organisation" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation" ADD CONSTRAINT "organisation_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Organisations from before this rule count as approved.
UPDATE "organisation" SET "approved_at" = now();