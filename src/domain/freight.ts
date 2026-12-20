import { freightConfig as rates, leadTimeConfig as timing } from "./config";
import { roadKm } from "./geo";
import type { FreightMode, FreightQuote, Location, Material, VehicleType } from "./types";

// Coordinate boxes approximate the north (Istanbul/Kocaeli) and south
// (Yalova/Bursa) shores. Don't charge a crossing for routes east of the gulf.
function crossesGulf(a: Location, b: Location) {
  const north = (p: Location) => p.lat >= 40.7 && p.lat <= 41.4 && p.lon >= 28.3 && p.lon <= 30.2;
  const south = (p: Location) => p.lat >= 39.8 && p.lat < 40.7 && p.lon >= 28.3 && p.lon <= 29.9;
  return (north(a) && south(b)) || (north(b) && south(a));
}

export function defaultVehicle(material: Material): VehicleType {
  if (material.category === "coating") return "van";
  return material.unit === "palet" ? "semi" : "truck";
}

function drivingDays(km: number) {
  return Math.max(1, Math.ceil(km / (timing.roadSpeedKmh * timing.maxDrivingHours)));
}

export function roadTransitDays(km: number, mode: FreightMode) {
  const days = drivingDays(km);
  if (mode === "parcel") return Math.max(days, km <= timing.parcelSameDayRadiusKm ? 1 : 2);
  return mode === "ltl" && km > 0 ? days + timing.ltlConsolidationDays : days;
}

export function quoteFreight(args: {
  from: Location;
  to: Location;
  material: Material;
  qty: number;
  vehicleType?: VehicleType;
  returnLoad?: boolean;
}): FreightQuote {
  const { from, to, material, qty, vehicleType = defaultVehicle(material) } = args;
  const vehicle = rates.vehicles[vehicleType];
  const distanceKm = roadKm(from, to);
  const actualKg = qty * material.unitWeightKg;
  const volumetricKg = qty * material.unitVolumeDm3 * 1000 / rates.volumetricDivisorCm3PerKg;
  const chargeableKg = Math.round(Math.max(actualKg, volumetricKg) * 10) / 10;
  const fraction = chargeableKg / vehicle.payloadKg;
  // Coating jobs travel in a dedicated van. Parcel and part-load shipments
  // on a shared vehicle pay their chargeable weight share, subject to a floor.
  const mode = vehicleType === "van" || fraction >= rates.fullLoadShare ? "ftl"
    : chargeableKg <= rates.parcelMaxKg ? "parcel" : "ltl";
  const trips = Math.max(1, Math.ceil(fraction));
  const loadShare = mode === "ftl" ? 1 : fraction;
  const minimum = mode === "parcel" ? rates.parcelBaseTry + rates.parcelTryPerKg * chargeableKg
    : mode === "ltl" ? rates.ltlMinimumTry : 0;

  // Always drive out and back. A paying return customer covers the return leg
  // and half the fixed days and nights. Each pays its own loading and unloading.
  const returnLoad = args.returnLoad ?? distanceKm >= rates.returnLoadFromKm;
  const legs = returnLoad ? 1 : 2;
  const km = legs * distanceKm;
  const days = drivingDays(2 * distanceKm);
  const hourly = rates.driverGrossTry * rates.employerFactor / (rates.workingDaysPerMonth * rates.workHoursPerDay);
  const bridge = crossesGulf(from, to) ? rates.osmangaziTry : 0;
  const allocate = (amount: number) => Math.round(amount * trips * loadShare);
  const costs = {
    fuel: allocate(km * vehicle.litresPer100Km / 100 * rates.dieselTryPerLitre),
    tolls: allocate(km * rates.motorwayTryPerKm + legs * bridge),
    driver: allocate(km / timing.roadSpeedKmh * hourly + (days - 1) * rates.overnightTry * legs / 2),
    fixed: allocate(days * vehicle.fixedTryPerDay * legs / 2),
    wear: allocate(km * vehicle.wearTryPerKm),
    handling: allocate(hourly * (rates.loadingHours + rates.unloadingHours)),
  };
  // Bill whole lira per line so the displayed amounts always reconcile.
  const subtotal = Object.values(costs).reduce((sum, cost) => sum + cost, 0);
  const margin = Math.round(subtotal * rates.margin);
  const costTry = Math.max(Math.round(minimum), subtotal + margin);
  return {
    mode, vehicleType, distanceKm, chargeableKg, costTry, transitDays: roadTransitDays(distanceKm, mode),
    trips, loadShare, returnLoad, breakdown: { ...costs, margin, minimumAdjustment: costTry - subtotal - margin },
  };
}
