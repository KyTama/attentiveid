CREATE TABLE "ad_spend_daily" (
	"day" text NOT NULL,
	"ad_id" text NOT NULL,
	"ad_name" text DEFAULT '' NOT NULL,
	"campaign" text DEFAULT '' NOT NULL,
	"spend" double precision DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ad_spend_daily_day_ad_id_pk" PRIMARY KEY("day","ad_id")
);
--> statement-breakpoint
CREATE TABLE "ad_tracker_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"test" text NOT NULL,
	"type" text NOT NULL,
	"ref" text NOT NULL,
	"day" text NOT NULL,
	"utm_campaign" text DEFAULT '' NOT NULL,
	"utm_content" text DEFAULT '' NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "test_events_once_idx" ON "test_events" USING btree ("test","type","ref","day");--> statement-breakpoint
CREATE INDEX "test_events_day_idx" ON "test_events" USING btree ("day");