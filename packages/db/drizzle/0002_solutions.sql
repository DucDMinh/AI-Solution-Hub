CREATE TABLE "ai_solutions" (
	"id" varchar(120) PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"domain" varchar(64) NOT NULL,
	"tech_type" varchar(32) NOT NULL,
	"status" varchar(16) NOT NULL,
	"status_updated_at" timestamp with time zone,
	"status_updated_by" varchar(16),
	"status_version" integer DEFAULT 1 NOT NULL,
	"added_date" date NOT NULL,
	"deploy_year" varchar(32),
	"location" varchar(255) NOT NULL,
	"summary" text NOT NULL,
	"hardware" text,
	"software" text NOT NULL,
	"reason" text NOT NULL,
	"impact" text NOT NULL,
	"metrics_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sources_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"operation_details" text NOT NULL,
	"images_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"videos_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tags_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"scale_tier" varchar(16),
	"sheet_updated_at" timestamp with time zone,
	"feasibility" varchar(20),
	"internal_note" text,
	"is_shortlisted" boolean DEFAULT false NOT NULL,
	"custom_tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"evaluated_at" timestamp with time zone,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	"notified_at" timestamp with time zone,
	"is_archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tag_definitions" (
	"id" serial PRIMARY KEY NOT NULL,
	"group_key" varchar(64) NOT NULL,
	"slug" varchar(120) NOT NULL,
	"display_label" varchar(255) NOT NULL,
	"color_hex" varchar(7),
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"aliases" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ai_solutions_is_archived_status_idx" ON "ai_solutions" USING btree ("is_archived","status");--> statement-breakpoint
CREATE INDEX "ai_solutions_feasibility_idx" ON "ai_solutions" USING btree ("feasibility");--> statement-breakpoint
CREATE INDEX "ai_solutions_domain_idx" ON "ai_solutions" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "ai_solutions_tech_type_idx" ON "ai_solutions" USING btree ("tech_type");--> statement-breakpoint
CREATE INDEX "ai_solutions_scale_tier_idx" ON "ai_solutions" USING btree ("scale_tier");--> statement-breakpoint
CREATE INDEX "ai_solutions_is_shortlisted_idx" ON "ai_solutions" USING btree ("is_shortlisted");--> statement-breakpoint
CREATE INDEX "ai_solutions_is_archived_feasibility_idx" ON "ai_solutions" USING btree ("is_archived","feasibility");--> statement-breakpoint
CREATE INDEX "ai_solutions_sheet_updated_at_idx" ON "ai_solutions" USING btree ("sheet_updated_at");--> statement-breakpoint
CREATE INDEX "ai_solutions_added_date_idx" ON "ai_solutions" USING btree ("added_date");--> statement-breakpoint
CREATE INDEX "ai_solutions_notified_at_archived_idx" ON "ai_solutions" USING btree ("notified_at","is_archived");--> statement-breakpoint
CREATE UNIQUE INDEX "tag_definitions_group_key_slug_unique" ON "tag_definitions" USING btree ("group_key","slug");--> statement-breakpoint
CREATE INDEX "tag_definitions_group_key_sort_order_idx" ON "tag_definitions" USING btree ("group_key","sort_order","is_active");