CREATE TABLE "material_stock" (
	"company_id" text NOT NULL,
	"material_id" text NOT NULL,
	"on_hand_qty" double precision NOT NULL,
	"daily_use_qty" double precision NOT NULL,
	"updated_at" date NOT NULL,
	CONSTRAINT "material_stock_company_id_material_id_pk" PRIMARY KEY("company_id","material_id")
);
--> statement-breakpoint
ALTER TABLE "materials" ADD COLUMN "company_id" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "external_ref" text;--> statement-breakpoint
ALTER TABLE "material_stock" ADD CONSTRAINT "material_stock_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_stock" ADD CONSTRAINT "material_stock_material_id_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "materials" ADD CONSTRAINT "materials_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "orders_company_id_external_ref_index" ON "orders" USING btree ("company_id","external_ref");
--> statement-breakpoint
-- Existing demo installations skip seeding on startup. Populate only their new stock table.
INSERT INTO material_stock (company_id, material_id, on_hand_qty, daily_use_qty, updated_at)
SELECT c.id, m.id, s.on_hand, s.daily_use, o.demo_today
FROM companies c
JOIN organization o ON o.id = c.organization_id
CROSS JOIN (VALUES ('m-civata', 750, 500), ('m-strec', 24, 3), ('m-yag', 150, 25))
  AS s(material_id, on_hand, daily_use)
JOIN materials m ON m.id = s.material_id AND m.is_demo
WHERE c.id = 'c1' AND o.id = 'demo-c1' AND o.is_demo AND o.demo_today IS NOT NULL;
