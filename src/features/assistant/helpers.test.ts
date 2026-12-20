import { describe, expect, it } from "vitest";
import { comparisonBars, parsePrefill, savingTry } from "./helpers";
import { availabilityLabels, flagLabels } from "@/features/store/messages";

describe("savingTry", () => {
  it("subtracts the alternative's downtime and freight exactly once", () => {
    expect(savingTry(100_000, 25_000, 4_500)).toBe(70_500);
  });

  it("preserves zero and extra expense", () => {
    expect(savingTry(4_000, 3_000, 1_000)).toBe(0);
    expect(savingTry(0, 1_000, 250)).toBe(-1_250);
  });
});

describe("parsePrefill", () => {
  const fields = { materialId: "m-koli", qty: "2000", neededBy: "2026-12-23" };

  it("accepts a sentence without material fields and trims whitespace", () => {
    expect(parsePrefill(new URLSearchParams("text=+Koli+lazım+"))).toEqual({ text: "Koli lazım", includeNetwork: true });
    expect(parsePrefill(new URLSearchParams("text=++"))).toBeNull();
  });

  it("sends explicit overview fields without text", () => {
    const params = new URLSearchParams({ ...fields, excludeSupplierId: "s-1", text: "ignored" });
    expect(parsePrefill(params)).toEqual({
      ...fields, qty: 2000, excludeSupplierId: "s-1", includeNetwork: true,
    });
  });

  it("accepts fractional units and omits a blank exclusion", () => {
    expect(parsePrefill(new URLSearchParams({ ...fields, qty: "2.5", excludeSupplierId: " " })))
      .toStrictEqual({ ...fields, qty: 2.5, includeNetwork: true });
  });

  it.each(["materialId", "qty", "neededBy"])("requires %s", (key) => {
    const params = new URLSearchParams(fields);
    params.delete(key);
    expect(parsePrefill(params)).toBeNull();
  });

  it.each([
    { materialId: " " }, { qty: "0" }, { qty: "-4" }, { qty: "3kg" }, { qty: "Infinity" },
    { neededBy: "2026-02-29" }, { neededBy: "23/12/2026" },
  ])("rejects invalid fields %j", (invalid) => {
    expect(parsePrefill(new URLSearchParams({ ...fields, ...invalid }))).toBeNull();
  });
});

it("labels every candidate warning", () => {
  expect(flagLabels).toEqual({
    "needs-approval": "Müşteri onayı gerekir",
    "price-unknown": "Fiyat bilinmiyor",
    "capacity-unconfirmed": "Kapasite teyitsiz",
    "capacity-insufficient": "Kapasite yetersiz",
    "misses-date": "Tarihi kaçırabilir",
    "low-data": "Az veri",
  });
});

it("distinguishes confirmed, declared, unknown and insufficient capacity", () => {
  expect(availabilityLabels).toEqual({
    confirmed: "Teyitli", declared: "Beyan edilmiş", unknown: "Bilinmiyor", insufficient: "Yetersiz",
  });
});

describe("comparisonBars", () => {
  it("scales both costs to the larger one", () => {
    expect(comparisonBars(1_440_000, 0, 37_900)).toEqual({
      wait: 1_440_000, plan: 37_900, waitShare: 1, planShare: 37_900 / 1_440_000,
    });
  });

  it("never draws a negative cost or divides by zero", () => {
    expect(comparisonBars(0, -5, 0)).toEqual({ wait: 0, plan: 0, waitShare: 0, planShare: 0 });
  });
});
