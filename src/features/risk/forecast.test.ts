import { expect, it } from "vitest";
import type { Dataset } from "@/domain/types";
import { getDeliveries, getOverview, getStock, plansForRequest } from "@/server/queries";
import { buildRecommendation, recommend } from "@/server/recommend";
import seed from "../../../data/dataset.json";

const dataset = () => structuredClone(seed) as Dataset;

it("scales partial cover, sums placed quantities and uses actual receipts against the stock deadline", () => {
  const data = dataset();
  const risk = () => getOverview(data).risks.find(row => row.orderId === "po-41")!;
  const first = {
    ...data.availabilityRequests[0], id: "first", supplierId: "s-inegol-ambalaj", status: "confirmed" as const,
    orderId: "SP-1", confirmedQty: 1250, expectedArrival: "2026-12-21",
  };
  data.availabilityRequests.push(first);
  data.companies.find(c => c.id === data.currentCompanyId)!.downtimeCostPerDayTry = 240003;
  expect(risk().covered).toBeFalsy();
  expect(risk().expectedDowntimeCostTry).toBe(540007);
  expect(getOverview(data).kpis.atRiskValueTry).toBe(151403);
  const second = { ...first, id: "second", supplierId: "s-sakarya-karton", orderId: "SP-2",
    confirmedQty: 750, expectedArrival: "2026-12-23" };
  data.availabilityRequests.push(second);
  expect(risk()).toMatchObject({ covered: true, expectedArrival: "2026-12-23", expectedDowntimeCostTry: 0 });
  data.stock.push({ materialId: first.materialId, onHandQty: 1, dailyUseQty: 1, updatedAt: data.today });
  expect(risk().covered).toBeFalsy();
  expect(risk()).toMatchObject({ downtimeFrom: "2026-12-21", expectedDelayDays: 2 });
  expect(getDeliveries(data).rows.find(r => r.orderId === "po-41")?.supplyStatus).toBe("declined");
  data.deliveries.push({ orderId: second.orderId, deliveryDate: data.today });
  expect(risk()).toMatchObject({ covered: true, expectedArrival: "2026-12-21", expectedDelayDays: 0 });
  expect(getDeliveries(data).rows.find(r => r.orderId === "po-41")?.supplyStatus).toBe("covered");
});

it("only shows placed orders for the same buyer, original supplier and need", () => {
  const data = dataset();
  const need = getOverview(data).risks[0].prefill;
  const placed = {
    ...data.availabilityRequests[0], id: "first", supplierId: "s-inegol-ambalaj", status: "confirmed" as const,
    orderId: "SP-1", confirmedQty: 2000, expectedArrival: "2026-12-22",
  };
  data.availabilityRequests.push(placed);
  expect(plansForRequest(data, need)).toHaveLength(1);
  for (const change of [{ qty: 1500 }, { neededBy: "2026-12-24" }, { materialId: "m-civata" },
    { excludeSupplierId: "s-sakarya-karton" }]) {
    expect(plansForRequest(data, { ...need, ...change })).toEqual([]);
  }
  placed.companyId = "c2";
  expect(plansForRequest(data, need)).toEqual([]);
  expect(getOverview(data).risks[0].covered).toBeFalsy();
});

it("uses the same non-flat schedule for stock, risk, waiting and replacement costs", async () => {
  const data = dataset();
  const id = "m-civata";
  const original = getOverview(data).risks.find(r => r.materialId === id)!;
  const request = { ...original.prefill, includeNetwork: true };
  const before = buildRecommendation(data, request);
  for (const row of data.productionPlan) if (row.date === data.today) row.qty = 0;
  const updated = checkBaselines(data).find(r => r.materialId === id)!;
  expect(updated).toMatchObject({ source: "plan", downtimeFrom: "2026-12-22", expectedDelayDays: 1 });
  const stock = getStock(data).rows.find(r => r.materialId === id)!;
  expect(stock).toMatchObject({ coverDays: 2, stockOutDate: updated.downtimeFrom });
  const after = buildRecommendation(data, request);
  const { recommendation } = await recommend(data, { ...request, explain: false });
  expect(recommendation?.rationale).toContain("Üretim planına göre hesaplanan duruş maliyetleri tahminidir.");
  expect(recommendation?.stockSource).toBe("plan");
  expect(after.candidates.some(c => c.expectedDowntimeCostTry <
    before.candidates.find(b => b.supplierId === c.supplierId)!.expectedDowntimeCostTry)).toBe(true);
  for (const candidate of after.candidates) {
    expect(candidate.onTimeProbability).toBe(before.candidates.find(c =>
      c.supplierId === candidate.supplierId)!.onTimeProbability);
  }
});

function checkBaselines(data: Dataset) {
  const { risks } = getOverview(data);
  expect(risks.length).toBeGreaterThan(0);
  for (const risk of risks) {
    const { baseline, stockCoverDays, downtimeFrom } =
      buildRecommendation(data, { ...risk.prefill, includeNetwork: true });
    expect(risk).toMatchObject({
      stockCoverDays, downtimeFrom, expectedDelayDays: baseline!.expectedDelayDays,
      expectedDowntimeCostTry: baseline!.expectedDowntimeCostTry,
    });
  }
  return risks;
}

it("prices each open risk like the assistant and preserves the separate order-value KPI", () => {
  const data = dataset();
  const risks = checkBaselines(data);
  expect(risks.map(r => r.orderId)).toEqual(["po-41", "po-238", "po-288", "po-361", "po-259"]);
  expect(risks[0]).toMatchObject({
    supplierId: "s-marmara-koli", qty: 2000, expectedDelayDays: 6, expectedDowntimeCostTry: 1440000,
    prefill: { neededBy: "2026-12-23" },
  });
  expect(risks[1]).toMatchObject({ stockCoverDays: 1, downtimeFrom: "2026-12-21", expectedDelayDays: 2 });
  expect(getOverview(data).kpis).toMatchObject({
    onTimeRate90d: 61 / 72, openOrders: 5, lateOpenOrders: 3, atRiskValueTry: 151403,
  });
  data.capacity = [];
  checkBaselines(data);
});

it("flags a forecast after the promise, honors sufficient cover, and isolates supplier replies", () => {
  const data = dataset();
  const order = data.orders.find(o => o.id === "po-259")!;
  const risk = () => getOverview(data).risks.find(r => r.orderId === order.id);
  expect(risk()?.reason).toContain("1 gün");
  data.stock.push({ materialId: order.materialId, onHandQty: 3, dailyUseQty: 1, updatedAt: data.today });
  expect(risk()).toBeUndefined();
  const response = { ...data.availabilityRequests[0], companyId: "c2", supplierId: order.supplierId,
    materialId: order.materialId, qty: order.qty, neededBy: order.promisedDeliveryDate };
  data.availabilityRequests.push(response);
  expect(risk()).toBeUndefined();
  response.companyId = data.currentCompanyId;
  expect(risk()?.reason).toContain("reddetti");
  response.status = "confirmed";
  response.confirmedQty = 10;
  expect(risk()?.reason).toContain("onaylayamadı");
  data.deliveries.find(d => d.orderId === order.id)!.deliveryDate = data.today;
  expect(risk()).toBeUndefined();
});

it("sorts by days then promise at zero cost, including confirmed dispatch and late orders with cover", () => {
  const data = dataset();
  data.companies.find(c => c.id === data.currentCompanyId)!.downtimeCostPerDayTry = 0;
  const reply = data.availabilityRequests[0];
  Object.assign(reply, { status: "confirmed", confirmedQty: reply.qty, confirmedDispatchDate: "2026-12-23" });
  const risks = checkBaselines(data);
  expect(risks.map(r => r.expectedDelayDays)).toEqual([2, 1, 0, 0, 0]);
  expect(risks.every(r => r.expectedDowntimeCostTry === 0)).toBe(true);
  expect(risks[1].reason).toContain("kapasitesi");
  expect(risks.slice(2).map(r => r.promisedDeliveryDate)).toEqual(["2026-12-18", "2026-12-19", "2026-12-22"]);
});

it("includes stock-only materials and uses the earliest open arrival for the current buyer", () => {
  const data = dataset();
  data.stock = seed.stock.flatMap(({ companyId, ...row }) => companyId === data.currentCompanyId ? [row] : []);
  const original = data.orders.find(o => o.id === "po-41")!;
  data.orders = [{ ...original, companyId: "c2" }];
  expect(getOverview(data).risks).toEqual([]);
  expect(getStock(data).rows.map(r => r.materialId).sort()).toEqual(data.stock.map(s => s.materialId).sort());
  data.orders.push(original, { ...original, id: "other", supplierId: "s-inegol-ambalaj" });
  const row = getStock(data).rows.find(r => r.materialId === original.materialId)!;
  expect(row.nextArrival! < "2026-12-29").toBe(true);
  data.orders = [];
  data.stock = [];
  expect(getStock(data).rows).toEqual([]);
});
