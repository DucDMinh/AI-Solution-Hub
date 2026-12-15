CREATE TABLE "telegram_deliveries" (
	"id" serial PRIMARY KEY NOT NULL,
	"chat_id" bigint NOT NULL,
	"solution_id" varchar(120) NOT NULL,
	"state" varchar(16) DEFAULT 'pending' NOT NULL,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"sync_log_id" integer,
	"claimed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telegram_deliveries_chat_solution_unique" UNIQUE("chat_id","solution_id")
);
--> statement-breakpoint
CREATE TABLE "telegram_subscriber_domains" (
	"chat_id" bigint NOT NULL,
	"domain_slug" varchar(120) NOT NULL,
	CONSTRAINT "telegram_subscriber_domains_chat_id_domain_slug_pk" PRIMARY KEY("chat_id","domain_slug")
);
--> statement-breakpoint
CREATE TABLE "telegram_subscribers" (
	"chat_id" bigint PRIMARY KEY NOT NULL,
	"all_domains" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "telegram_deliveries" ADD CONSTRAINT "telegram_deliveries_chat_id_telegram_subscribers_chat_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."telegram_subscribers"("chat_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_deliveries" ADD CONSTRAINT "telegram_deliveries_solution_id_ai_solutions_id_fk" FOREIGN KEY ("solution_id") REFERENCES "public"."ai_solutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_subscriber_domains" ADD CONSTRAINT "telegram_subscriber_domains_chat_id_telegram_subscribers_chat_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."telegram_subscribers"("chat_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "telegram_deliveries_state_chat_idx" ON "telegram_deliveries" USING btree ("state","chat_id");--> statement-breakpoint
CREATE INDEX "telegram_deliveries_solution_id_idx" ON "telegram_deliveries" USING btree ("solution_id");