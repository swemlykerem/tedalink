import { hashPassword } from "better-auth/crypto";
import { inArray, sql } from "drizzle-orm";
import raw from "../../../data/dataset.json";
import credentials from "../../../data/demo-accounts.json";
import { addDays } from "@/domain/dates";
import type { PlanEstimate } from "@/domain/impact";
import type { Dataset } from "@/domain/types";
import { exampleAccounts } from "@/features/auth/exampleAccounts";
import type { Database } from "./client";
import * as t from "./schema";

const seed = raw as Dataset;

export function examplesEnabled() {
  return process.env.DEMO_ENABLED === "true" ||
    (process.env.NODE_ENV !== "production" && process.env.DEMO_ENABLED !== "false");
}

export const demos = credentials.accounts.map(({ id, email }) => {
  const buyer = seed.companies.find(c => c.id === id);
  const entity = buyer ?? seed.suppliers.find(s => s.id === id)!;
  return {
    id, email, label: entity.name, city: entity.location.city,
    account: id === seed.currentCompanyId ? "buyer" : id,
    kind: buyer ? "buyer" as const : "supplier" as const,
    organizationId: "demo-" + id, userId: "demo-user-" + id,
  };
});

export const publicDemos = exampleAccounts.map(account => demos.find(d => d.account === account)!);

// Only replace the purchasing records owned by the fixed demo identities. Keep
// sessions, audit history and unrelated organizations intact across resets.
export async function seedDemo(tx: Database) {
  const companyIds = seed.companies.map(c => c.id);
  const supplierIds = seed.suppliers.map(s => s.id);
  const password = await hashPassword(credentials.password);
  for (const { organizationId, userId, kind, label, email, city } of demos) {
    const profile = { name: label, city, logo: null };
    await tx.insert(t.organization).values({
      id: organizationId, slug: organizationId, kind, ...profile, isDemo: true, demoToday: seed.today,
    }).onConflictDoUpdate({ target: t.organization.id, set: profile });
    await tx.insert(t.user).values({ id: userId, email, name: label, emailVerified: true })
      .onConflictDoUpdate({
        target: t.user.id,
        // Override the automatic timestamp update so only the display name changes.
        set: { name: label, updatedAt: t.user.updatedAt },
      });
    await tx.insert(t.account).values({
      id: userId, userId, accountId: userId, providerId: "credential", password,
    }).onConflictDoUpdate({ target: t.account.id, set: { password } });
    await tx.insert(t.member).values({ id: userId, userId, organizationId, role: "owner" })
      .onConflictDoUpdate({ target: t.member.id, set: { role: "owner" } });
  }

  await tx.delete(t.availabilityRequests).where(inArray(t.availabilityRequests.companyId, companyIds));
  await tx.delete(t.orders).where(inArray(t.orders.companyId, companyIds));
  await tx.delete(t.approvals).where(inArray(t.approvals.companyId, companyIds));
  await tx.delete(t.capacity).where(inArray(t.capacity.supplierId, supplierIds));
  await tx.delete(t.supplierMaterials).where(inArray(t.supplierMaterials.supplierId, supplierIds));
  await tx.delete(t.materialStock).where(inArray(t.materialStock.companyId, companyIds));
  await tx.delete(t.products).where(inArray(t.products.companyId, companyIds));
  await tx.delete(t.materials).where(inArray(t.materials.companyId, companyIds));
  await tx.delete(t.companies).where(inArray(t.companies.id, companyIds));
  await tx.delete(t.suppliers).where(inArray(t.suppliers.id, supplierIds));
  await tx.delete(t.materials).where(inArray(t.materials.id, seed.materials.map(m => m.id)));

  await tx.insert(t.companies).values(seed.companies.map(c => ({ ...c, organizationId: "demo-" + c.id })));
  await tx.insert(t.suppliers).values(seed.suppliers.map(s => ({
    ...s, organizationId: "demo-" + s.id,
    // The text column accepts subcontractors, but the Drizzle type still lists only two roles.
    companyType: s.companyType === "subcontractor" ? sql`${s.companyType}` : s.companyType,
  })));
  await tx.insert(t.materials).values(seed.materials.map(m => ({ ...m, isDemo: true })));
  await tx.insert(t.materialStock).values(raw.stock);
  await tx.insert(t.products).values(seed.products);
  await tx.insert(t.productMaterials).values(seed.productMaterials);
  await tx.insert(t.productionPlan).values(seed.productionPlan);
  await tx.insert(t.supplierMaterials).values(seed.supplierMaterials);
  await tx.insert(t.approvals).values(seed.approvals);
  await tx.insert(t.capacity).values(seed.capacity);
  await tx.insert(t.orders).values(seed.orders);
  const samples = seed.sampleOrders ?? [];
  if (samples.length) await tx.insert(t.orders).values(samples.map(o => ({ ...o, isSample: true })));
  await tx.insert(t.deliveries).values(seed.deliveries);
  if (seed.orderStages?.length) {
    const suppliers = new Map([...seed.orders, ...samples].map(o => [o.id, o.supplierId]));
    await tx.insert(t.orderStages).values(seed.orderStages.map(event => ({
      ...event, supplierId: suppliers.get(event.orderId)!, at: new Date(event.at),
    })));
  }
  await tx.insert(t.disputes).values(seed.disputes);
  await tx.insert(t.availabilityRequests).values(seed.availabilityRequests);
  await seedPlanHistory(tx);
}

async function seedPlanHistory(tx: Database) {
  // Forecasts in days at the time of the request, before actual arrival was known.
  // Each original order was overdue and still open on the date shown.
  const history = [
    { orderId: "po-277", supplierId: "s-demiryel", date: "2026-07-08", hours: 5, risk: 2, plan: 0.5 },
    { orderId: "po-229", supplierId: "s-sikiyiv", date: "2026-08-14", hours: 7, risk: 2, plan: 1, declined: true },
    { orderId: "po-334", supplierId: "s-yatakova", date: "2026-09-17", hours: 25, risk: 3, plan: 0.5 },
    { orderId: "po-79", supplierId: "s-eskisehir-ambalaj", date: "2026-10-11", hours: 4, risk: 2, plan: 0.2 },
    { orderId: "po-257", supplierId: "s-sikiyiv", date: "2026-11-12", hours: 22, risk: 3, plan: 1.5, partial: 12000 },
    { orderId: "po-179", supplierId: "s-demiryel", date: "2026-12-01", hours: 9, risk: 1, plan: 0.1 },
  ];
  const companyId = seed.currentCompanyId;
  const daily = seed.companies.find(c => c.id === companyId)!.downtimeCostPerDayTry;
  for (const { orderId, supplierId, date, hours, risk, plan, declined, partial } of history) {
    const { qty, materialId } = seed.orders.find(o => o.id === orderId && o.companyId === companyId)!;
    const id = "plan-" + orderId;
    const sent = new Date(date + "T09:00:00+03:00");
    const answered = new Date(sent.getTime() + hours * 3600000);
    const respondedAt = addDays(date, Math.floor((9 + hours) / 24));
    const status = declined ? "declined" : "confirmed";
    await tx.insert(t.availabilityRequests).values({
      id, companyId, supplierId, materialId, qty, neededBy: addDays(date, 3),
      createdAt: date, respondedAt, status,
      ...(!declined && { confirmedQty: partial ?? qty, confirmedDispatchDate: addDays(date, 2) }),
    });
    const estimate: PlanEstimate = { orderId, riskCostTry: risk * daily, planCostTry: plan * daily };
    // Requests store calendar dates. Keep precise times in the same audit events
    // used for live replies. Stable event IDs avoid duplicating history on reset.
    await tx.insert(t.auditLog).values([
      {
        id: id + "-sent", entity: "availability_request", entityId: id, action: "create", at: sent,
        organizationId: "demo-" + companyId, userId: "demo-user-" + companyId, detail: { estimate },
      },
      {
        id: id + "-reply", entity: "availability_request", entityId: id, action: status, at: answered,
        organizationId: "demo-" + supplierId, userId: "demo-user-" + supplierId,
      },
    ]).onConflictDoNothing({ target: t.auditLog.id });
  }
}
