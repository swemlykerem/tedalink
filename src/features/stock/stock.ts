import { daysBetween } from "@/domain/dates";
import { stockForecast } from "@/domain/production";
import type { IsoDate, StockLevel } from "@/domain/types";
import type { StockRow } from "@/lib/api-types";

export type Change = Omit<StockLevel, "updatedAt">;
export type Draft = { onHandQty: string; dailyUseQty: string };

export function draftFor(row: Pick<StockRow, "onHandQty" | "dailyUseQty">): Draft {
  return { onHandQty: String(row.onHandQty ?? ""), dailyUseQty: String(row.dailyUseQty ?? "") };
}

export function evaluate(row: StockRow, draft: Draft, today: IsoDate) {
  const { materialId } = row;
  const onHandQty = Number(draft.onHandQty);
  // An edit or paste must never overwrite the fallback while the plan controls consumption.
  const dailyUseQty = row.use ? row.dailyUseQty ?? 0 : Number(draft.dailyUseQty);
  const blank = !draft.onHandQty && (row.use || !draft.dailyUseQty) && row.updatedAt === null;
  const complete = Boolean(draft.onHandQty && (row.use || draft.dailyUseQty)) &&
    [onHandQty, dailyUseQty].every(n => Number.isFinite(n) && n >= 0);
  const level = { materialId, onHandQty, dailyUseQty, updatedAt: today };
  const forecast = stockForecast({ today, neededBy: today, stock: complete ? level : undefined, use: row.use });
  const days = forecast.coverDays;
  const invalid = !blank && (!complete || (days !== null && days > daysBetween(today, "9999-12-31")));
  const coverDays = invalid ? null : days;
  const stockOutDate = coverDays === null ? null : forecast.stopDate;
  const short = Boolean(stockOutDate && row.nextArrival && stockOutDate < row.nextArrival);
  const changed = !invalid && !blank && (onHandQty !== row.onHandQty || dailyUseQty !== row.dailyUseQty);
  return { invalid, coverDays, stockOutDate, source: forecast.source, short,
    change: changed ? { materialId, onHandQty, dailyUseQty } : null };
}

function quantity(text: string) {
  const grouped = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(text);
  if (!grouped && !/^\d+(?:[.,]\d+)?$/.test(text)) return null;
  const value = Number((grouped ? text.replaceAll(".", "") : text).replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

// Fold Turkish dotted and dotless I consistently for both material names and IDs.
const key = (value: string) => value.trim().normalize("NFC").replace(/[İı]/g, "i")
  .toLowerCase().replace(/\s+/g, " ");

type Preview = {
  label: string;
  issue: "unknown" | "invalid" | "ambiguous" | "duplicate" | null;
  change: Change | null;
};

export function parsePaste(text: string, rows: Pick<StockRow, "materialId" | "name">[]): Preview[] {
  const matches = new Map<string, string | null>();
  for (const { materialId, name } of rows) {
    for (const alias of [key(materialId), key(name)]) {
      matches.set(alias, matches.has(alias) && matches.get(alias) !== materialId ? null : materialId);
    }
  }
  const seen = new Set<string>();
  return text.split(/\r\n?|\n/).filter(line => line.trim()).map(line => {
    const cells = line.split(line.includes("\t") ? "\t" : ";").map(cell => cell.trim());
    const [label, hand, use] = cells;
    const materialId = matches.get(key(label));
    if (!materialId) return { label, issue: materialId === null ? "ambiguous" : "unknown", change: null };
    const onHandQty = quantity(hand);
    const dailyUseQty = quantity(use);
    if (cells.length !== 3 || onHandQty === null || dailyUseQty === null) {
      return { label, issue: "invalid", change: null };
    }
    if (seen.has(materialId)) return { label, issue: "duplicate", change: null };
    seen.add(materialId);
    return { label, issue: null, change: { materialId, onHandQty, dailyUseQty } };
  });
}
