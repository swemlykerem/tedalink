import { describe, expect, it } from "vitest";
import type { DeliveryRow, DeliveryStatus } from "@/lib/api-types";
import { deliveryWarning, filterFromStatus, selectDeliveries } from "./filters";
import { statuses } from "./messages";

function row(status: DeliveryStatus, orderId: string): DeliveryRow {
  return {
    orderId, status, companyName: "Alıcı", supplierId: "s1", supplierName: "Işık",
    materialId: "m1", materialName: "İnce tel", qty: 200, unit: "kg",
    orderDate: "2026-12-10", promisedDeliveryDate: "2026-12-18",
    dispatchDate: null, deliveryDate: null, lateDays: 0, quantityIssue: false, rejectedQty: 0, dispute: null,
  };
}

describe("delivery list", () => {
  it.each([
    ["gecikti", "late"], ["yolda", "in-transit"], ["hazirlaniyor", "preparing"],
    ["teslim", "delivered"], [null, "all"], ["", "all"], ["unknown", "all"],
  ])("maps durum=%s to the initial %s filter", (query, expected) => {
    expect(filterFromStatus(query)).toBe(expected);
  });

  const rows = [
    row("preparing", "6"), row("late", "5"), row("delivered-late", "4"),
    row("in-transit", "3"), row("delivered", "2"), row("late", "1"),
  ];

  it("puts overdue open orders first and keeps API order within groups", () => {
    const result = selectDeliveries(rows, "all", "");
    expect(result.rows.map((r) => r.orderId)).toEqual(["5", "1", "6", "4", "3", "2"]);
    expect(rows[0].orderId).toBe("6");
    expect(result.counts).toEqual({ all: 6, late: 2, preparing: 1, "in-transit": 1, delivered: 2 });
    expect(selectDeliveries(rows, "delivered", "").rows).toEqual([rows[2], rows[4]]);
    expect(selectDeliveries(rows, "late", "").rows).toEqual([rows[1], rows[5]]);
  });

  it("matches Turkish dotted and dotless I and counts search hits before applying a chip", () => {
    const mixed = [rows[1], { ...rows[2], supplierName: "Kuzey" }];
    expect(selectDeliveries(mixed, "delivered", " ışık ").counts.all).toBe(1);
    expect(selectDeliveries(mixed, "delivered", "ışık").rows).toEqual([]);
    expect(selectDeliveries(mixed, "all", "ince").rows).toEqual(mixed);
    expect(selectDeliveries(mixed, "all", "işik").counts.all).toBe(0);
    expect(selectDeliveries([], "all", "").rows).toEqual([]);
  });

  it("distinguishes completed delays from open delays and labels each status", () => {
    expect(Object.values(statuses).map(({ label, variant }) => [label, variant])).toEqual([
      ["Teslim edildi", "good"], ["Geç teslim", "warn"], ["Yolda", "info"],
      ["Hazırlanıyor", "neutral"], ["Gecikti", "bad"],
    ]);
  });

  it("warns separately or together about mismatches and rejected quantities", () => {
    expect(deliveryWarning(rows[0])).toBe("");
    expect(deliveryWarning({ ...rows[0], quantityIssue: true })).toBe("Miktar uyuşmuyor");
    expect(deliveryWarning({ ...rows[0], rejectedQty: 3 })).toBe("Reddedilen miktar: 3 kg");
    expect(deliveryWarning({ ...rows[0], quantityIssue: true, rejectedQty: 3 }))
      .toBe("Miktar uyuşmuyor · Reddedilen miktar: 3 kg");
  });
});
