import { addDays } from "./dates";
import type { IsoDate, StockLevel } from "./types";

export function stockCoverDays(stock: StockLevel | undefined): number | null {
  if (!stock || stock.dailyUseQty <= 0) return null;
  return Math.floor(stock.onHandQty / stock.dailyUseQty);
}

export function downtimeFrom(args: { stock?: StockLevel; neededBy: IsoDate; today: IsoDate }): IsoDate {
  const days = stockCoverDays(args.stock);
  return days === null ? args.neededBy : addDays(args.today, days);
}
