import type { OverviewResponse } from "@/lib/api-types";
import { formatDate } from "@/lib/format";

export function assistantHref(prefill: OverviewResponse["alerts"][number]["prefill"]) {
  const query = new URLSearchParams({ ...prefill, qty: String(prefill.qty) });
  return `/assistant?${query}`;
}

export function monthlyPoints(months: OverviewResponse["onTimeTrend"]) {
  return months.map(({ month, onTimeRate, deliveries }) => ({
    month: `${formatDate(`${month}-01`).split(" ")[1]} ${month.slice(2, 4)}`,
    deliveries,
    percent: onTimeRate === null ? null : onTimeRate * 100,
  }));
}
