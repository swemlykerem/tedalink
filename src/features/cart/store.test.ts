import { describe, expect, it } from "vitest";
import { itemKey, withItem, withoutItem, type CartItem } from "./store";

const item = (supplierId: string, qty = 100): CartItem => ({
  supplierId,
  supplierName: supplierId,
  city: "Bursa",
  relation: "own",
  materialId: "m-koli",
  materialName: "Oluklu koli",
  unit: "koli",
  qty,
  neededBy: "2026-12-23",
  expectedTotalTry: 1000,
  onTimeProbability: 0.9,
  addedAt: "2026-12-20T10:00:00.000Z",
});

describe("request basket", () => {
  it("keeps one line per supplier and material, the latest winning", () => {
    const items = withItem(withItem([item("a")], item("b")), item("a", 250));
    expect(items.map((i) => [i.supplierId, i.qty])).toEqual([["b", 100], ["a", 250]]);
  });

  it("removes by key", () => {
    expect(withoutItem([item("a"), item("b")], itemKey(item("a")))).toEqual([item("b")]);
  });
});
