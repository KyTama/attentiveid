ALTER TYPE "public"."user_role" ADD VALUE 'custom';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "permissions" jsonb DEFAULT '{}'::jsonb NOT NULL;