import { and, eq, inArray, sql } from "drizzle-orm";
import { daysBetween } from "@/domain/dates";
import type { ImportRow, MaterialChoice } from "@/lib/import-types";
import { database, type Database } from "@/server/db/client";
import type { Scope } from "@/server/db/dataset";
import * as t from "@/server/db/schema";
import { audit } from "@/server/store";
import { planImport } from "./plan";
import { province } from "./provinces";
import { ImportError } from "./validation";

type Plan = Awaited<ReturnType<typeof planImport>>;

export async function previewImport(scope: Scope, rows: ImportRow[]) {
  const db = await database();
  return db.transaction(async tx => (await planImport(tx, scope, rows, [])).preview,
    { accessMode: "read only", isolationLevel: "repeatable read" });
}

// Stay below the PostgreSQL parameter limit for a full 20,000-row file.
function* batches<T>(rows: T[]) {
  for (let i = 0; i < rows.length; i += 500) yield rows.slice(i, i + 500);
}

async function writePairs(tx: Database, companyId: string, plan: Plan) {
  const pairKey = (o: { supplierId: string; materialId: string }) => JSON.stringify([o.supplierId, o.materialId]);
  const pairs = new Map(plan.orders.map(o => [pairKey(o), {
    supplierId: o.supplierId, materialId: o.materialId, prep: [] as number[], minOrderQty: Infinity,
  }]));
  // Recompute over the buyer's persisted history so incremental files and
  // corrected orders have the same result as a single complete import.
  const history = await tx.select({
    supplierId: t.orders.supplierId, materialId: t.orders.materialId, qty: t.orders.qty,
    orderDate: t.orders.orderDate, promisedDispatchDate: t.orders.promisedDispatchDate,
  }).from(t.orders).where(and(eq(t.orders.companyId, companyId),
    inArray(t.orders.materialId, [...new Set(plan.orders.map(o => o.materialId))])));
  for (const order of history) {
    const pair = pairs.get(pairKey(order));
    if (!pair) continue;
    pair.prep.push(daysBetween(order.orderDate, order.promisedDispatchDate));
    pair.minOrderQty = Math.min(pair.minOrderQty, order.qty);
  }
  const offerings = Array.from(pairs.values(), ({ prep, ...pair }) => {
    prep.sort((a, b) => a - b);
    const mid = Math.floor(prep.length / 2);
    const median = prep.length % 2 ? prep[mid] : (prep[mid - 1] + prep[mid]) / 2;
    return { ...pair, statedPrepDays: Math.max(1, Math.round(median)) };
  });
  for (const batch of batches(offerings)) {
    await tx.insert(t.supplierMaterials).values(batch).onConflictDoUpdate({
      target: [t.supplierMaterials.supplierId, t.supplierMaterials.materialId],
      set: { statedPrepDays: sql.raw("excluded.stated_prep_days"), minOrderQty: sql.raw("excluded.min_order_qty") },
    });
    await tx.insert(t.approvals).values(batch.map(({ supplierId, materialId }) => ({
      companyId, supplierId, materialId, status: "approved" as const,
    }))).onConflictDoUpdate({
      target: [t.approvals.companyId, t.approvals.supplierId, t.approvals.materialId], set: { status: "approved" },
    });
  }
}

async function writeOrders(tx: Database, plan: Plan) {
  for (const batch of batches(plan.orders)) {
    await tx.insert(t.orders).values(batch).onConflictDoUpdate({
      target: [t.orders.companyId, t.orders.externalRef],
      set: {
        supplierId: sql.raw("excluded.supplier_id"), materialId: sql.raw("excluded.material_id"),
        qty: sql.raw("excluded.qty"), unitPriceTry: sql.raw("excluded.unit_price_try"),
        orderDate: sql.raw("excluded.order_date"), promisedDispatchDate: sql.raw("excluded.promised_dispatch_date"),
        promisedDeliveryDate: sql.raw("excluded.promised_delivery_date"),
      },
    });
  }
  for (const batch of batches(plan.deliveries)) {
    await tx.insert(t.deliveries).values(batch).onConflictDoUpdate({
      target: t.deliveries.orderId,
      set: {
        dispatchDate: sql.raw("excluded.dispatch_date"), deliveryDate: sql.raw("excluded.delivery_date"),
        waybillQty: sql.raw("excluded.waybill_qty"), acceptedQty: sql.raw("excluded.accepted_qty"),
        rejectedQty: sql.raw("excluded.rejected_qty"), invoicedQty: sql.raw("excluded.invoiced_qty"),
      },
    });
  }
}

export async function importHistory(scope: Scope, rows: ImportRow[], choices: MaterialChoice[]) {
  const companyId = scope.companyId;
  if (!companyId || scope.isDemo) throw new ImportError("Veri yüklemek için kendi şirketinle giriş yap.");
  const db = await database();
  return db.transaction(async tx => {
    // Serialize imports for the same company, including name-only matching.
    const [company] = await tx.select({ location: t.companies.location, city: t.organization.city })
      .from(t.companies).innerJoin(t.organization, eq(t.organization.id, t.companies.organizationId))
      .where(and(eq(t.companies.id, companyId), eq(t.organization.id, scope.organizationId))).for("update");
    if (!company) throw new ImportError("Şirket bilgilerini kontrol et.");
    const plan = await planImport(tx, scope, rows, choices);
    const location = company.location.lat === 0 && company.location.lon === 0
      ? province(company.city) ?? company.location : company.location;
    if (location !== company.location) {
      await tx.update(t.companies).set({ location }).where(eq(t.companies.id, companyId));
    }
    const suppliers: (typeof t.suppliers.$inferInsert)[] = [];
    for (const [id, { row, categories }] of plan.suppliers) {
      const current = plan.existingSuppliers.get(id);
      if (current?.organizationId) continue; // Never edit a registered supplier's profile.
      suppliers.push({
        id, name: current?.name ?? row.supplier, organizationId: null, categories: [...categories],
        location: province(row.city) ?? current?.location ?? location,
        isSoleProprietorship: current?.isSoleProprietorship || row.taxNumber?.length === 11,
      });
    }
    for (const batch of batches(suppliers)) {
      await tx.insert(t.suppliers).values(batch).onConflictDoUpdate({
        target: t.suppliers.id, set: {
          categories: sql.raw("excluded.categories"), location: sql.raw("excluded.location"),
          isSoleProprietorship: sql.raw("excluded.is_sole_proprietorship"),
        },
      });
    }
    for (const batch of batches([...plan.materials.values()])) await tx.insert(t.materials).values(batch);
    await writeOrders(tx, plan);
    await writePairs(tx, companyId, plan);
    await audit(tx, scope, "import", "orders", companyId, { ...plan.preview.counts });
    return plan.preview.counts;
  });
}
