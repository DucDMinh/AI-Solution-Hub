ALTER TABLE "ai_solutions" ALTER COLUMN "title" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "ai_solutions" ALTER COLUMN "deploy_year" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "ai_solutions" ALTER COLUMN "location" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "ai_solutions" ADD COLUMN "metrics_raw" text;