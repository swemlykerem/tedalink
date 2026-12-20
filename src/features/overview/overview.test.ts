import { expect, it } from "vitest";
import { assistantHref, monthlyPoints } from "./overview";

it("encodes assistant prefill values exactly, including the excluded supplier", () => {
  const prefill = {
    materialId: "m/çelik & tel", qty: 2000, neededBy: "2026-12-23", excludeSupplierId: "a+b",
  };
  const url = new URL(assistantHref(prefill), "https://example.test");
  expect(url.pathname).toBe("/assistant");
  expect(Object.fromEntries(url.searchParams)).toEqual({ ...prefill, qty: "2000" });
});

it("maps rates to percentages and keeps missing data distinct from a zero rate", () => {
  expect(monthlyPoints([
    { month: "2025-12", deliveries: 0, onTimeRate: null },
    { month: "2026-01", deliveries: 3, onTimeRate: 0 },
    { month: "2026-02", deliveries: 4, onTimeRate: 0.75 },
    { month: "2026-03", deliveries: 2, onTimeRate: 1 },
  ])).toEqual([
    { month: "Ara 25", deliveries: 0, percent: null },
    { month: "Oca 26", deliveries: 3, percent: 0 },
    { month: "Şub 26", deliveries: 4, percent: 75 },
    { month: "Mar 26", deliveries: 2, percent: 100 },
  ]);
  expect(monthlyPoints([])).toEqual([]);
});
