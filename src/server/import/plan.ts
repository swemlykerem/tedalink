import { createHash, randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { MaterialCategory } from "@/domain/types";
import { normalize, type ImportRow, type MaterialChoice, type Preview } from "@/lib/import-types";
import type { Database } from "@/server/db/client";
import { visibleSuppliers, type Scope } from "@/server/db/dataset";
import * as t from "@/server/db/schema";
import { province } from "./provinces";
import { ImportError } from "./validation";

// Private records have no ERP identifier column. Derive opaque, tenant-specific
// IDs for coded records and only look them up in the caller's visible set.
function indexEntities<T extends { id: string; name: string }>(
  companyId: string, kind: "supplier" | "material", existing: T[], identifier: (entity: T) => string | null,
) {
  const prefix = "erp-" + kind + "-";
  const keyFor = (value: string) => prefix + createHash("sha256")
    .update(JSON.stringify([companyId, normalize(value)])).digest("hex");
  const keyed = new Map<string, string>();
  const names = new Map<string, string | null>();
  const identified = new Set<string>();
  function remember(name: string, id: string) {
    const key = normalize(name);
    names.set(key, names.has(key) && names.get(key) !== id ? null : id);
  }
  for (const item of existing) {
    const value = identifier(item);
    if (value || item.id.startsWith(prefix)) {
      keyed.set(value ? keyFor(value) : item.id, item.id);
      identified.add(item.id);
    }
    remember(item.name, item.id);
  }
  return (name: string, value?: string) => {
    const key = value && keyFor(value);
    const byName = names.get(normalize(name));
    if (!key && byName === null) throw new ImportError("Aynı adla birden çok kayıt var. Vergi no veya malzeme kodu ekle.");
    const fallback = byName && (!key || !identified.has(byName)) ? byName : undefined;
    const id = (key && keyed.get(key)) || fallback || key || randomUUID();
    if (key) {
      keyed.set(key, id);
      identified.add(id);
    }
    remember(name, id);
    return id;
  };
}

export async function planImport(tx: Database, scope: Scope, rows: ImportRow[], choices: MaterialChoice[]) {
  const companyId = scope.companyId!;
  const visible = await tx.select({
    id: t.suppliers.id, name: t.suppliers.name, location: t.suppliers.location,
    categories: t.suppliers.categories, organizationId: t.suppliers.organizationId,
    isSoleProprietorship: t.suppliers.isSoleProprietorship, taxNumber: t.organization.taxNumber,
  }).from(t.suppliers).leftJoin(t.organization, eq(t.organization.id, t.suppliers.organizationId))
    .where(visibleSuppliers(tx, scope));
  const owned = await tx.select().from(t.materials).where(eq(t.materials.companyId, companyId));
  const knownOrders = await tx.select({ id: t.orders.id, ref: t.orders.externalRef }).from(t.orders)
    .where(and(eq(t.orders.companyId, companyId), inArray(t.orders.externalRef, rows.map(row => row.externalRef))));
  const byRef = new Map(knownOrders.map(o => [o.ref, o.id]));
  const existingSuppliers = new Map(visible.map(s => [s.id, s]));
  const existingMaterials = new Map(owned.map(m => [m.id, m]));
  const supplierIdFor = indexEntities(companyId, "supplier", visible, s => s.taxNumber);
  const materialIdFor = indexEntities(companyId, "material", owned, () => null);
  const selected = new Map(choices.map(c => [c.key, c]));
  const suppliers = new Map<string, { row: ImportRow; categories: Set<MaterialCategory> }>();
  const materials = new Map<string, typeof t.materials.$inferInsert>();
  const orders: (typeof t.orders.$inferInsert)[] = [];
  const deliveries: (typeof t.deliveries.$inferInsert)[] = [];
  const warnings: Preview["warnings"] = { missingCity: [], missingWeight: [] };
  const newMaterials: Preview["materials"] = [];
  const usedMaterials = new Set<string>();
  const unweighted = new Set<string>();

  // An ERP may print the code only on some lines. Index coded rows first
  // so a blank cell earlier in the file cannot discard the stable key.
  for (const row of rows) {
    if (row.taxNumber) supplierIdFor(row.supplier, row.taxNumber);
    if (row.code) materialIdFor(row.material, row.code);
  }

  for (const [index, row] of rows.entries()) {
    const supplierId = supplierIdFor(row.supplier, row.taxNumber);
    const materialId = materialIdFor(row.material, row.code);
    const existing = existingMaterials.get(materialId);
    let material = existing ?? materials.get(materialId);
    if (!material) {
      const key = String(index);
      const choice = selected.get(key);
      newMaterials.push({ key, name: row.material, code: row.code });
      material = {
        id: materialId, companyId, name: row.material, unit: row.unit,
        requiresApproval: choice?.requiresApproval ?? false, category: choice?.category ?? "consumables",
        unitWeightKg: row.unitWeightKg ?? 1, unitVolumeDm3: row.unitVolumeDm3 ?? 1,
      };
      materials.set(materialId, material);
      unweighted.add(materialId);
    }
    if (!existing) {
      if (row.unitWeightKg !== undefined) {
        material.unitWeightKg = row.unitWeightKg;
        unweighted.delete(materialId);
      }
      if (row.unitVolumeDm3 !== undefined) material.unitVolumeDm3 = row.unitVolumeDm3;
    }
    if (material.unit !== row.unit) throw new ImportError("Aynı malzeme için farklı birimler var. Birimleri kontrol et.");
    usedMaterials.add(materialId);
    const supplier = suppliers.get(supplierId) ?? {
      row, categories: new Set(existingSuppliers.get(supplierId)?.categories),
    };
    if (!province(supplier.row.city) && province(row.city)) supplier.row = { ...supplier.row, city: row.city };
    if (!supplier.row.taxNumber && row.taxNumber) supplier.row = { ...supplier.row, taxNumber: row.taxNumber };
    supplier.categories.add(material.category);
    suppliers.set(supplierId, supplier);

    const id = byRef.get(row.externalRef) ?? randomUUID();
    const { externalRef, qty, unitPriceTry, orderDate, promisedDeliveryDate, promisedDispatchDate,
      dispatchDate, deliveryDate, waybillQty, acceptedQty, rejectedQty, invoicedQty } = row;
    orders.push({ id, companyId, supplierId, materialId, externalRef, qty, unitPriceTry, orderDate,
      promisedDeliveryDate, promisedDispatchDate });
    const delivery = { dispatchDate, deliveryDate, waybillQty, acceptedQty, rejectedQty, invoicedQty };
    if (Object.values(delivery).some(value => value !== undefined)) deliveries.push({ orderId: id, ...delivery });
  }

  let newSuppliers = 0;
  for (const [id, { row }] of suppliers) {
    if (!existingSuppliers.has(id)) newSuppliers++;
    if (!province(row.city)) warnings.missingCity.push(row.supplier);
  }
  for (const id of unweighted) warnings.missingWeight.push(materials.get(id)!.name);
  const preview: Preview = {
    materials: newMaterials, warnings,
    counts: {
      newSuppliers, existingSuppliers: suppliers.size - newSuppliers,
      newMaterials: materials.size, existingMaterials: usedMaterials.size - materials.size,
      newOrders: orders.length - byRef.size, updatedOrders: byRef.size, deliveries: deliveries.length,
    },
  };
  return { preview, suppliers, existingSuppliers, materials, orders, deliveries };
}
