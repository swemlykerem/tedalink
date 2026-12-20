import { and, desc, inArray, sql } from "drizzle-orm";
import { notificationEvents, relativeTime, type NotificationEvent } from "@/domain/notifications";
import { describe, type NotificationFeed } from "@/features/notifications/messages";
import { database } from "./db/client";
import { loadDataset, type Scope } from "./db/dataset";
import { auditLog, orderStages } from "./db/schema";
import { getOverview } from "./queries";

const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul" });

function auditKey(event: NotificationEvent) {
  const { kind, recordId } = event;
  if (kind === "order") return `order:create:${recordId}`;
  if (kind === "stage" || kind === "receipt") return `order_stage:${event.sequence}:${recordId}`;
  const entity = kind === "opened" || kind === "accepted" || kind === "rejected" ? "dispute" : "availability_request";
  const action = kind === "request" || kind === "opened" ? "create" : kind === "partial" ? "confirmed" : kind;
  return `${entity}:${action}:${recordId}`;
}

export async function notifications(scope: Scope): Promise<NotificationFeed> {
  const data = await loadDataset(scope);
  const risks = scope.companyId ? getOverview(data).risks : [];
  const db = await database();
  // The scoring snapshot includes network orders. Never load their stage notes.
  const own = data.orders.filter(o => scope.companyId ? o.companyId === scope.companyId : o.supplierId === scope.supplierId);
  const changes = await db.query.orderStages.findMany({
    where: inArray(orderStages.orderId, own.map(o => o.id)), orderBy: orderStages.sequence,
  });
  const events = notificationEvents(data, scope, risks, changes.map(({ at, note, ...change }) => ({
    ...change, at: day.format(at), note: note ?? undefined,
  })));
  // Only enrich authorized records. Never return actors, audit payloads or correspondence.
  const ids = [...new Set(events.filter(e => e.kind !== "risk").map(e => e.recordId))];
  const times = new Map<string, number>();
  if (ids.length) {
    // Stages can repeat after a correction. Match each one to its own wall-clock time.
    const rows = await db.select({
      entity: auditLog.entity, entityId: auditLog.entityId, action: auditLog.action, at: auditLog.at,
      sequence: sql<string | null>`${auditLog.detail} ->> 'sequence'`,
    }).from(auditLog).where(and(
      inArray(auditLog.entity, ["availability_request", "dispute", "order", "order_stage"]),
      inArray(auditLog.entityId, ids),
    )).orderBy(desc(auditLog.at));
    for (const row of rows) {
      const action = row.entity === "order_stage" ? row.sequence : row.action;
      const key = `${row.entity}:${action}:${row.entityId}`;
      if (!times.has(key)) times.set(key, row.at.getTime());
    }
  }
  const now = Date.now();
  const items = events.map(event => {
    const at = times.get(auditKey(event));
    const { kind, recordId, date } = event;
    // The example workspace already contains requests and decisions before anyone signs in.
    const historical = scope.isDemo && kind !== "risk" && at === undefined;
    return {
      ...describe(event), kind, historical, id: kind === "stage" ? `stage:${recordId}:${event.sequence}` : `${kind}:${recordId}`,
      time: relativeTime(date, data.today, at === undefined ? undefined : now - at),
      date, at,
    };
  });
  items.sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || Number(a.historical) - Number(b.historical) ||
    (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return {
    userId: scope.userId, organizationId: scope.organizationId,
    items: items.map(({ id, kind, text, href, time, historical }) => ({ id, kind, text, href, time, historical })),
  };
}
