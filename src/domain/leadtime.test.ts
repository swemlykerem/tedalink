import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { estimateLeadTime } from "./leadtime";
import type { Delivery, PurchaseOrder } from "./types";

function history(prepDays: number[]) {
  const orders: PurchaseOrder[] = prepDays.map((_, i) => ({
    id: `o${i}`,
    companyId: "c1",
    supplierId: "s1",
    materialId: "m1",
    qty: 10,
    unitPriceTry: 20,
    orderDate: "2026-11-30",
    promisedDispatchDate: "2026-12-05",
    promisedDeliveryDate: "2026-12-07",
  }));
  const deliveries: Delivery[] = orders.map((order, i) => ({
    orderId: order.id,
    dispatchDate: addDays(order.orderDate, prepDays[i]),
    deliveryDate: addDays(order.orderDate, prepDays[i] + 5),
  }));
  return {
    supplierId: "s1",
    materialId: "m1",
    orders,
    deliveries,
    statedPrepDays: 3,
    transitDays: 2,
    today: "2026-12-31",
    buyerId: "c1",
  };
}

describe("estimateLeadTime", () => {
  it("counts Saturday but skips Sunday and New Year in history and in the projection", () => {
    const data = history([1, 1, 1, 1, 1]);
    for (const order of data.orders) order.orderDate = "2025-12-31";
    for (const delivery of data.deliveries) {
      delivery.dispatchDate = "2026-01-05"; // Fri, Sat, Mon
      delete delivery.deliveryDate;
    }
    expect(estimateLeadTime(data)).toMatchObject({
      basis: "history", prepDaysP50: 3, prepDaysP80: 3, transitDays: 2, transitSamples: 0,
      totalDaysP50: 7, totalDaysP80: 7, // Sat 2, Mon 4, Tue 5 + 2 days
    });
  });

  it("moves a same-day pickup to the next open day unless dispatch was confirmed", () => {
    const data = { ...history([0, 0, 0, 0, 0]), today: "2026-12-20" };
    expect(estimateLeadTime(data)).toMatchObject({ prepDaysP50: 0, transitDays: 5, totalDaysP50: 6 });
    expect(estimateLeadTime({ ...data, confirmedDispatchDate: data.today }).totalDaysP50).toBe(5);
  });

  it("gives a dispatch 90 days earlier half the weight, using the same arrival distribution", () => {
    const data = history([1, 1, 1, 1, 1]);
    data.today = "2026-12-02";
    for (let i = 0; i < 3; i++) {
      data.orders[i].orderDate = "2026-08-31";
      data.deliveries[i].dispatchDate = "2026-09-02";
    }
    const result = estimateLeadTime(data);
    expect(result).toMatchObject({
      samples: 5, basis: "history", prepDaysP50: 1, prepDaysP80: 2,
      totalDaysP50: 3, totalDaysP80: 4, totalDaysSamples: [4, 3],
    });
    const [old, recent] = result.sampleWeights!;
    expect(old / recent).toBeCloseTo(3 * 0.5 / 2);
  });

  it("uses three completed receipts on the buyer route and excludes future and other buyers' events", () => {
    const data = history([1, 1, 1, 1, 1, 1, 1]);
    data.orders[3].companyId = "other";
    data.orders[4].supplierId = "other";
    data.deliveries[5].deliveryDate = "2027-01-01";
    data.deliveries[6].dispatchDate = "2027-01-01";
    data.deliveries[0].deliveryDate = "2026-12-02";
    data.deliveries[1].deliveryDate = "2026-12-02";
    expect(estimateLeadTime(data)).toMatchObject({
      samples: 5, transitDays: 1, transitSamples: 3, totalDaysP50: 3, totalDaysP80: 7,
      totalDaysSamples: [3, 7],
    });
    delete data.deliveries[2].deliveryDate;
    expect(estimateLeadTime(data)).toMatchObject({ transitDays: 2, transitSamples: 0, totalDaysP80: 4 });
  });

  it("prefers material history and pools only this supplier when needed", () => {
    const data = history([1, 1, 1, 1, 1, 3]);
    data.orders[5].materialId = "m2";
    expect(estimateLeadTime(data).samples).toBe(5);
    data.orders[4].materialId = "m3";
    expect(estimateLeadTime(data).samples).toBe(6);
    data.orders[5].supplierId = "s2";
    expect(estimateLeadTime(data).samples).toBe(5);
  });

  it("keeps sparse stated preparation separate from route history", () => {
    expect(estimateLeadTime(history([1, 1, 1]))).toMatchObject({
      basis: "stated", samples: 3, prepDaysP50: 3, prepDaysP80: 4, transitDays: 5, transitSamples: 3,
      totalDaysP50: 10, totalDaysP80: 11,
      totalDaysSamples: [9, 10, 11, 12], sampleWeights: [3, 12, 12, 3],
    });
    expect(estimateLeadTime(history([]))).toMatchObject({
      basis: "stated", samples: 0, totalDaysP50: 7, totalDaysSamples: [], transitSamples: 0,
    });
  });

  it("adds only working-day overruns to an explicitly confirmed date", () => {
    const data = history([8, 8, 8, 8, 8]);
    const result = estimateLeadTime({ ...data, confirmedDispatchDate: "2027-01-02" });
    expect(result).toMatchObject({ prepDaysP50: 3, totalDaysP50: 10, transitDays: 5 });
  });
});
