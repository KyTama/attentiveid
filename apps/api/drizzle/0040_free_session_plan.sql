ALTER TABLE "free_session_submissions" ADD COLUMN IF NOT EXISTS "plan_intent" text;--> statement-breakpoint
ALTER TABLE "free_session_submissions" ADD COLUMN IF NOT EXISTS "plan_goal" text;--> statement-breakpoint
ALTER TABLE "free_session_submissions" ADD COLUMN IF NOT EXISTS "plan_sessions" integer;--> statement-breakpoint
ALTER TABLE "free_session_submissions" ADD COLUMN IF NOT EXISTS "plan_fee" integer;--> statement-breakpoint
ALTER TABLE "free_session_submissions" ADD COLUMN IF NOT EXISTS "plan_fee_reason" text;--> statement-breakpoint
ALTER TABLE "free_session_submissions" ADD COLUMN IF NOT EXISTS "plan_committed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "free_session_submissions" ADD COLUMN IF NOT EXISTS "form_lang" text;
