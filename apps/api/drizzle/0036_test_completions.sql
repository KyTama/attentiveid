CREATE TABLE "test_completions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"test" text NOT NULL,
	"submission_id" text NOT NULL,
	"participant_id" text,
	"utm_source" text DEFAULT '' NOT NULL,
	"utm_medium" text DEFAULT '' NOT NULL,
	"utm_campaign" text DEFAULT '' NOT NULL,
	"utm_content" text DEFAULT '' NOT NULL,
	"completed_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "test_completions_submission_idx" ON "test_completions" USING btree ("test","submission_id");--> statement-breakpoint
CREATE INDEX "test_completions_completed_idx" ON "test_completions" USING btree ("completed_at");