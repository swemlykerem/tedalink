import { sql } from "drizzle-orm";
import {
  boolean, check, date, doublePrecision, foreignKey, index, integer, jsonb, pgTable, primaryKey, serial, text,
  timestamp, unique, uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  ApprovalStatus, AvailabilityStatus, CapacitySource, DisputeStatus, Location, MaterialCategory, MaterialUnit,
  Dataset, SupplierCertificate,
} from "@/domain/types";
import type { MemberRole, OrganizationKind } from "@/lib/session-types";

const id = () => text("id").primaryKey();
const created = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updated = () => timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date());
const expires = () => timestamp("expires_at", { withTimezone: true }).notNull();

export const user = pgTable("user", {
  id: id(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text(),
  createdAt: created(),
  updatedAt: updated(),
});

const userId = () => text("user_id").notNull().references(() => user.id, { onDelete: "cascade" });

export const organization = pgTable("organization", {
  id: id(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  logo: text(),
  metadata: text(),
  createdAt: created(),
  kind: text().$type<OrganizationKind>().notNull(),
  isDemo: boolean("is_demo").notNull().default(false),
  demoToday: date("demo_today"),
  taxNumber: text("tax_number").unique(),
  city: text().notNull(),
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
});

const organizationId = () => text("organization_id").references(() => organization.id);

export const session = pgTable("session", {
  id: id(),
  token: text().notNull().unique(),
  expiresAt: expires(),
  createdAt: created(),
  updatedAt: updated(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: userId(),
  activeOrganizationId: text("active_organization_id"),
}, t => [index().on(t.userId)]);

export const account = pgTable("account", {
  id: id(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: userId(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text(),
  password: text(),
  createdAt: created(),
  updatedAt: updated(),
}, t => [index().on(t.userId), unique().on(t.providerId, t.accountId)]);

export const verification = pgTable("verification", {
  id: id(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: expires(),
  createdAt: created(),
  updatedAt: updated(),
}, t => [index().on(t.identifier)]);

export const member = pgTable("member", {
  id: id(),
  organizationId: organizationId().notNull(),
  userId: userId(),
  role: text().$type<MemberRole>().notNull(),
  createdAt: created(),
}, t => [unique().on(t.userId, t.organizationId), index().on(t.organizationId)]);

export const invitation = pgTable("invitation", {
  id: id(),
  organizationId: organizationId().notNull(),
  email: text().notNull(),
  role: text(),
  status: text().notNull(),
  expiresAt: expires(),
  createdAt: created(),
  inviterId: text("inviter_id").notNull().references(() => user.id),
}, t => [index().on(t.organizationId), index().on(t.email)]);

export const companies = pgTable("companies", {
  id: id(),
  organizationId: organizationId().notNull().unique(),
  name: text().notNull(),
  sector: text().notNull(),
  location: jsonb().$type<Location>().notNull(),
  downtimeCostPerDayTry: doublePrecision("downtime_cost_per_day_try").notNull(),
});

export const suppliers = pgTable("suppliers", {
  id: id(),
  organizationId: organizationId().unique(),
  name: text().notNull(),
  location: jsonb().$type<Location>().notNull(),
  categories: jsonb().$type<MaterialCategory[]>().notNull(),
  capabilities: jsonb().$type<string[]>().notNull().default([]),
  certificates: jsonb().$type<SupplierCertificate[]>().notNull().default([]),
  groupId: text("group_id"),
  zone: text(),
  employeeRange: text("employee_range"),
  foundedYear: integer("founded_year"),
  companyType: text("company_type").$type<"manufacturer" | "distributor">(),
  portalStatus: text("portal_status").$type<"joined" | "invited" | "notInvited">(),
  isSoleProprietorship: boolean("is_sole_proprietorship").notNull(),
});

export const materials = pgTable("materials", {
  id: id(),
  companyId: text("company_id").references(() => companies.id),
  isDemo: boolean("is_demo").notNull().default(false),
  name: text().notNull(),
  category: text().$type<MaterialCategory>().notNull(),
  unit: text().$type<MaterialUnit>().notNull(),
  unitWeightKg: doublePrecision("unit_weight_kg").notNull(),
  unitVolumeDm3: doublePrecision("unit_volume_dm3").notNull(),
  requiresApproval: boolean("requires_approval").notNull(),
  requiredCertificates: jsonb("required_certificates").$type<string[]>(),
  requiredCapabilities: jsonb("required_capabilities").$type<string[]>(),
});

const supplierId = () => text("supplier_id").notNull().references(() => suppliers.id);
const companyId = () => text("company_id").notNull().references(() => companies.id);
const materialId = () => text("material_id").notNull().references(() => materials.id);

export const materialStock = pgTable("material_stock", {
  companyId: companyId(),
  materialId: materialId(),
  onHandQty: doublePrecision("on_hand_qty").notNull(),
  dailyUseQty: doublePrecision("daily_use_qty").notNull(),
  updatedAt: date("updated_at").notNull(),
}, t => [primaryKey({ columns: [t.companyId, t.materialId] })]);

export const products = pgTable("products", {
  id: id(),
  companyId: companyId(),
  name: text().notNull(),
  unit: text().notNull(),
  createdAt: date("created_at").notNull(),
}, t => [unique().on(t.companyId, t.id)]);

export const productMaterials = pgTable("product_materials", {
  productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  materialId: materialId(),
  qtyPerUnit: doublePrecision("qty_per_unit").notNull(),
}, t => [
  primaryKey({ columns: [t.productId, t.materialId] }),
  check("positive_qty_per_unit", sql`${t.qtyPerUnit} > 0`),
]);

export const productionPlan = pgTable("production_plan", {
  companyId: companyId(),
  productId: text("product_id").notNull(),
  date: date().notNull(),
  qty: doublePrecision().notNull(),
}, t => [
  primaryKey({ columns: [t.companyId, t.productId, t.date] }),
  foreignKey({ columns: [t.companyId, t.productId], foreignColumns: [products.companyId, products.id] })
    .onDelete("cascade"),
  check("nonnegative_planned_qty", sql`${t.qty} >= 0`),
]);

export const supplierMaterials = pgTable("supplier_materials", {
  supplierId: supplierId(),
  materialId: materialId(),
  statedPrepDays: integer("stated_prep_days").notNull(),
  minOrderQty: doublePrecision("min_order_qty").notNull(),
}, t => [primaryKey({ columns: [t.supplierId, t.materialId] })]);

export const approvals = pgTable("approvals", {
  companyId: companyId(),
  supplierId: supplierId(),
  materialId: materialId(),
  status: text().$type<ApprovalStatus>().notNull(),
}, t => [primaryKey({ columns: [t.companyId, t.supplierId, t.materialId] })]);

export const capacity = pgTable("capacity", {
  supplierId: supplierId(),
  materialId: materialId(),
  confirmedForCompanyId: text("confirmed_for_company_id").references(() => companies.id),
  weekStart: date("week_start").notNull(),
  availableQty: doublePrecision("available_qty").notNull(),
  source: text().$type<CapacitySource>().notNull(),
  updatedAt: date("updated_at").notNull(),
}, t => [primaryKey({ columns: [t.supplierId, t.materialId, t.weekStart] })]);

export const orders = pgTable("orders", {
  id: id(),
  requestId: text("request_id").unique().references(() => availabilityRequests.id, { onDelete: "set null" }),
  isSample: boolean("is_sample").notNull().default(false),
  companyId: companyId(),
  externalRef: text("external_ref"),
  supplierId: supplierId(),
  materialId: materialId(),
  qty: doublePrecision().notNull(),
  unitPriceTry: doublePrecision("unit_price_try").notNull(),
  orderDate: date("order_date").notNull(),
  promisedDispatchDate: date("promised_dispatch_date").notNull(),
  promisedDeliveryDate: date("promised_delivery_date").notNull(),
}, t => [index().on(t.companyId), index().on(t.supplierId), uniqueIndex().on(t.companyId, t.externalRef)]);

const orderId = () => text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" });

export const orderStages = pgTable("order_stages", {
  sequence: serial().primaryKey(),
  orderId: orderId(),
  supplierId: supplierId(),
  stage: text().$type<NonNullable<Dataset["orderStages"]>[number]["stage"]>().notNull(),
  at: timestamp({ withTimezone: true }).notNull(),
  note: text(),
}, t => [index().on(t.orderId, t.sequence)]);

export const deliveries = pgTable("deliveries", {
  orderId: orderId().primaryKey(),
  dispatchDate: date("dispatch_date"),
  // Preserve the lead-time input while a supplier-reported shipment is open.
  dispatchTracked: boolean("dispatch_tracked").notNull().default(false),
  priorDispatchDate: date("prior_dispatch_date"),
  deliveryDate: date("delivery_date"),
  waybillQty: doublePrecision("waybill_qty"),
  acceptedQty: doublePrecision("accepted_qty"),
  invoicedQty: doublePrecision("invoiced_qty"),
  rejectedQty: doublePrecision("rejected_qty"),
});

export const disputes = pgTable("disputes", {
  id: id(),
  sequence: serial().notNull(),
  supplierId: supplierId(),
  orderId: orderId(),
  text: text().notNull(),
  status: text().$type<DisputeStatus>().notNull(),
  createdAt: date("created_at").notNull(),
}, t => [index().on(t.orderId)]);

export const availabilityRequests = pgTable("availability_requests", {
  id: id(),
  sequence: serial().notNull(),
  companyId: companyId(),
  supplierId: supplierId(),
  materialId: materialId(),
  qty: doublePrecision().notNull(),
  neededBy: date("needed_by").notNull(),
  status: text().$type<AvailabilityStatus>().notNull(),
  createdAt: date("created_at").notNull(),
  respondedAt: date("responded_at"),
  confirmedQty: doublePrecision("confirmed_qty"),
  unitPriceTry: doublePrecision("unit_price_try"),
  confirmedDispatchDate: date("confirmed_dispatch_date"),
}, t => [index().on(t.companyId), index().on(t.supplierId)]);

// Keep historical identifiers even if a membership or account later disappears.
export const auditLog = pgTable("audit_log", {
  id: id().$defaultFn(() => crypto.randomUUID()),
  organizationId: text("organization_id").notNull(),
  userId: text("user_id").notNull(),
  action: text().notNull(),
  entity: text().notNull(),
  entityId: text("entity_id").notNull(),
  at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  detail: jsonb().notNull().default({}),
});

export const mailOutbox = pgTable("mail_outbox", {
  id: id().$defaultFn(() => crypto.randomUUID()),
  to: text().notNull(),
  subject: text().notNull(),
  text: text().notNull(),
  link: text(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
});

// Keep deployment spend across demo resets and account deletions.
export const aiUsage = pgTable("ai_usage", {
  id: serial().primaryKey(),
  createdAt: created(),
  userId: text("user_id"),
  purpose: text().notNull(),
  model: text().notNull(),
  inputTokens: integer("input_tokens").notNull(),
  outputTokens: integer("output_tokens").notNull(),
  cacheReadTokens: integer("cache_read_tokens").notNull(),
  cacheWriteTokens: integer("cache_write_tokens").notNull(),
  usd: doublePrecision().notNull(),
}, t => [index().on(t.userId)]);
