CREATE TYPE "public"."door_payment" AS ENUM('cash', 'card', 'both');--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "door_price" integer;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "door_payment" "door_payment";--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "cloakroom" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "transport" text DEFAULT '' NOT NULL;