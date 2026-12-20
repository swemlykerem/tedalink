import { addDays, daysBetween } from "./dates";
import { stockCoverDays } from "./stock";
import type { Dataset, IsoDate, StockLevel, StockSource } from "./types";

export const planDays = 14;
export const planDates = (today: IsoDate) => Array.from({ length: planDays }, (_, i) => addDays(today, i));

export interface MaterialUse {
  /** Index zero is today. Gaps through the last scheduled date count as zero. */
  daily: number[];
  total: number;
  average: number;
}

type Schedule = Pick<Dataset, "today" | "currentCompanyId" | "productMaterials" | "productionPlan">;

export function materialUse({ today, currentCompanyId, productMaterials, productionPlan }: Schedule) {
  const plan = productionPlan.filter(row => row.companyId === currentCompanyId && row.date >= today);
  const recipes = new Map<string, Schedule["productMaterials"]>();
  for (const item of productMaterials) {
    const recipe = recipes.get(item.productId) ?? [];
    recipe.push(item);
    recipes.set(item.productId, recipe);
  }

  const usage = new Map<string, MaterialUse>();
  const last = plan.reduce((date, row) => row.date > date ? row.date : date, today);
  const length = daysBetween(today, last) + 1;
  for (const { productId, date, qty } of plan) {
    if (!qty) continue;
    const day = daysBetween(today, date);
    for (const { materialId, qtyPerUnit } of recipes.get(productId) ?? []) {
      let use = usage.get(materialId);
      if (!use) {
        use = { daily: Array(length).fill(0), total: 0, average: 0 };
        usage.set(materialId, use);
      }
      use.daily[day] += qty * qtyPerUnit;
    }
  }
  for (const use of usage.values()) {
    use.total = use.daily.reduce((sum, qty) => sum + qty, 0);
    use.average = use.total / length;
  }
  return usage;
}

export interface StockForecast {
  stopDate: IsoDate;
  coverDays: number | null;
  source: StockSource;
}

function plannedCover(stock: StockLevel, use: MaterialUse) {
  const { daily, average } = use;
  if (daily.every(qty => qty === daily[0])) {
    return Math.floor(stock.onHandQty / daily[0]);
  }
  let consumed = 0;
  // Avoid treating a decimal sum such as 0.1 + 0.2 as greater than 0.3.
  const tolerance = stock.onHandQty * Number.EPSILON * daily.length;
  for (const [day, qty] of daily.entries()) {
    consumed += qty;
    if (consumed - stock.onHandQty > tolerance) return day;
  }
  // At the end of the plan, cumulative use equals length × average.
  return Math.max(daily.length, Math.floor((stock.onHandQty + tolerance) / average));
}

export function stockForecast({ today, neededBy, stock, use }: {
  today: IsoDate;
  neededBy: IsoDate;
  stock?: StockLevel;
  use?: MaterialUse;
}): StockForecast {
  if (!stock) return { stopDate: neededBy, coverDays: null, source: null };
  const planned = use && use.average > 0;
  const coverDays = planned ? plannedCover(stock, use) : stockCoverDays(stock);
  // Extremely small quantities can extend coverage beyond the IsoDate range.
  const stopDate = coverDays === null ? neededBy :
    coverDays > daysBetween(today, "9999-12-31") ? "9999-12-31" : addDays(today, coverDays);
  return { stopDate, coverDays, source: planned ? "plan" : "daily" };
}
