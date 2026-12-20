import { addDays, compareDates, daysBetween } from "@/domain/dates";
import type { AvailabilityRequest, AvailabilityStatus, IsoDate } from "@/domain/types";
import type { DeliveryRow } from "@/lib/api-types";

const longDate = new Intl.DateTimeFormat("tr-TR", { dateStyle: "full", timeZone: "UTC" });

export function formatLongDate(date: IsoDate) {
  return longDate.format(new Date(date));
}

export function defaultDispatchDate(today: IsoDate) {
  return addDays(today, 1);
}

export function daysLeft(today: IsoDate, neededBy: IsoDate) {
  return Math.max(0, daysBetween(today, neededBy));
}

export const requestTabs = ["pending", "confirmed", "declined", "all"] as const;
export type RequestTab = typeof requestTabs[number];
type RequestSummary = Pick<AvailabilityRequest, "status" | "neededBy">;

export function requestCounts(requests: readonly { status: AvailabilityStatus }[]) {
  const counts = { pending: 0, confirmed: 0, declined: 0, all: requests.length };
  for (const request of requests) counts[request.status]++;
  return counts;
}

// The banner and the first pending card should refer to the same request.
export function filterRequests<T extends RequestSummary>(requests: readonly T[], tab: RequestTab) {
  return requests.filter((request) => tab === "all" || request.status === tab)
    .sort((a, b) => {
      if (a.status !== "pending") return b.status === "pending" ? 1 : 0;
      return b.status === "pending" ? compareDates(a.neededBy, b.neededBy) : -1;
    });
}

export function mostUrgent<T extends RequestSummary>(requests: readonly T[]): T | undefined {
  return filterRequests(requests, "pending")[0];
}

export const basisFilters = ["all", "late", "issues"] as const;
export type BasisFilter = typeof basisFilters[number];

export function filterBasis<T extends Pick<DeliveryRow, "status" | "quantityIssue" | "rejectedQty">>(
  deliveries: readonly T[], filter: BasisFilter,
) {
  return deliveries.filter((row) => {
    if (filter === "late") return row.status === "delivered-late";
    if (filter === "issues") return row.quantityIssue || row.rejectedQty > 0;
    return true;
  });
}

export function validDispute(text: string) {
  return text.trim().length >= 10;
}
