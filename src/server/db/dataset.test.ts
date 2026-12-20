import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { setStock } from "../store";
import { setupTestDatabase } from "../test-db";
import { database } from "./client";
import { loadDataset, type Scope } from "./dataset";
import * as t from "./schema";

const today = "2026-12-20";
const location = { city: "Bursa", lat: 40, lon: 29 };
const supplierId = "factory-supplier";
const buyerIds = ["factory-a", "factory-b"];
function scope(id: string): Scope {
  return {
    organizationId: id, userId: id, today, isDemo: false,
    supplierId: id === supplierId ? id : null, companyId: id === supplierId ? null : id,
  };
}

const order = {
  supplierId, qty: 100, unitPriceTry: 57, orderDate: today,
  promisedDispatchDate: today, promisedDeliveryDate: today,
};
const material = {
  name: "Kutu", category: "packaging", unit: "adet", unitVolumeDm3: 1, unitWeightKg: 1, requiresApproval: false,
} as const;

setupTestDatabase();
beforeAll(async () => {
  const db = await database();
  await db.insert(t.organization).values([...buyerIds, supplierId].map(id => ({
    id, slug: id, name: id, city: location.city, kind: id === supplierId ? "supplier" as const : "buyer" as const,
  })));
  await db.insert(t.suppliers).values({
    id: supplierId, organizationId: supplierId, name: "Örnek Kutu", location,
    categories: ["packaging"], isSoleProprietorship: false,
  });
  await db.insert(t.materials).values({ ...material, id: "shared" });
  for (const [index, id] of buyerIds.entries()) {
    await db.insert(t.user).values({ id, name: id, email: id + "@factory.example" });
    await db.insert(t.member).values({ id, organizationId: id, userId: id, role: "member" });
    await db.insert(t.companies).values({
      id, organizationId: id, location, name: id, sector: "Ambalaj", downtimeCostPerDayTry: 1000,
    });
    const materialId = id + "-part";
    await db.insert(t.materials).values({ ...material, id: materialId, companyId: id, name: materialId });
    await db.insert(t.supplierMaterials).values({ supplierId, materialId, minOrderQty: 1, statedPrepDays: 2 });
    await db.insert(t.capacity).values({
      supplierId, materialId, weekStart: "2026-12-21", availableQty: 20, source: "supplier-declared", updatedAt: today,
    });
    await db.insert(t.orders).values({
      ...order, id: id + "-order", companyId: id, materialId, externalRef: "ERP-1",
    });
    await db.insert(t.deliveries).values({ orderId: id + "-order", deliveryDate: today });
    await setStock(scope(id), [
      { materialId, onHandQty: index + 1, dailyUseQty: 0 },
      { materialId: "shared", onHandQty: 10 + index, dailyUseQty: 2 },
    ]);
  }
  await db.insert(t.materials).values({ ...material, id: "unlisted", companyId: "factory-a" });
});

describe("private catalogue and stock", () => {
  it("separates buyers using the same supplier, including related records and shared material stock", async () => {
    for (const [index, id] of buyerIds.entries()) {
      const data = await loadDataset(scope(id));
      const materialId = id + "-part";
      expect(data.materials.map(m => m.id)).toEqual(
        id === "factory-a" ? [materialId, "shared", "unlisted"] : [materialId, "shared"],
      );
      expect(data.stock).toEqual([
        { materialId, onHandQty: index + 1, dailyUseQty: 0, updatedAt: today },
        { materialId: "shared", onHandQty: 10 + index, dailyUseQty: 2, updatedAt: today },
      ]);
      expect(data.orders).toEqual([{ ...order, companyId: id, id: id + "-order", materialId, externalRef: "ERP-1" }]);
      expect(data.deliveries).toEqual([{ orderId: id + "-order", deliveryDate: today }]);
      expect(data.capacity.map(c => c.materialId)).toEqual([materialId]);
      expect(data.supplierMaterials.map(m => m.materialId)).toEqual([materialId]);
    }
  });

  it("shows a supplier only shared and ordered materials, without buyer stock, ERP numbers or prices", async () => {
    const data = await loadDataset(scope(supplierId));
    expect(data.materials.map(m => m.id)).toEqual(["factory-a-part", "factory-b-part", "shared"]);
    expect(data.stock).toEqual([]);
    expect(data.orders).toHaveLength(2);
    for (const row of data.orders) {
      expect(row).not.toHaveProperty("externalRef");
      expect(row.unitPriceTry).toBe(0);
    }
  });

  it("rejects another buyer's material without applying any other stock changes", async () => {
    const buyer = scope("factory-b");
    const before = await loadDataset(buyer);
    await expect(setStock(buyer, [
      { materialId: "shared", onHandQty: 999, dailyUseQty: 1 },
      { materialId: "factory-a-part", onHandQty: 10, dailyUseQty: 0 },
    ])).rejects.toThrow("Malzeme bulunamadı.");
    expect((await loadDataset(buyer)).stock).toEqual(before.stock);
  });

  it("allows ERP-1 for both companies but rejects a duplicate within one company", async () => {
    const db = await database();
    await expect(db.insert(t.orders).values({
      ...order, id: "duplicate", companyId: "factory-a", materialId: "shared", externalRef: "ERP-1",
    })).rejects.toMatchObject({ cause: { code: "23505" } });
  });

  it("keeps imported orders on shared materials out of other buyers' history", async ({ onTestFinished }) => {
    const db = await database();
    const imported = { ...order, id: "imported", companyId: "factory-a", materialId: "shared", externalRef: "ERP-2" };
    await db.insert(t.orders).values(imported);
    onTestFinished(async () => { await db.delete(t.orders).where(eq(t.orders.id, imported.id)); });
    await db.insert(t.deliveries).values({ orderId: imported.id, deliveryDate: today });
    expect((await loadDataset(scope("factory-a"))).orders).toContainEqual(imported);
    const other = await loadDataset(scope("factory-b"));
    expect(other.orders.map(o => o.id)).not.toContain(imported.id);
    expect(other.deliveries.map(d => d.orderId)).not.toContain(imported.id);
  });
});
