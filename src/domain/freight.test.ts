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
const from = { city: "Bursa", lat: 40.1885, lon: 29.061 };

function quote(kg: number, km = 100) {
  // Moving due north gives a predictable distance for testing exact boundaries.
  const latitudeChange = km / leadTimeConfig.roadFactor / 6371 * 180 / Math.PI;
  const to = { ...from, lat: from.lat + latitudeChange };
  return quoteFreight({ from, to, material, qty: kg });
}

describe("quoteFreight", () => {
  it.each([
    [50, "parcel"],
    [50.04, "parcel"],
    [50.06, "ltl"],
    [14399.9, "ltl"],
    [14400, "ftl"],
  ])("uses rounded chargeable weight for %s kg (%s)", (kg, mode) => {
    expect(quote(kg).mode).toBe(mode);
  });

  it("charges for volume when light goods take more space", () => {
    const bulky = { ...material, unitWeightKg: 0.3, unitVolumeDm3: 10 };
    expect(quoteFreight({ from, to: from, material: bulky, qty: 4 })).toEqual({
      mode: "parcel",
      distanceKm: 0,
      chargeableKg: 13.3,
      costTry: 450,
      transitDays: 1,
    });
  });

  it("charges the part-load minimum or the proportional cost with premium", () => {
    expect(quote(100).costTry).toBe(freightConfig.ltlMinimumTry);
    expect(quote(12000).costTry).toBe(Math.round(8077 * 0.5 * 1.5));
  });

  it("includes diesel in each full truck and rounds only the final price", () => {
    const truck = 3000 + 102 * (0.3 * freightConfig.dieselTryPerLitre + 25);
    expect(quote(24000, 102).costTry).toBe(Math.round(truck));
    expect(quote(24001, 102).costTry).toBe(Math.round(2 * truck));
  });

  it.each([
    [300, 1, 1, 2],
    [301, 2, 1, 2],
    [500, 2, 1, 2],
    [501, 2, 2, 3],
  ])("computes transit for a %i km route", (km, parcel, ftl, ltl) => {
    expect(quote(1, km)).toMatchObject({ distanceKm: km, transitDays: parcel });
    expect(quote(15000, km).transitDays).toBe(ftl);
    expect(quote(100, km).transitDays).toBe(ltl);
  });

  it("keeps local charges but always delivers in one day", () => {
    expect(quote(1, 0)).toMatchObject({ transitDays: 1, costTry: 265 });
    expect(quote(12000, 0)).toMatchObject({ transitDays: 1, costTry: 2250 });
    expect(quote(24000, 0)).toMatchObject({ transitDays: 1, costTry: 3000 });
  });
});
