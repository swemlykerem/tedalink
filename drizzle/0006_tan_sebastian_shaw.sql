CREATE TABLE "ai_usage" (
	"id" serial PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text,
	"purpose" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer NOT NULL,
	"output_tokens" integer NOT NULL,
	"cache_read_tokens" integer NOT NULL,
	"cache_write_tokens" integer NOT NULL,
	"usd" double precision NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ai_usage_user_id_index" ON "ai_usage" USING btree ("user_id");