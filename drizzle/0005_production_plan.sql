CREATE TABLE "product_materials" (
	"product_id" text NOT NULL,
	"material_id" text NOT NULL,
	"qty_per_unit" double precision NOT NULL,
	CONSTRAINT "product_materials_product_id_material_id_pk" PRIMARY KEY("product_id","material_id"),
	CONSTRAINT "positive_qty_per_unit" CHECK ("product_materials"."qty_per_unit" > 0)
);
--> statement-breakpoint
CREATE TABLE "production_plan" (
	"company_id" text NOT NULL,
	"product_id" text NOT NULL,
	"date" date NOT NULL,
	"qty" double precision NOT NULL,
	CONSTRAINT "production_plan_company_id_product_id_date_pk" PRIMARY KEY("company_id","product_id","date"),
	CONSTRAINT "nonnegative_planned_qty" CHECK ("production_plan"."qty" >= 0)
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" text PRIMARY KEY NOT NULL,
	"company_id" text NOT NULL,
	"name" text NOT NULL,
	"unit" text NOT NULL,
	"created_at" date NOT NULL,
	CONSTRAINT "products_company_id_id_unique" UNIQUE("company_id","id")
);
--> statement-breakpoint
ALTER TABLE "product_materials" ADD CONSTRAINT "product_materials_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_materials" ADD CONSTRAINT "product_materials_material_id_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_plan" ADD CONSTRAINT "production_plan_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_plan" ADD CONSTRAINT "production_plan_company_id_product_id_products_company_id_id_fk" FOREIGN KEY ("company_id","product_id") REFERENCES "public"."products"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;