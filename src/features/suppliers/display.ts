import { scoringConfig } from "@/domain/config";
import { compareDates } from "@/domain/dates";
import type { CapacityEntry, MaterialUnit, ScoreBreakdown } from "@/domain/types";
import type { SupplierListItem } from "@/lib/api-types";
import { formatDate, formatQty } from "@/lib/format";
import { messages as m, sources } from "./messages";

export type SupplierFilter = "all" | SupplierListItem["relation"];

export function filterSuppliers(items: SupplierListItem[], filter: SupplierFilter) {
  return filter === "all" ? items : items.filter((item) => item.relation === filter);
}

const days = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function scoreBars(scores: ScoreBreakdown) {
  const { onTimeRate, avgLateDays, quantityAccuracy, qualityAcceptRate } = scores;
  return [
    { label: m.onTime, value: onTimeRate },
    {
      label: `${m.delay} (${m.average} ${days.format(avgLateDays)} ${m.day})`,
      value: Math.exp(-avgLateDays / scoringConfig.latenessScaleDays),
    },
    { label: m.quantity, value: quantityAccuracy },
    { label: m.quality, value: qualityAcceptRate },
  ];
}

export function capacityLines(capacity: CapacityEntry[], unit: MaterialUnit) {
  return [...capacity]
    .sort((a, b) => compareDates(a.weekStart, b.weekStart))
    .slice(0, 2)
    .map(({ weekStart, availableQty, source, updatedAt }) => ({
      weekStart,
      text: `${formatDate(weekStart).slice(0, -5)}: ${formatQty(availableQty, unit)} · ${sources[source]}`,
      updated: `${m.updated}: ${formatDate(updatedAt)}`,
    }));
}
