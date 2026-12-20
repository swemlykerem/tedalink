import { addDays } from "@/domain/dates";
import type { Candidate, IsoDate } from "@/domain/types";
import type { CartItem } from "@/features/cart/store";

export type OfferFilters = {
  relation: "all" | Candidate["relation"];
  approved: boolean;
  confirmed: boolean;
  onTime: boolean;
  priced: boolean;
};

export const defaultFilters: OfferFilters = {
  relation: "all", approved: false, confirmed: false, onTime: false, priced: false,
};

export function filterOffers(offers: readonly Candidate[], filters: OfferFilters) {
  return offers.filter((offer) =>
    (filters.relation === "all" || offer.relation === filters.relation)
    && (!filters.approved || offer.approval === "approved")
    && (!filters.confirmed || offer.availability.status === "confirmed")
    && (!filters.onTime || !offer.flags.includes("misses-date"))
    && (!filters.priced || offer.expectedTotalCostTry !== null)
  );
}

export type OfferSort = "recommended" | "total" | "arrival" | "probability" | "score" | "distance";

const sortValues: Record<Exclude<OfferSort, "recommended">, (offer: Candidate) => number> = {
  total: (offer) => offer.expectedTotalCostTry ?? Infinity,
  arrival: (offer) => offer.leadTime.totalDaysP50,
  probability: (offer) => -offer.onTimeProbability,
  score: (offer) => -(offer.score.score ?? -Infinity),
  distance: (offer) => offer.freight.distanceKm,
};

export function sortOffers(offers: readonly Candidate[], sort: OfferSort) {
  if (sort === "recommended") return [...offers];
  const value = sortValues[sort];
  return [...offers].sort((a, b) => value(a) - value(b));
}

export function arrivalDate(today: IsoDate, leadTime: Candidate["leadTime"]) {
  return addDays(today, leadTime.totalDaysP50);
}

// cart.add moves an edited line to the end. Keep the original order while typing.
export function groupByMaterial(items: readonly CartItem[]) {
  const groups = new Map<string, CartItem[]>();
  const ordered = [...items].sort((a, b) => a.addedAt < b.addedAt ? -1 : a.addedAt > b.addedAt ? 1 : 0);
  for (const item of ordered) {
    const group = groups.get(item.materialId);
    if (group) group.push(item);
    else groups.set(item.materialId, [item]);
  }
  return [...groups.values()];
}

/**
 * Facts the card does not already show. The tiles show the arrival chance, the date and the
 * downtime risk, the details list shows freight, and the warning badges show profile warnings,
 * so those facts would only repeat. Every fact still goes to the language model.
 */
const shownElsewhere = [/tarihine yetişme olasılığı/, /^Tahmini varış/, /^Nakliye /, /^Beklenen duruş maliyeti/];

export function extraFacts(candidate: Pick<Candidate, "facts" | "profileWarnings">) {
  const warnings = new Set((candidate.profileWarnings ?? []).map((warning) => warning.message));
  return candidate.facts.filter((fact) =>
    !warnings.has(fact) && !shownElsewhere.some((pattern) => pattern.test(fact)),
  );
}
