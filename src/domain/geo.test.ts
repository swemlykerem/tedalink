import { describe, expect, it } from "vitest";
import { leadTimeConfig } from "./config";
import { greatCircleKm, roadKm } from "./geo";

const bursa = { city: "Bursa", lat: 40.1885, lon: 29.061 };
const istanbul = { city: "İstanbul", lat: 41.0082, lon: 28.9784 };

describe("distance", () => {
  it("estimates Bursa to Istanbul in both directions and rounds road kilometres", () => {
    const km = greatCircleKm(bursa, istanbul);
    expect(Math.abs(km - 91)).toBeLessThanOrEqual(3);
    expect(greatCircleKm(istanbul, bursa)).toBeCloseTo(km, 8);
    expect(roadKm(bursa, istanbul)).toBe(Math.round(km * leadTimeConfig.roadFactor));
  });

  it("returns zero for identical coordinates", () => {
    expect(greatCircleKm(bursa, { ...bursa })).toBe(0);
    expect(roadKm(bursa, { ...bursa })).toBe(0);
  });

  it("measures a quarter of the equator using longitude", () => {
    const origin = { city: "A", lat: 0, lon: 0 };
    expect(greatCircleKm(origin, { ...origin, lon: 90 })).toBeCloseTo(6371 * Math.PI / 2, 8);
  });
});
