import { hashPassword } from "better-auth/crypto";
import { inArray } from "drizzle-orm";
import raw from "../../../data/dataset.json";
import credentials from "../../../data/demo-accounts.json";
import type { Dataset } from "@/domain/types";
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

export const publicDemos = demos.filter(d => d.account === "buyer" || d.kind === "supplier")
  .sort((a, b) => a.kind === b.kind ? a.label.localeCompare(b.label, "tr-TR") : a.kind === "buyer" ? -1 : 1);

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
      .onConflictDoNothing({ target: t.user.id });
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
  await tx.insert(t.suppliers).values(seed.suppliers.map(s => ({ ...s, organizationId: "demo-" + s.id })));
  await tx.insert(t.materials).values(seed.materials.map(m => ({ ...m, isDemo: true })));
  await tx.insert(t.materialStock).values(raw.stock);
  await tx.insert(t.products).values(seed.products);
  await tx.insert(t.productMaterials).values(seed.productMaterials);
  await tx.insert(t.productionPlan).values(seed.productionPlan);
  await tx.insert(t.supplierMaterials).values(seed.supplierMaterials);
  await tx.insert(t.approvals).values(seed.approvals);
  await tx.insert(t.capacity).values(seed.capacity);
  await tx.insert(t.orders).values(seed.orders);
  await tx.insert(t.deliveries).values(seed.deliveries);
  await tx.insert(t.disputes).values(seed.disputes);
  await tx.insert(t.availabilityRequests).values(seed.availabilityRequests);
}
