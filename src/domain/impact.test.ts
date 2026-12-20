import { expect, it } from "vitest";
import { calculateImpact, type ImpactPlan } from "./impact";

const today = "2027-01-15";
const plan: ImpactPlan = {
  orderId: "o", riskCostTry: 600, planCostTry: 200, supplierName: "Kıyı",
  materialName: "Vida", unit: "adet", replyHours: 4,
  request: {
    id: "a", companyId: "c", supplierId: "s", materialId: "m", qty: 10, neededBy: today,
    status: "confirmed", confirmedQty: 10, createdAt: "2027-01-01", respondedAt: today,
  },
};
const request = plan.request;

it("credits each confirmation once, including partial replies, and floors each difference separately", () => {
  const result = calculateImpact(today, [
    plan,
    { ...plan, planCostTry: 900, replyHours: 10, request: { ...request, id: "b", confirmedQty: 3 } },
    { ...plan, replyHours: 8, request: { ...request, id: "c", status: "declined" } },
    { ...plan, request: { ...request, id: "d", status: "pending" } },
    { ...plan, request: { ...request, id: "e", respondedAt: "2027-01-16" } },
  ], []);
  expect(result).toMatchObject({ sent: 5, confirmed: 2, avoidedTry: 400, medianReplyHours: 8 });
  expect(result.recent[1]).toMatchObject({ confirmedQty: 3, partial: true, avoidedTry: 0 });
  expect(result.monthly.at(-1)?.avoidedTry).toBe(400);
});

it("uses calendar quarters, six months including empty months and the actual reply date", () => {
  const result = calculateImpact(today, [
    plan,
    { ...plan, replyHours: 9, request: { ...request, id: "b", createdAt: "2026-12-31", respondedAt: "2027-01-01" } },
    { ...plan, request: { ...request, id: "c", createdAt: "2026-08-01", respondedAt: "2026-08-02" } },
  ], [
    { deliveryDate: "2026-09-30", promisedDeliveryDate: today, corrected: true },
    { deliveryDate: "2026-10-01", promisedDeliveryDate: "2026-09-30", corrected: true },
    { deliveryDate: "2027-01-01", promisedDeliveryDate: "2027-01-01", corrected: true },
    { deliveryDate: today, promisedDeliveryDate: "2027-01-12", corrected: false },
    { deliveryDate: "2027-01-16", promisedDeliveryDate: today, corrected: true },
  ]);
  expect(result).toMatchObject({
    start: "2027-01-01", sent: 1, confirmed: 1, avoidedTry: 800, medianReplyHours: 6.5,
    corrected: 1, onTimeRate: 0.5, previousOnTimeRate: 0,
  });
  expect(result.monthly.map(row => row.avoidedTry)).toEqual([400, 0, 0, 0, 0, 800]);
  expect(result.monthly[0].month).toBe("2026-08");
  expect(result.recent.map(row => row.id)).toEqual(["a", "b", "c"]);
});

it("keeps unknown durations and rates distinct from zero", () => {
  expect(calculateImpact(today, [{ ...plan, replyHours: null }], [])).toMatchObject({
    medianReplyHours: null, onTimeRate: null, previousOnTimeRate: null,
  });
  expect(calculateImpact(today, [], [])).toMatchObject({ avoidedTry: 0, recent: [], sent: 0, confirmed: 0 });
});
