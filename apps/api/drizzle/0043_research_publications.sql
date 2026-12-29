CREATE TABLE IF NOT EXISTS "research_authors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"openalex_id" text DEFAULT '' NOT NULL,
	"photo_url" text DEFAULT '' NOT NULL,
	"synced" jsonb NOT NULL,
	"edits" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source" text DEFAULT 'sync' NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"synced_at" timestamp with time zone,
	"sync_error" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "research_publications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"openalex_id" text DEFAULT '' NOT NULL,
	"synced" jsonb NOT NULL,
	"edits" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source" text DEFAULT 'sync' NOT NULL,
	"researcher_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"related" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"pending" boolean DEFAULT false NOT NULL,
	"doi_ok" boolean DEFAULT true NOT NULL,
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "research_publications_slug_idx" ON "research_publications" USING btree ("slug");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "research_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"last_auto_at" timestamp with time zone
);
