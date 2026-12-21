ALTER TABLE "ai_solutions" ADD COLUMN "auto_cover_url" text;--> statement-breakpoint
ALTER TABLE "ai_solutions" ADD COLUMN "auto_cover_attempted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ai_solutions" ADD COLUMN "auto_cover_cursor" integer;--> statement-breakpoint
ALTER TABLE "ai_solutions" ADD COLUMN "auto_cover_sources_key" text;--> statement-breakpoint
ALTER TABLE "sync_logs" ADD COLUMN "auto_cover_warnings" integer DEFAULT 0 NOT NULL;