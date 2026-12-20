import { expect, it } from "vitest";
import seed from "../../../data/dataset.json";
import { getOverview } from "../queries";
import { scopeFor, setupTestDatabase } from "../test-db";
import { loadDataset } from "./dataset";

setupTestDatabase();

it("loads only the signed-in demo buyer's stock, requests and disputes", async () => {
  for (const { id } of seed.companies) {
    const data = await loadDataset(scopeFor(id));
    const orderIds = new Set(seed.orders.filter(o => o.companyId === id).map(o => o.id));
    const stock = seed.stock.filter(row => row.companyId === id)
      .map(({ materialId, onHandQty, dailyUseQty, updatedAt }) => ({ materialId, onHandQty, dailyUseQty, updatedAt }));
    expect(data.stock, id).toEqual(stock);
    expect(data.availabilityRequests, id).toEqual(seed.availabilityRequests.filter(r => r.companyId === id));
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
