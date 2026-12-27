DROP INDEX "mail_outbox_send_at_index";--> statement-breakpoint
ALTER TABLE "mail_outbox" ADD COLUMN "can_wait" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "mail_outbox_can_wait_send_at_index" ON "mail_outbox" USING btree ("can_wait","send_at");