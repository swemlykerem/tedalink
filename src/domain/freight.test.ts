import { describe, expect, it } from "vitest";
import { freightConfig, leadTimeConfig } from "./config";
import { quoteFreight } from "./freight";
import type { Material } from "./types";

const material: Material = {
  id: "m1",
  name: "Sac",
  category: "consumables",
  unit: "kg",
  unitWeightKg: 1,
  unitVolumeDm3: 0.2,
  requiresApproval: false,
};
const from = { city: "Ankara", lat: 39.93, lon: 32.86 };

function quote(kg: number, km = 100, options: Partial<Parameters<typeof quoteFreight>[0]> = {}) {
  const latitudeChange = km / leadTimeConfig.roadFactor / 6371 * 180 / Math.PI;
  const to = { ...from, lat: from.lat + latitudeChange };
  return quoteFreight({ from, to, material, qty: kg, ...options });
}

describe("quoteFreight", () => {
  it("matches the 2026 yukyol.com and kamyoon.com market bands on a regular truck lane", () => {
    const ankara = quoteFreight({
      from: { city: "İstanbul", lat: 41.0082, lon: 28.9784 }, to: from, material, qty: 15000,
    });
    expect(ankara.distanceKm).toBeGreaterThan(425);
    expect(ankara.distanceKm).toBeLessThan(475);
    expect(ankara.mode).toBe("ftl");
    expect(ankara.costTry).toBeGreaterThanOrEqual(12000);
    expect(ankara.costTry).toBeLessThanOrEqual(30000);
    for (let km = 100; km <= 500; km++) {
      const unit = quote(15000, km).costTry / km;
      expect(unit).toBeGreaterThanOrEqual(20);
      expect(unit).toBeLessThanOrEqual(75);
    }
  });

  it("bills empty running, driver time and a night once for a 600 km round trip", () => {
    const { breakdown, costTry } = quote(15000, 300, { returnLoad: false });
    const hourly = 65100 * 1.22 / (22 * 9);
    expect(breakdown).toMatchObject({
      fuel: Math.round(600 * 0.28 * 85.9), tolls: 1860, driver: Math.round(10.8 * hourly + 900),
      fixed: 4800, wear: 2700, handling: Math.round(2 * hourly), minimumAdjustment: 0,
    });
    expect(breakdown!.margin).toBe(Math.round((costTry - breakdown!.margin) * 0.12));
    expect(quote(15000, 300).breakdown).toMatchObject({
      tolls: 930, driver: Math.round(5.4 * hourly + 450), fixed: 2400, handling: Math.round(2 * hourly),
    });
  });

  it("charges the bridge each way across the gulf only", () => {
    const bursa = { city: "Bursa", lat: 40.19, lon: 29.06 };
    const gebze = { city: "Gebze", lat: 40.8, lon: 29.43 };
    for (const [a, b] of [[bursa, gebze], [gebze, bursa]]) {
      const trip = quote(15000, 0, { from: a, to: b, returnLoad: false });
      expect(trip.breakdown!.tolls).toBe(Math.round(2 * (trip.distanceKm * 3.1 + 2225)));
    }
    expect(quote(15000, 0, { from: bursa, to: bursa }).breakdown!.tolls).toBe(0);
  });

  it("charges volume, a floor or a proportional share and reconciles whole-lira lines", () => {
    const bulky = { ...material, unitWeightKg: 0.3, unitVolumeDm3: 10 };
    expect(quote(4, 0, { material: bulky })).toMatchObject({ mode: "parcel", chargeableKg: 13.3, costTry: 450 });
    expect(quote(50.04).mode).toBe("parcel");
    expect(quote(50.06)).toMatchObject({ mode: "ltl", costTry: freightConfig.ltlMinimumTry });
    expect(quote(7500)).toMatchObject({ loadShare: 0.5, breakdown: { wear: 225, minimumAdjustment: 0 } });
    for (const kg of [1, 51, 7500, 15000, 15001]) {
      const { costTry, breakdown } = quote(kg);
      expect(Object.values(breakdown!).reduce((sum, n) => sum + n)).toBe(costTry);
    }
  });

  it("applies a floor, never a cap, to the 1,600 kg billable box load", () => {
    expect(quote(1600, 52)).toMatchObject({ costTry: 1800, returnLoad: false, breakdown: { minimumAdjustment: 934 } });
    expect(quote(1600, 167)).toMatchObject({ costTry: 1800, returnLoad: true, breakdown: { minimumAdjustment: 785 } });
    expect(quote(1600, 167, { returnLoad: false })).toMatchObject({ costTry: 1933, breakdown: { minimumAdjustment: 0 } });
  });

  it("prices dedicated vans, semis and multiple trips", () => {
    expect(quote(800, 100, { material: { ...material, category: "coating" } })).toMatchObject({
      mode: "ftl", vehicleType: "van", breakdown: { fuel: 1031, wear: 200 },
    });
    expect(quote(24001, 100, { vehicleType: "semi" })).toMatchObject({
      trips: 2, breakdown: { fuel: 5669, wear: 1100 },
    });
  });

  it.each([
    [0, 1, 1, 1], [300, 1, 1, 2], [301, 2, 1, 2], [500, 2, 1, 2], [501, 2, 2, 3], [1001, 3, 3, 4],
  ])("respects the nine-hour driving limit and mode at %i km", (km, parcel, ftl, ltl) => {
    expect(quote(1, km)).toMatchObject({ distanceKm: km, transitDays: parcel });
    expect(quote(15000, km).transitDays).toBe(ftl);
    expect(quote(100, km).transitDays).toBe(ltl);
  });
});
