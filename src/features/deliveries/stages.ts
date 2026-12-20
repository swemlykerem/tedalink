import type { Dataset } from "@/domain/types";
import type { DeliveryRow } from "@/lib/api-types";
import { formatDate } from "@/lib/format";

export type StageEvent = NonNullable<Dataset["orderStages"]>[number];
export type Stage = StageEvent["stage"];
export const stages = ["received", "production", "inspection", "packed", "dispatched", "delivered"] as const;
export const noteLimit = 240;
export const trackingPath = "/api/orders/stages";
export const orderHref = (id: string) => `/deliveries?siparis=${encodeURIComponent(id)}`;

type OrderDates = Pick<DeliveryRow, "orderId" | "orderDate" | "dispatchDate" | "deliveryDate">;
export type TrackedOrder = OrderDates & Pick<DeliveryRow,
  "supplierId" | "supplierName" | "companyName" | "materialName" | "qty" | "unit" | "promisedDeliveryDate"
> & { isSample: boolean; history: StageEvent[] };

const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul" });
const time = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" });

export function stageTime(at: string, short = false) {
  const date = new Date(at);
  const label = formatDate(day.format(date));
  const text = short ? label.slice(0, -5) : label;
  return at.length === 10 ? text : text + " " + time.format(date);
}

// Imported events only have a calendar date. Do not invent a time for them.
export function timeline(row: OrderDates, events: StageEvent[] = [], priorDispatchDate?: string | null) {
  const { orderId, orderDate, dispatchDate, deliveryDate } = row;
  const history = [...events];
  // An imported dispatch may be followed by a correction or a buyer receipt.
  // Retain its place even after the supplier clears or replaces the dispatch date.
  if (priorDispatchDate && history[0]?.stage === "packed") {
    history.unshift({ orderId, stage: "dispatched", at: priorDispatchDate });
  }
  if (history[0]?.stage !== "received") history.unshift({ orderId, stage: "received", at: orderDate });
  if (dispatchDate && !history.some(e => e.stage === "dispatched")) {
    const index = history.at(-1)?.stage === "delivered" ? history.length - 1 : history.length;
    history.splice(index, 0, { orderId, stage: "dispatched", at: dispatchDate });
  }
  if (deliveryDate && history.at(-1)?.stage !== "delivered") {
    history.push({ orderId, stage: "delivered", at: deliveryDate });
  }
  return history;
}

export function adjacent(stage: Stage, direction: 1 | -1) {
  return stage === "delivered" ? undefined : stages[stages.indexOf(stage) + direction];
}
