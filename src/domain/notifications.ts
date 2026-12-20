import { daysBetween } from "./dates";
import type { Dataset, IsoDate, MaterialUnit } from "./types";

type Recipient = { companyId: string | null; supplierId: string | null };
type Risk = { orderId: string };
type OrderChange = NonNullable<Dataset["orderStages"]>[number] & { sequence: number; supplierId: string };
type Event = {
  recordId: string;
  name: string;
  date: IsoDate;
  material: string;
} & (
  | { kind: "request" | "confirmed" | "partial" | "declined"; qty: number; unit: MaterialUnit; dispatch?: IsoDate }
  | { kind: "opened" | "accepted" | "rejected"; supplierId: string; orderId: string }
  | { kind: "order"; qty: number; unit: MaterialUnit }
  | { kind: "receipt"; sequence: number }
  | { kind: "stage"; sequence: number; stage: OrderChange["stage"]; note?: string }
  | { kind: "risk" }
);

export type NotificationEvent = Event;

// A buyer snapshot can contain network orders and accepted disputes used for scoring.
// Authorize the order as well as the dispute, even for an already scoped snapshot.
export function notificationEvents(
  data: Dataset, recipient: Recipient, risks: readonly Risk[], changes: readonly OrderChange[] = [],
): Event[] {
  const { companyId, supplierId } = recipient;
  if (!!companyId === !!supplierId) return [];
  const suppliers = new Map(data.suppliers.map(s => [s.id, s.name]));
  const companies = new Map(data.companies.map(c => [c.id, c.name]));
  const materials = new Map(data.materials.map(m => [m.id, m]));
  const orders = new Map(data.orders.filter(o => companyId
    ? o.companyId === companyId : o.supplierId === supplierId).map(o => [o.id, o]));
  const events: Event[] = [];
  for (const r of data.availabilityRequests) {
    if (companyId ? r.companyId !== companyId || r.status === "pending" : r.supplierId !== supplierId) continue;
    const name = companyId ? suppliers.get(r.supplierId) : companies.get(r.companyId);
    const material = materials.get(r.materialId);
    if (!name || !material) continue;
    const kind = supplierId ? "request" : r.status === "declined" ? "declined" :
      (r.confirmedQty ?? r.qty) < r.qty ? "partial" : "confirmed";
    events.push({
      kind, recordId: r.id, name, material: material.name, unit: material.unit,
      qty: companyId ? r.confirmedQty ?? r.qty : r.qty,
      date: companyId ? r.respondedAt ?? r.createdAt : r.createdAt,
      dispatch: companyId ? r.confirmedDispatchDate : undefined,
    });
  }
  // Only the first "received" is a placement. A correction back to it is a supplier update.
  const started = new Set<string>();
  for (const change of changes) {
    const { orderId, stage, sequence, note } = change;
    const order = orders.get(orderId);
    if (!order || order.supplierId !== change.supplierId) continue;
    const name = companyId ? suppliers.get(order.supplierId) : companies.get(order.companyId);
    const material = materials.get(order.materialId);
    if (!name || !material) continue;
    const base = { recordId: orderId, name, material: material.name, date: change.at };
    const placement = stage === "received" && !started.has(orderId);
    started.add(orderId);
    if (placement) {
      if (supplierId) events.push({ ...base, kind: "order", qty: order.qty, unit: material.unit });
    } else if (stage === "delivered") {
      if (supplierId) events.push({ ...base, kind: "receipt", sequence });
    } else if (companyId) {
      events.push({ ...base, kind: "stage", sequence, stage, note });
    }
  }
  for (const d of data.disputes) {
    const order = orders.get(d.orderId);
    if (!order || order.supplierId !== d.supplierId) continue;
    const name = companyId ? suppliers.get(order.supplierId) : companies.get(order.companyId);
    const material = materials.get(order.materialId);
    if (!name || !material || (supplierId && d.status === "open")) continue;
    events.push({
      kind: companyId || d.status === "open" ? "opened" : d.status,
      recordId: d.id, name, material: material.name, date: d.createdAt,
      supplierId: d.supplierId, orderId: order.id,
    });
  }
  if (companyId) {
    const delivered = new Set(data.deliveries.filter(d => d.deliveryDate).map(d => d.orderId));
    for (const { orderId } of risks) {
      const order = orders.get(orderId);
      if (!order || delivered.has(orderId)) continue;
      const name = suppliers.get(order.supplierId);
      const material = materials.get(order.materialId);
      if (name && material) events.push({
        kind: "risk", recordId: orderId, name, material: material.name, date: data.today,
      });
    }
  }
  return events;
}

// Live actions have precise audit times. Imported dates use the dataset calendar.
export function relativeTime(date: IsoDate, today: IsoDate, elapsedMs?: number) {
  if (elapsedMs !== undefined) return elapsedTime(elapsedMs);
  const days = daysBetween(date, today);
  return days <= 0 ? "bugün" : days === 1 ? "dün" : `${days} gün önce`;
}

export function elapsedTime(ms: number) {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "az önce";
  if (minutes < 60) return `${minutes} dk önce`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} sa önce`;
  const days = Math.floor(minutes / 1440);
  return days === 1 ? "dün" : `${days} gün önce`;
}
