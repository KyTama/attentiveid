CREATE TABLE "update_log_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" text NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"uploaded_by" text DEFAULT '' NOT NULL,
	"drive_folder_id" text,
	"drive_copied_at" timestamp with time zone,
	"drive_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "update_log_files_entry_idx" ON "update_log_files" USING btree ("entry_id");