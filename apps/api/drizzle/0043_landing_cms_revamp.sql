ALTER TYPE "public"."landing_section_key" ADD VALUE IF NOT EXISTS 'ourLocations';--> statement-breakpoint
ALTER TABLE "landing_sections" DROP CONSTRAINT IF EXISTS "landing_sections_position_range";--> statement-breakpoint
ALTER TABLE "landing_sections" DROP CONSTRAINT IF EXISTS "landing_sections_key_position_match";--> statement-breakpoint
ALTER TABLE "landing_revisions" ADD COLUMN IF NOT EXISTS "section_order" jsonb;--> statement-breakpoint
ALTER TABLE "landing_sections" ADD COLUMN IF NOT EXISTS "extra" jsonb;--> statement-breakpoint
ALTER TABLE "landing_sections" ADD CONSTRAINT "landing_sections_position_range" CHECK ("landing_sections"."position" between 0 and 9);--> statement-breakpoint
ALTER TABLE "landing_sections" ADD CONSTRAINT "landing_sections_key_position_match" CHECK (
        case "landing_sections"."key"::text
            when 'hero' then 0
            when 'supportExplorer' then 1
            when 'carePromise' then 2
            when 'featuredPsychologists' then 3
            when 'careJourney' then 4
            when 'clientStories' then 5
            when 'consultationReassurance' then 6
            when 'frequentlyAskedQuestions' then 7
            when 'closingInvitation' then 8
            when 'ourLocations' then 9
        end = "landing_sections"."position"
    );