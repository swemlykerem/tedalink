import { daysBetween } from "./dates";
import { stockForecast } from "./production";
import type {
  ApprovalStatus,
  Candidate,
  CandidateFlag,
  CapacityEntry,
  Company,
  FreightQuote,
  IsoDate,
  LeadTimeEstimate,
  Material,
  RecommendationRequest,
  StockLevel,
  Supplier,
  SupplierScore,
} from "./types";

export interface CandidateInput {
  supplier: Supplier;
  relation: "own" | "network";
  approval: ApprovalStatus | "none";
  approvalRequired: boolean;
  score: SupplierScore;
  capacity: CapacityEntry | null;
  leadTime: LeadTimeEstimate;
  freight: FreightQuote;
  unitPriceTry: number | null;
}

function estimateDelivery(leadTime: LeadTimeEstimate, daysAvailable: number, daysUntilDowntime: number) {
  const { basis, totalDaysSamples, totalDaysP50, totalDaysP80 } = leadTime;
  if (basis === "stated" && !totalDaysSamples.length) {
    const onTimeProbability = daysAvailable >= totalDaysP80 ? 0.9 : daysAvailable >= totalDaysP50 ? 0.5 : 0.1;
    return {
      onTimeProbability,
      expectedDelayDays: Math.round(Math.max(0, totalDaysP50 - daysUntilDowntime) * 10) / 10,
    };
  }

  let onTime = 0;
  let lateDays = 0;
  let weightSum = 0;
  for (const [index, days] of totalDaysSamples.entries()) {
    const weight = leadTime.sampleWeights?.[index] ?? 1;
    weightSum += weight;
    if (days <= daysAvailable) onTime += weight;
    lateDays += weight * Math.max(0, days - daysUntilDowntime);
  }
  // Preserve one success and one failure of Laplace shrinkage per supplier.
  // Combining prep and transit must not artificially multiply the sample size.
  const count = leadTime.sampleWeights ? leadTime.samples : totalDaysSamples.length;
  const timely = weightSum ? onTime / weightSum : 0;
  return {
    onTimeProbability: (timely * count + 1) / (count + 2),
    expectedDelayDays: weightSum ? Math.round((lateDays / weightSum) * 10) / 10 : 0,
  };
}

function availabilityFor(capacity: CapacityEntry | null, qty: number): Candidate["availability"] {
  if (!capacity) return { status: "unknown", availableQty: null, updatedAt: null };
  const { availableQty, updatedAt, source } = capacity;
  const status = availableQty < qty
    ? "insufficient"
    : source === "supplier-confirmed" ? "confirmed" : "declared";
  return { status, availableQty, updatedAt };
}

const months = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const modeNames = { parcel: "kargo", ltl: "parsiyel", ftl: "komple araç" };
const money = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });

function displayDate(date: IsoDate): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${day} ${months[month - 1]} ${year}`;
}

function factsFor(candidate: Omit<Candidate, "facts">, neededBy: IsoDate): string[] {
  const { score, leadTime, freight, onTimeProbability, expectedDowntimeCostTry } = candidate;
  const { totalDaysP50, totalDaysP80 } = leadTime;
  const range = totalDaysP50 === totalDaysP80 ? totalDaysP50 : `${totalDaysP50}–${totalDaysP80}`;
  const facts = [
    `${displayDate(neededBy)} tarihine yetişme olasılığı %${Math.round(onTimeProbability * 100)}`,
    `Tahmini varış ${range} gün`,
    `Nakliye ${money.format(freight.costTry)} TL (${modeNames[freight.mode]}, ${freight.distanceKm} km)`,
    `Beklenen duruş maliyeti ${money.format(expectedDowntimeCostTry)} TL`,
  ];

  if (score.score !== null && score.scope === "network") {
    facts.push(`Ağ puanı ${score.distinctBuyers} alıcının teslimatlarından`);
  } else if (score.score !== null && score.breakdown) {
    const rate = Math.round(score.breakdown.onTimeRate * 100);
    facts.push(`Zamanında teslim oranı %${rate} (${score.deliveries} teslimat)`);
  }

  if (candidate.unitPriceTry === null) facts.push("Fiyatı bilinmiyor, teklif iste");
  else if (candidate.approval === "approved") facts.push("Onaylı tedarikçi listende");
  return facts;
}

function group(candidate: Candidate): number {
  if (candidate.availability.status === "insufficient") return 3;
  return candidate.flags.includes("needs-approval") ? 2 : 1;
}

/**
 * A candidate without a known price is ordered as if it charged the highest material cost known
 * for this request: a cautious guess that still lets a far more reliable supplier rise above a
 * cheap one that will probably stop the line. It stays flagged "price-unknown" and its total null.
 */
function compareCandidates(referenceMaterialCostTry: number) {
  const orderingCost = (c: Candidate) =>
    (c.materialCostTry ?? referenceMaterialCostTry) + c.freight.costTry + c.expectedDowntimeCostTry;
  return (a: Candidate, b: Candidate): number => {
    const groupDifference = group(a) - group(b);
    if (groupDifference) return groupDifference;
    const costDifference = orderingCost(a) - orderingCost(b);
    if (costDifference) return costDifference;
    const aKnown = a.materialCostTry !== null;
    const bKnown = b.materialCostTry !== null;
    if (aKnown !== bKnown) return aKnown ? -1 : 1;
    if (a.onTimeProbability !== b.onTimeProbability) return b.onTimeProbability - a.onTimeProbability;
    return a.supplierId < b.supplierId ? -1 : a.supplierId > b.supplierId ? 1 : 0;
  };
}

export function rankCandidates(args: {
  inputs: CandidateInput[];
  request: RecommendationRequest;
  material: Material;
  buyer: Company;
  today: IsoDate;
  stock?: StockLevel;
  stopDate?: IsoDate;
}): Candidate[] {
  const { inputs, request, buyer, today } = args;
  const { neededBy, qty } = request;
  const daysAvailable = daysBetween(today, neededBy);
  const stop = args.stopDate ?? stockForecast({ today, neededBy, stock: args.stock }).stopDate;
  const daysUntilDowntime = daysBetween(today, stop);

  const candidates = inputs.map((input): Candidate => {
    const { supplier, relation, approval, approvalRequired, score, leadTime, freight, unitPriceTry } = input;
    const { onTimeProbability, expectedDelayDays } = estimateDelivery(leadTime, daysAvailable, daysUntilDowntime);
    const expectedDowntimeCostTry = Math.round(expectedDelayDays * buyer.downtimeCostPerDayTry);
    const materialCostTry = unitPriceTry === null ? null : Math.round(unitPriceTry * qty);
    const expectedTotalCostTry = materialCostTry === null
      ? null
      : materialCostTry + freight.costTry + expectedDowntimeCostTry;
    const availability = availabilityFor(input.capacity, qty);

    const flags: CandidateFlag[] = [];
    if (approvalRequired && approval !== "approved") flags.push("needs-approval");
    if (unitPriceTry === null) flags.push("price-unknown");
    if (availability.status === "declared" || availability.status === "unknown") flags.push("capacity-unconfirmed");
    if (availability.status === "insufficient") flags.push("capacity-insufficient");
    if (leadTime.totalDaysP50 > daysAvailable) flags.push("misses-date");
    if (score.confidence === "low" || score.score === null) flags.push("low-data");

    const candidate = {
      supplierId: supplier.id,
      supplierName: supplier.name,
      city: supplier.location.city,
      relation,
      approval,
      approvalRequired,
      score,
      availability,
      leadTime,
      onTimeProbability,
      freight,
      unitPriceTry,
      materialCostTry,
      expectedDelayDays,
      expectedDowntimeCostTry,
      expectedTotalCostTry,
      flags,
    };
    return { ...candidate, facts: factsFor(candidate, neededBy) };
  });

  const knownMaterialCosts = candidates.flatMap((c) => (c.materialCostTry === null ? [] : [c.materialCostTry]));
  const referenceMaterialCostTry = knownMaterialCosts.length ? Math.max(...knownMaterialCosts) : 0;
  return candidates.sort(compareCandidates(referenceMaterialCostTry));
}
