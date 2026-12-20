import { leadTimeConfig } from "./config";
import type { Location } from "./types";

const EARTH_RADIUS_KM = 6371;
const RADIANS_PER_DEGREE = Math.PI / 180;

export function greatCircleKm(a: Location, b: Location): number {
  const latA = a.lat * RADIANS_PER_DEGREE;
  const latB = b.lat * RADIANS_PER_DEGREE;
  const deltaLon = (b.lon - a.lon) * RADIANS_PER_DEGREE;
  const haversine =
    Math.sin((latB - latA) / 2) ** 2 +
    Math.cos(latA) * Math.cos(latB) * Math.sin(deltaLon / 2) ** 2;

  // Floating-point rounding can push the haversine just above 1 at antipodes.
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

export function roadKm(a: Location, b: Location): number {
  return Math.round(greatCircleKm(a, b) * leadTimeConfig.roadFactor);
}
