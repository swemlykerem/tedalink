import { describe, expect, it } from "vitest";
import { computeScores, computeSupplierScore } from "./scoring";
import type { Delivery, PurchaseOrder } from "./types";

function history(count: number) {
  const orders: PurchaseOrder[] = Array.from({ length: count }, (_, i) => ({
    id: `o${i}`,
    supplierId: "s1",
    companyId: "c1",
    materialId: "m1",
    qty: 100,
    unitPriceTry: 5,
    orderDate: "2026-12-01",
    promisedDispatchDate: "2026-12-05",
    promisedDeliveryDate: "2026-12-10",
  }));
  const deliveries: Delivery[] = orders.map((order) => ({
    orderId: order.id,
    deliveryDate: order.promisedDeliveryDate,
  }));
  return { orders, deliveries };
}

const company = { scope: "company", supplierId: "s1", companyId: "c1" } as const;
const network = { scope: "network", supplierId: "s1" } as const;

describe("computeSupplierScore", () => {
  it("counts early deliveries as zero late days and weights quality by accepted units", () => {
    const data = history(2);
    data.deliveries[0].deliveryDate = "2026-12-06";
    data.orders[1].qty = 300;
    data.deliveries[1] = {
      orderId: "o1",
      deliveryDate: "2026-12-16",
      waybillQty: 290,
      acceptedQty: 300,
      rejectedQty: 40,
    };
    const result = computeSupplierScore({ ...company, ...data });
    expect(result.breakdown?.avgLateDays).toBe(3);
    expect(result.breakdown?.onTimeRate).toBeCloseTo(5 / 7);
    expect(result.breakdown?.quantityAccuracy).toBeCloseTo(5.5 / 7);
    expect(result.breakdown?.qualityAcceptRate).toBeCloseTo(6.7 / 7);
    expect(result.score).toBe(71);
  });

  it("gives 48 of 50 on-time deliveries a higher score than one on-time delivery", () => {
    const data = history(50);
    data.deliveries[0].deliveryDate = "2026-12-11";
    data.deliveries[1].deliveryDate = "2026-12-11";
    const single = computeSupplierScore({ ...company, ...history(1) });
    const established = computeSupplierScore({ ...company, ...data });
    expect(established.score).toBeGreaterThan(single.score!);
  });

  it("requires three distinct buyers with completed deliveries for a network score", () => {
    const data = history(4);
    data.orders[2].companyId = "c2";
    data.orders[3].companyId = "c3";
    data.deliveries[3] = { orderId: "o3", dispatchDate: "2026-12-05" };
    expect(computeSupplierScore({ ...network, ...data })).toMatchObject({
      deliveries: 3,
      distinctBuyers: 2,
      score: null,
      breakdown: null,
      hiddenReason: "too-few-buyers",
    });
    data.deliveries[3].deliveryDate = "2026-12-10";
    const visible = computeSupplierScore({ ...network, ...data });
    expect(visible.distinctBuyers).toBe(3);
    expect(visible.score).toBeTypeOf("number");
    expect(visible.breakdown).not.toBeNull();
    expect(visible.hiddenReason).toBeUndefined();
  });

  it("reports no deliveries before applying the network threshold", () => {
    const { orders } = history(1);
    const deliveries = [
      { orderId: "o0", dispatchDate: "2026-12-05" },
      { orderId: "unknown", deliveryDate: "2026-12-10" },
    ];
    expect(computeSupplierScore({ ...network, orders, deliveries })).toMatchObject({
      deliveries: 0,
      distinctBuyers: 0,
      confidence: "low",
      score: null,
      breakdown: null,
      hiddenReason: "no-deliveries",
    });
  });

  it("limits company scores to the requested buyer and supplier", () => {
    const data = history(3);
    data.orders[1].companyId = "c2";
    data.orders[2].supplierId = "s2";
    data.deliveries[1].deliveryDate = "2026-12-17";
    expect(computeSupplierScore({ ...company, ...data })).toEqual(
      computeSupplierScore({ ...company, ...history(1) }),
    );
    expect(() => computeSupplierScore({ ...company, ...data, companyId: undefined })).toThrow(
      /companyId/,
    );
  });

  it.each(["waybillQty", "acceptedQty", "invoicedQty", "rejectedQty"] as const)(
    "lowers the score when %s shows a discrepancy",
    (field) => {
      const data = history(1);
      const clean = computeSupplierScore({ ...company, ...data });
      data.deliveries[0][field] = 50;
      expect(computeSupplierScore({ ...company, ...data }).score).toBeLessThan(clean.score!);
    },
  );

  it("keeps the quality prior when no units were accepted", () => {
    const data = history(1);
    data.deliveries[0].acceptedQty = 0;
    const result = computeSupplierScore({ ...company, ...data });
    expect(result.breakdown?.qualityAcceptRate).toBeCloseTo(0.98);
    expect(result.breakdown?.quantityAccuracy).toBeCloseTo(4.5 / 6);
  });

  it.each([
    [4, "low"],
    [5, "medium"],
    [19, "medium"],
    [20, "high"],
  ] as const)("assigns %i completed deliveries %s confidence", (count, confidence) => {
    expect(computeSupplierScore({ ...company, ...history(count) }).confidence).toBe(confidence);
  });
});

describe("computeScores", () => {
  it("returns each requested supplier, including those with no deliveries", () => {
    const data = history(3);
    data.orders[1].supplierId = "s2";
    data.orders[2].supplierId = "s3";
    data.deliveries[1].deliveryDate = "2026-12-12";
    data.deliveries.reverse();
    const scores = computeScores({
      ...data,
      scope: "company",
      companyId: "c1",
      supplierIds: ["s1", "s2", "s4"],
    });
    expect([...scores.keys()]).toEqual(["s1", "s2", "s4"]);
    expect(scores.get("s1")?.breakdown?.avgLateDays).toBe(0);
    expect(scores.get("s2")?.breakdown?.avgLateDays).toBe(2);
    expect(scores.get("s4")?.hiddenReason).toBe("no-deliveries");
  });
});
