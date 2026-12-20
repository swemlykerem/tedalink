import { addDays, daysBetween } from "@/domain/dates";
import type { Candidate, IsoDate, Recommendation } from "@/domain/types";
import type { RecommendRequestBody } from "@/lib/api-types";

// The baseline has no material price. Compare only downtime and added freight.
export function savingTry(baselineDowntime: number, bestDowntime: number, freight: number) {
  return baselineDowntime - bestDowntime - freight;
}

export function isTruePlan(candidate: Candidate, qty: number, neededBy: IsoDate, today: IsoDate) {
  const warnings = candidate.profileWarnings ?? [];
  const profileSafe = !warnings.some(warning =>
    warning.kind === "sameGroup" || warning.kind === "certExpired" ||
    warning.kind === "certExpiresBeforeDelivery",
  );
  const hasCapacity = candidate.availability.availableQty !== null &&
    candidate.availability.availableQty >= qty &&
    (candidate.availability.status === "confirmed" || candidate.availability.status === "declared");
  const expectedDays = candidate.leadTime.totalDaysP50 + candidate.expectedDelayDays;
  return profileSafe && hasCapacity && expectedDays <= daysBetween(today, neededBy);
}

export function matchingPlans({ candidates, request }: Pick<Recommendation, "candidates" | "request">, today: IsoDate) {
  return candidates.filter(candidate => isTruePlan(candidate, request.qty, request.neededBy, today));
}

/** The two costs the comparison draws, and each bar's share of the larger one (0–1). */
export function comparisonBars(baselineDowntime: number, bestDowntime: number, freight: number) {
  const wait = Math.max(0, baselineDowntime);
  const plan = Math.max(0, bestDowntime + freight);
  const top = Math.max(wait, plan, 1);
  return { wait, plan, waitShare: wait / top, planShare: plan / top };
}

export function parsePrefill(params: Pick<URLSearchParams, "get">): RecommendRequestBody | null {
  const text = params.get("text")?.trim();
  const sentence = text ? { text, includeNetwork: true } : null;
  const materialId = params.get("materialId")?.trim();
  const quantity = params.get("qty")?.trim();
  const neededBy = params.get("neededBy");
  const excludeSupplierId = params.get("excludeSupplierId")?.trim();
  if (!materialId || !quantity || !/^\d+(?:\.\d+)?$/.test(quantity)) return sentence;
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) return sentence;
  if (!neededBy || !/^\d{4}-\d{2}-\d{2}$/.test(neededBy) || addDays(neededBy, 0) !== neededBy) {
    return sentence;
  }
  return {
    materialId, qty, neededBy, includeNetwork: true,
    ...(excludeSupplierId && { excludeSupplierId }),
  };
}
