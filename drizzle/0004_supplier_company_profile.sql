ALTER TABLE "materials" ADD COLUMN "required_capabilities" jsonb;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "employee_range" text;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "founded_year" integer;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "company_type" text;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "portal_status" text;