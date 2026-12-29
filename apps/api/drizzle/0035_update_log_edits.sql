CREATE TABLE "update_log_edits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"commit_id" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"title" text,
	"detail" text,
	"removed" boolean DEFAULT false NOT NULL,
	"updated_by" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "update_log_edits_commit_idx" ON "update_log_edits" USING btree ("commit_id");