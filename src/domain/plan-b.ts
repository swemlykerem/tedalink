import type { Candidate, Recommendation } from "./types";

// Waiting has no material price, so only downtime and extra freight are comparable.
function switchingCost(candidate: Candidate) {
  return candidate.expectedDowntimeCostTry + candidate.freight.costTry;
}

export function compareWithWaiting<T extends Candidate>({ baseline, candidates }: {
  baseline: Recommendation["baseline"];
  candidates: T[];
}) {
  if (!baseline || !candidates.length) return null;
  const waitingCost = baseline.expectedDowntimeCostTry;
  // Preserve commercial ranking among alternatives that actually save money.
  const better = candidates.find(candidate => switchingCost(candidate) < waitingCost);
  const alternative = better ?? candidates.reduce((best, candidate) =>
    switchingCost(candidate) < switchingCost(best) ? candidate : best);
  return { wait: !better, alternative, costTry: switchingCost(alternative) };
}
