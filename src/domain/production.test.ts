import { expect, it } from "vitest";
import { addDays } from "./dates";
import { materialUse, planDates, stockForecast } from "./production";
import { downtimeFrom } from "./stock";

const today = "2026-12-18"; // Friday
const neededBy = "2026-12-24";
const stock = { materialId: "m", onHandQty: 10, dailyUseQty: 10, updatedAt: today };
const productMaterials = [{ productId: "a", materialId: "m", qtyPerUnit: 2 }];
const entry = (qty: number, i: number) => ({ productId: "a", companyId: "c", date: addDays(today, i), qty });
const useFor = (quantities: number[]) => materialUse({
  today, currentCompanyId: "c", productMaterials, productionPlan: quantities.map(entry),
}).get("m");

it("combines products by material and day, skipping other buyers and past production", () => {
  const uses = materialUse({
    today, currentCompanyId: "c",
    productMaterials: [...productMaterials, { productId: "b", materialId: "m", qtyPerUnit: 0.25 },
      { productId: "b", materialId: "n", qtyPerUnit: 1 }],
    productionPlan: [entry(1, 0), entry(100, -1), { ...entry(4, 0), productId: "b" },
      { ...entry(9, 5), companyId: "other" }, entry(3, 2)],
  });
  expect(uses.get("m")).toEqual({ daily: [3, 0, 6], total: 9, average: 3 });
  expect(uses.get("n")?.daily).toEqual([4, 0, 0]);
});

it("agrees with downtimeFrom for flat use including exact exhaustion and extrapolation", () => {
  const use = useFor(planDates(today).map(() => 5));
  for (const onHandQty of [0, 9, 10, 15, 139, 140, 250, 1000]) {
    const args = { today, neededBy, stock: { ...stock, onHandQty } };
    expect(stockForecast({ ...args, use })).toEqual({
      source: "plan", coverDays: Math.floor(onHandQty / 10), stopDate: downtimeFrom(args),
    });
  }
});

it("moves a Saturday stop to Monday when both weekend days are empty", () => {
  const args = { today, neededBy, stock };
  expect(stockForecast(args)).toEqual({ source: "daily", stopDate: "2026-12-19", coverDays: 1 });
  const use = useFor([5, 0, 0, 5]);
  expect(stockForecast({ ...args, use })).toEqual({ source: "plan", stopDate: "2026-12-21", coverDays: 3 });
  expect(stockForecast({ ...args, stock: { ...stock, onHandQty: 30 }, use }).coverDays).toBe(6);
});

it("keeps the need date without stock and daily use without positive planned consumption", () => {
  expect(stockForecast({ today, neededBy, use: useFor([1]) }))
    .toEqual({ source: null, stopDate: neededBy, coverDays: null });
  expect(stockForecast({ today, neededBy, stock, use: useFor([0, 0]) }).source).toBe("daily");
  expect(stockForecast({ today, neededBy, stock: { ...stock, dailyUseQty: 0 } }).stopDate).toBe(neededBy);
});

it("counts exact decimal consumption as covered", () => {
  expect(stockForecast({ today, neededBy, stock: { ...stock, onHandQty: 0.3 }, use: useFor([0.05, 0.1, 1]) })
    .coverDays).toBe(2);
});
