import { freightConfig as rates, leadTimeConfig } from "./config";
import { roadKm } from "./geo";
import type { FreightQuote, Location, Material } from "./types";

function ftlCost(km: number): number {
  const fuelTryPerKm = rates.truckLitresPerKm * rates.dieselTryPerLitre;
  return rates.ftlFixedTry + km * (fuelTryPerKm + rates.truckNonFuelTryPerKm);
}

export function quoteFreight(args: {
  from: Location;
  to: Location;
  material: Material;
  qty: number;
}): FreightQuote {
  const { from, to, material, qty } = args;
  const distanceKm = roadKm(from, to);
  const actualKg = qty * material.unitWeightKg;
  const volumetricKg = qty * material.unitVolumeDm3 * 1000 / rates.volumetricDivisorCm3PerKg;
  const chargeableKg = Math.round(Math.max(actualKg, volumetricKg) * 10) / 10;

  if (chargeableKg <= rates.parcelMaxKg) {
    return {
      mode: "parcel",
      distanceKm,
      chargeableKg,
      costTry: Math.round(rates.parcelBaseTry + rates.parcelTryPerKg * chargeableKg),
      transitDays: distanceKm <= 300 ? 1 : 2,
    };
  }

  const truckDays = Math.max(1, Math.ceil(distanceKm / leadTimeConfig.kmPerDay));
  const truckCost = ftlCost(distanceKm);
  if (chargeableKg >= rates.truckPayloadKg * 0.6) {
    return {
      mode: "ftl",
      distanceKm,
      chargeableKg,
      costTry: Math.round(truckCost * Math.ceil(chargeableKg / rates.truckPayloadKg)),
      transitDays: truckDays,
    };
  }

  const shareCost = truckCost * chargeableKg / rates.truckPayloadKg * rates.ltlPremium;
  return {
    mode: "ltl",
    distanceKm,
    chargeableKg,
    costTry: Math.round(Math.max(rates.ltlMinimumTry, shareCost)),
    transitDays: distanceKm === 0 ? 1 : truckDays + leadTimeConfig.ltlConsolidationDays,
  };
}
