CREATE TABLE "news_clusters" (
	"id" serial PRIMARY KEY NOT NULL,
	"cluster_key" text NOT NULL,
	"code" text NOT NULL,
	"position" integer NOT NULL,
	"updated_on" date NOT NULL,
	"title" text NOT NULL,
	"image_summary" text DEFAULT '' NOT NULL,
	"chat_summary" text DEFAULT '' NOT NULL,
	"digest" text DEFAULT '' NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_clusters_cluster_key_unique" UNIQUE("cluster_key"),
	CONSTRAINT "news_clusters_position_unique" UNIQUE("position")
);
--> statement-breakpoint
CREATE TABLE "news_deals" (
	"id" serial PRIMARY KEY NOT NULL,
	"cluster_id" integer NOT NULL,
	"position" integer NOT NULL,
	"updated_on" date NOT NULL,
	"group_key" varchar(16) NOT NULL,
	"provider" text NOT NULL,
	"name" text NOT NULL,
	"original_price" text DEFAULT '' NOT NULL,
	"deal_price" text DEFAULT '' NOT NULL,
	"saving" text DEFAULT '' NOT NULL,
	"how_to" text DEFAULT '' NOT NULL,
	"conditions" text DEFAULT '' NOT NULL,
	"link_label" text DEFAULT '' NOT NULL,
	"link_url" text,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_deals_position_unique" UNIQUE("position"),
	CONSTRAINT "news_deals_group_key_check" CHECK ("news_deals"."group_key" in ('image', 'chat'))
);
--> statement-breakpoint
ALTER TABLE "news_pricing_rows" ADD COLUMN "source_url" text;--> statement-breakpoint
ALTER TABLE "news_deals" ADD CONSTRAINT "news_deals_cluster_id_news_clusters_id_fk" FOREIGN KEY ("cluster_id") REFERENCES "public"."news_clusters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "news_deals_cluster_id_idx" ON "news_deals" USING btree ("cluster_id");