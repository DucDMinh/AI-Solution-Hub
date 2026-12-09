CREATE TABLE "news_pricing_rows" (
	"id" serial PRIMARY KEY NOT NULL,
	"group_key" varchar(16) NOT NULL,
	"position" integer NOT NULL,
	"updated_on" date NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"kind" text NOT NULL,
	"price_main" text NOT NULL,
	"price_secondary" text,
	"cost_estimate" text,
	"offer" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_pricing_rows_group_position_unique" UNIQUE("group_key","position"),
	CONSTRAINT "news_pricing_rows_group_key_check" CHECK ("news_pricing_rows"."group_key" in ('image', 'chat'))
);
--> statement-breakpoint
CREATE TABLE "news_sync_results" (
	"sync_id" integer PRIMARY KEY NOT NULL,
	"status" varchar(16) NOT NULL,
	"total_rows" integer DEFAULT 0 NOT NULL,
	"imported_rows" integer DEFAULT 0 NOT NULL,
	"error_message" text
);
--> statement-breakpoint
ALTER TABLE "news_sync_results" ADD CONSTRAINT "news_sync_results_sync_id_sync_logs_id_fk" FOREIGN KEY ("sync_id") REFERENCES "public"."sync_logs"("id") ON DELETE cascade ON UPDATE no action;