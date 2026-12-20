import { and, eq } from "drizzle-orm";
import { database } from "./db/client";
import { loadDataset, type Scope } from "./db/dataset";
import * as t from "./db/schema";
import { orderArrival } from "./queries";
import { audit } from "./store";

export function eventTime(scope: Scope, previous?: string) {
  const now = new Date();
  if (!scope.isDemo) return now;
  // The example day stays fixed in Istanbul (UTC+3), even across midnight.
  const clock = new Date(now.getTime() + 3 * 3600000).toISOString().slice(11, -1);
  const at = new Date(`${scope.today}T${clock}+03:00`);
  return previous ? new Date(Math.max(at.getTime(), Date.parse(previous))) : at;
}

export async function placeOrder(scope: Scope, requestId: string) {
  const { companyId, today } = scope;
  if (!companyId) throw new Error("Talep bulunamadı.");
  const data = await loadDataset(scope);
  if (!data.availabilityRequests.some(r => r.id === requestId)) throw new Error("Talep bulunamadı.");
  return (await database()).transaction(async tx => {
    const table = t.availabilityRequests;
    const [request] = await tx.select().from(table)
      .where(and(eq(table.companyId, companyId), eq(table.id, requestId))).for("update");
    if (!request) throw new Error("Talep bulunamadı.");
    // Replaying a successful confirmation returns the same receipt, even in another tab.
    const existing = await tx.query.orders.findFirst({
      where: and(eq(t.orders.companyId, companyId), eq(t.orders.requestId, requestId)),
      columns: { id: true },
    });
    if (existing) return { orderId: existing.id };
    const { status, supplierId, materialId, confirmedQty: qty, confirmedDispatchDate, unitPriceTry } = request;
    if (status !== "confirmed" || !qty || !confirmedDispatchDate || !unitPriceTry) {
      throw new Error("Sipariş için fiyatı ve sevk tarihi onaylanmış bir talep seç.");
    }
    if (confirmedDispatchDate < today) throw new Error("Sevk tarihi geçti. Yeni bir talep gönder.");
    const orderId = `SP-${request.sequence}`;
    const promisedDeliveryDate = orderArrival(data, { supplierId, materialId, confirmedQty: qty, confirmedDispatchDate });
    await tx.insert(t.orders).values({
      id: orderId, companyId, supplierId, materialId, requestId, qty, unitPriceTry, orderDate: today,
      promisedDispatchDate: confirmedDispatchDate, promisedDeliveryDate,
    });
    await tx.insert(t.orderStages).values({ orderId, supplierId, stage: "received", at: eventTime(scope) });
    await audit(tx, scope, "create", "order", orderId, { requestId });
    return { orderId };
  });
}
