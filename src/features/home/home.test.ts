import { expect, it } from "vitest";
import { categoryTiles, formatLongDate, planText, wrapIndex } from "./home";

it("formats the dataset calendar date with the Turkish month and weekday", () => {
  expect(formatLongDate("2026-12-20")).toBe("20 Aralık 2026 Pazar");
  expect(formatLongDate("2024-02-29")).toBe("29 Şubat 2024 Perşembe");
  expect(formatLongDate("2027-01-01")).toBe("1 Ocak 2027 Cuma");
});

it.each([[-1, 2], [0, 0], [1, 1], [3, 0], [7, 1], [-5, 1]])(
  "wraps slide index %i to %i", (index, expected) => {
    expect(wrapIndex(index, 3)).toBe(expected);
  },
);

it("counts nonempty categories once in catalog order and links each filter", () => {
  expect(categoryTiles([])).toEqual([]);
  expect(categoryTiles([
    { category: "heat-treatment" }, { category: "packaging" }, { category: "packaging" },
  ])).toEqual([
    { category: "packaging", label: "Ambalaj", count: 2, href: "/malzemeler?kategori=packaging" },
    { category: "heat-treatment", label: "Isıl işlem (fason)", count: 1, href: "/malzemeler?kategori=heat-treatment" },
  ]);
});

it("formats the wait and offer independently without inventing missing costs", () => {
  const offer = { supplierName: "Kuzey", onTimeProbability: 0.926, expectedTotalCostTry: 37900 };
  expect(planText({ expectedDowntimeCostTry: 1440000 }, offer))
    .toBe("Beklemenin tahmini bedeli 1.440.000 TL. Kuzey ile %93 zamanında, 37.900 TL.");
  expect(planText(null, { ...offer, expectedTotalCostTry: null }))
    .toBe("Kuzey ile %93 zamanında, Teklif gerekli.");
  expect(planText({ expectedDowntimeCostTry: 0 }))
    .toBe("Beklemenin tahmini bedeli 0 TL. Bu ihtiyaç için alternatif bulunamadı.");
});
