import type { DeliveryRow, DeliveryStatus } from "@/lib/api-types";
import { formatQty } from "@/lib/format";
import { type filters, messages } from "./messages";
import type { TrackedOrder } from "./stages";

export type DeliveryFilter = keyof typeof filters;

// Scoring freezes open dispatch dates. Use the live timeline before filtering the buyer's list.
export function currentDeliveries(rows: DeliveryRow[], byId: ReadonlyMap<string, TrackedOrder>): DeliveryRow[] {
  return rows.map(row => {
    const tracked = byId.get(row.orderId);
    if (!tracked || row.deliveryDate) return row;
    const { dispatchDate, deliveryDate } = tracked;
    const status: DeliveryStatus = deliveryDate ? (row.lateDays ? "delivered-late" : "delivered")
      : row.lateDays ? "late" : dispatchDate ? "in-transit" : "preparing";
    return { ...row, dispatchDate, deliveryDate, status };
  });
}

export function filterFromStatus(status: string | null): DeliveryFilter {
  switch (status) {
    case "gecikti": return "late";
    case "yolda": return "in-transit";
    case "hazirlaniyor": return "preparing";
    case "teslim": return "delivered";
    default: return "all";
  }
}

export function selectDeliveries(rows: DeliveryRow[], filter: DeliveryFilter, search: string) {
  const query = search.trim().toLocaleLowerCase("tr-TR");
  const counts: Record<DeliveryFilter, number> = {
    all: 0, late: 0, "in-transit": 0, preparing: 0, delivered: 0,
  };
  const late: DeliveryRow[] = [];
  const others: DeliveryRow[] = [];
  for (const row of rows) {
    if (query && ![row.supplierName, row.materialName].some((name) =>
      name.toLocaleLowerCase("tr-TR").includes(query)
    )) continue;

    const group = row.status === "delivered-late" ? "delivered" : row.status;
    counts.all++;
    counts[group]++;
    if (filter === "all" || group === filter) {
      (group === "late" ? late : others).push(row);
    }
  }
  return { counts, rows: late.concat(others) };
}

export function deliveryWarning(row: Pick<DeliveryRow, "quantityIssue" | "rejectedQty" | "unit">) {
  const issues = [];
  if (row.quantityIssue) issues.push(messages.quantityIssue);
  if (row.rejectedQty > 0) issues.push(`${messages.rejected}: ${formatQty(row.rejectedQty, row.unit)}`);
  return issues.join(" · ");
}
