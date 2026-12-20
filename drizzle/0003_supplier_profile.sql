ALTER TABLE "materials" ADD COLUMN "required_certificates" jsonb;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "capabilities" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "certificates" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "group_id" text;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "zone" text;