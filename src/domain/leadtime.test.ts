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
  };
}

describe("estimateLeadTime", () => {
  it("uses material dispatch history and adds this buyer's transit exactly once", () => {
    const data = history([9, 1, 6, 4, 3, 20]);
    data.orders[5].materialId = "m2";
    delete data.deliveries[0].deliveryDate;
    data.deliveries.reverse();
    expect(estimateLeadTime(data)).toEqual({
      basis: "history",
      samples: 5,
      prepDaysP50: 4,
      prepDaysP80: 6,
      transitDays: 2,
      totalDaysP50: 6,
      totalDaysP80: 8,
      totalDaysSamples: [11, 3, 8, 6, 5],
    });
  });

  it("pools all materials from the supplier when material history is sparse", () => {
    const data = history([0, 4, 8, 1, 2, 10]);
    data.orders[3].materialId = "m2";
    data.orders[4].materialId = "m3";
    data.orders[5].supplierId = "s2";
    expect(estimateLeadTime(data)).toMatchObject({
      basis: "history",
      samples: 5,
      prepDaysP50: 2,
      prepDaysP80: 4,
      totalDaysSamples: [2, 6, 10, 3, 4],
    });
  });

  it("uses stated working days when fewer than five supplier dispatches qualify", () => {
    const data = history([1, 2, 3, 4, 5, 6]);
    data.orders[3].materialId = "m2";
    delete data.deliveries[4].dispatchDate;
    data.orders[5].supplierId = "s2";
    data.deliveries.push({ orderId: "unknown", dispatchDate: "2026-12-01" });
    expect(estimateLeadTime(data)).toEqual({
      basis: "stated",
      samples: 4,
      prepDaysP50: 5,
      prepDaysP80: 7,
      transitDays: 2,
      totalDaysP50: 7,
      totalDaysP80: 9,
      totalDaysSamples: [],
    });
  });

  it("reports zero samples for a supplier without orders", () => {
    expect(estimateLeadTime(history([]))).toMatchObject({
      basis: "stated",
      samples: 0,
      totalDaysSamples: [],
    });
  });
});
