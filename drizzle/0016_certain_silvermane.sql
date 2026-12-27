CREATE TABLE "door_action" (
	"event_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	CONSTRAINT "door_action_event_id_id_pk" PRIMARY KEY("event_id","id")
);
--> statement-breakpoint
ALTER TABLE "ticket" ADD COLUMN "scan_id" uuid;--> statement-breakpoint
ALTER TABLE "door_action" ADD CONSTRAINT "door_action_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE cascade ON UPDATE no action;