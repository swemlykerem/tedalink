import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import seed from "../../../data/dataset.json";
import { getOverview } from "../queries";
import { scopeFor, setupTestDatabase } from "../test-db";
import { database } from "./client";
import { loadDataset } from "./dataset";
import { organization, user } from "./schema";
import { demos, seedDemo } from "./seed";

setupTestDatabase();

it("refreshes both demo names on reseed and preserves the rest of the user", async () => {
  const db = await database();
  const demo = demos.find(d => d.id === seed.currentCompanyId)!;
  const { label, userId, organizationId } = demo;
  const readUser = () => db.select().from(user).where(eq(user.id, userId));
  try {
    demo.label = "Eski Örnek Tekstil";
    await db.transaction(tx => seedDemo(tx));
  } finally {
    demo.label = label;
  }
  const [before] = await readUser();
  expect(before.name).toBe("Eski Örnek Tekstil");

  await db.transaction(tx => seedDemo(tx));
  const [org] = await db.select().from(organization).where(eq(organization.id, organizationId));
  expect(org.name).toBe(label);
  expect(await readUser()).toEqual([{ ...before, name: label }]);
});

it("preserves supplier roles and portal membership in the buyer snapshot", async () => {
  const { suppliers } = await loadDataset(scopeFor("c1"));
  expect(suppliers).toHaveLength(seed.suppliers.length);
  for (const { id, companyType, portalStatus } of seed.suppliers) {
    expect(suppliers.find(s => s.id === id)).toMatchObject({ companyType, portalStatus });
  }
});

it("loads only the signed-in demo buyer's stock, requests and disputes", async () => {
  for (const { id } of seed.companies) {
    const data = await loadDataset(scopeFor(id));
    const orderIds = new Set(seed.orders.filter(o => o.companyId === id).map(o => o.id));
    const stock = seed.stock.filter(row => row.companyId === id)
      .map(({ materialId, onHandQty, dailyUseQty, updatedAt }) => ({ materialId, onHandQty, dailyUseQty, updatedAt }));
    expect(data.stock, id).toEqual(stock);
    const original = seed.availabilityRequests.filter(r => r.companyId === id);
    expect(data.availabilityRequests.slice(0, original.length), id).toEqual(original);
    const history = data.availabilityRequests.slice(original.length);
    expect(history.map(r => r.id), id).toEqual(id === seed.currentCompanyId
      ? ["plan-po-277", "plan-po-229", "plan-po-334", "plan-po-79", "plan-po-257", "plan-po-179"] : []);
    for (const request of history) {
      const order = data.orders.find(o => o.id === request.id.slice("plan-".length))!;
      const delivery = data.deliveries.find(d => d.orderId === order.id)!;
      expect(order.companyId).toBe(id);
      expect(order.promisedDeliveryDate < request.createdAt && request.createdAt < delivery.deliveryDate!).toBe(true);
      expect(request).toMatchObject({ companyId: id, materialId: order.materialId, qty: order.qty });
      expect(request.supplierId).not.toBe(order.supplierId);
      expect(data.supplierMaterials).toContainEqual(expect.objectContaining({
        supplierId: request.supplierId, materialId: order.materialId,
      }));
    }
    expect(data.disputes, id).toEqual(seed.disputes.filter(d => orderIds.has(d.orderId)));
  }
});

it("preserves the five risk centre orders and their cost for Nilüfer", async () => {
  const { risks, kpis } = getOverview(await loadDataset(scopeFor("c1")));
  expect(risks).toHaveLength(5);
  expect(risks.reduce((total, row) => total + row.expectedDowntimeCostTry, 0)).toBe(1920000);
  expect(risks[0]).toMatchObject({ supplierId: "s-marmara-koli", expectedDowntimeCostTry: 1440000 });
  expect(risks[1]).toMatchObject({
    supplierId: "s-yivkent", materialId: "m-civata", expectedDowntimeCostTry: 480000, downtimeFrom: "2026-12-21",
  });
  expect(kpis).toMatchObject({ openOrders: 5, lateOpenOrders: 3, atRiskValueTry: 151403 });
  expect(Math.round(kpis.onTimeRate90d! * 100)).toBe(85);
});
