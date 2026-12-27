ALTER TABLE "event" ADD COLUMN "walk_ins" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_walk_ins_not_negative" CHECK ("event"."walk_ins" >= 0);