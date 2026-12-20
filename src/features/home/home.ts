import type { Baseline, Candidate, IsoDate, Material } from "@/domain/types";
import { formatPercent, formatTry } from "@/lib/format";
import { categoryLabels, categoryOrder } from "@/lib/labels";
import { messages as m } from "./messages";

const longDate = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "full",
  timeZone: "UTC",
});

export function formatLongDate(today: IsoDate) {
  return longDate.format(new Date(today));
}

export function wrapIndex(index: number, count: number) {
  return ((index % count) + count) % count;
}

export function planText(
  baseline?: Pick<Baseline, "expectedDowntimeCostTry"> | null,
  best?: Pick<Candidate, "supplierName" | "onTimeProbability" | "expectedTotalCostTry">,
) {
  const wait = baseline ? m.wait(formatTry(baseline.expectedDowntimeCostTry)) : "";
  const offer = best ? m.best(
    best.supplierName, formatPercent(best.onTimeProbability),
    best.expectedTotalCostTry === null ? m.quote : formatTry(best.expectedTotalCostTry),
  ) : m.noPlan;
  return [wait, offer].filter(Boolean).join(" ");
}

export function categoryTiles(materials: readonly Pick<Material, "category">[]) {
  return categoryOrder.flatMap((category) => {
    const count = materials.filter((item) => item.category === category).length;
    return count ? [{
      category, count, label: categoryLabels[category], href: `/malzemeler?kategori=${category}`,
    }] : [];
  });
}
