CREATE TABLE IF NOT EXISTS "booking_funnel_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site" text NOT NULL,
	"ref" text NOT NULL,
	"step" integer NOT NULL,
	"day" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "booking_funnel_once_idx" ON "booking_funnel_events" USING btree ("site","ref","step");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "booking_funnel_day_idx" ON "booking_funnel_events" USING btree ("day");
