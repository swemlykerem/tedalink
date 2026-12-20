import { describe, expect, it } from "vitest";
import { changedCells } from "./CapacityPlanner";

const row = {
  material: { id: "m-koli", name: "Oluklu koli", unit: "koli" as const },
  weeks: [
    { weekStart: "2026-12-21", availableQty: 0, source: "supplier-declared" as const, updatedAt: "2026-12-18" },
    { weekStart: "2026-12-28", availableQty: null, source: null, updatedAt: null },
  ],
};

describe("capacity edits", () => {
  it("returns only changed weeks as numbers", () => {
    expect(changedCells(row, { "m-koli|2026-12-21": "0", "m-koli|2026-12-28": "5000" }))
      .toEqual([{ weekStart: "2026-12-28", qty: 5000 }]);
  });

  it("rejects negative, decimal and empty values", () => {
    expect(changedCells(row, { "m-koli|2026-12-21": "-1" })).toBeNull();
    expect(changedCells(row, { "m-koli|2026-12-21": "1.5" })).toBeNull();
    expect(changedCells(row, { "m-koli|2026-12-21": "" })).toBeNull();
  });
});
