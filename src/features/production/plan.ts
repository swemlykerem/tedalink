import { weekday } from "@/domain/dates";
import { planDates, planDays } from "@/domain/production";
import type { Product } from "@/domain/types";
import type { ProductionResponse } from "@/lib/api-types";

export const productKey = (name: string) => name.trim().normalize("NFC")
  .replace(/[İı]/g, "i").toLowerCase().replace(/\s+/g, " ");

export function quantity(value: string) {
  const text = value.trim();
  if (!text) return 0;
  if (!/^\d+(?:[.,]\d+)?(?:e-\d+)?$/.test(text)) return null;
  const number = Number(text.replace(",", "."));
  return number <= Number.MAX_SAFE_INTEGER ? number : null;
}

export type Grid = Map<string, string[]>;

export function gridFor({ today, products, productionPlan }: ProductionResponse): Grid {
  const dates = planDates(today);
  const grid = new Map(products.map(p => [p.id, dates.map(() => "")]));
  for (const { productId, date, qty } of productionPlan) {
    const row = grid.get(productId);
    const day = dates.indexOf(date);
    if (row && day >= 0 && qty) row[day] = String(qty);
  }
  return grid;
}

export function fillWeekdays(dates: string[], row: string[], value: string) {
  return dates.map((date, i) => weekday(date) < 5 ? value : row[i]);
}

export function parsePlan(text: string, products: Product[]): Grid | null {
  const ids = new Map(products.map(p => [productKey(p.name), p.id]));
  const rows: Grid = new Map();
  for (const line of text.split(/\r\n?|\n/)) {
    if (!line.trim()) continue;
    const [name, ...cells] = line.split(line.includes("\t") ? "\t" : ";");
    const id = ids.get(productKey(name));
    if (!id || rows.has(id) || cells.length !== planDays) return null;
    const values = cells.map(cell => {
      const value = cell.trim();
      return /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(value) ? value.replaceAll(".", "") : value;
    });
    if (values.some(value => quantity(value) === null)) return null;
    rows.set(id, values);
  }
  return rows.size ? rows : null;
}
