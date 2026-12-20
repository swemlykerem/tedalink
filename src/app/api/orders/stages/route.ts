import { and, eq } from "drizzle-orm";
import { connection } from "next/server";
import { z } from "zod";
import { adjacent, noteLimit, stages } from "@/features/deliveries/stages";
import { database } from "@/server/db/client";
import { trackedOrders, trackingScope, type Scope } from "@/server/db/dataset";
import * as t from "@/server/db/schema";
import { error, json, withBody } from "@/server/http";
import { eventTime } from "@/server/orders";
import { forbidden, requireMember } from "@/server/session";
import { audit } from "@/server/store";

const change = z.strictObject({
  orderId: z.string().trim().min(1),
  from: z.enum(stages),
  stage: z.enum(stages),
  receivedQty: z.number().positive().optional(),
  rejectedQty: z.number().nonnegative().optional(),
  note: z.string().trim().max(noteLimit).optional(),
});
const missing = () => error(404, "Sipariş bulunamadı.");

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request);
  if (scope instanceof Response) return scope;
  const id = new URL(request.url).searchParams.get("orderId") ?? undefined;
  const orders = await trackedOrders(await database(), scope, id);
  return id !== undefined && !orders.length ? missing() : json({ orders });
}

async function update(scope: Scope, { orderId, from, stage, note, receivedQty, rejectedQty }: z.infer<typeof change>) {
  if (stage === "delivered" ? !scope.companyId : !scope.supplierId) return forbidden();
  if (stage !== "delivered" && (receivedQty !== undefined || rejectedQty !== undefined)) {
    return error(400, "Miktarı teslim alırken gir.");
  }
  const db = await database();
  return db.transaction(async tx => {
    // Serialize transitions even before the first event or delivery exists.
    const [locked] = await tx.select({ requestId: t.orders.requestId }).from(t.orders)
      .innerJoin(t.companies, eq(t.orders.companyId, t.companies.id))
      .innerJoin(t.organization, eq(t.companies.organizationId, t.organization.id))
      .where(and(eq(t.orders.id, orderId), trackingScope(scope))).for("update", { of: t.orders });
    if (!locked) return missing();
    const [order] = await trackedOrders(tx, scope, orderId);
    if (!order) return missing();
    if (order.deliveryDate) return error(400, "Teslim edilen siparişi değiştiremezsin.");
    const last = order.history.at(-1);
    if (last?.stage !== from) return error(400, "Aşama değişti. Siparişi yenile.");
    const correction = adjacent(from, -1) === stage;
    if (correction && !note) return error(400, "Düzeltme nedenini yaz.");
    if (!correction && adjacent(from, 1) !== stage) return error(400, "Sıradaki aşamayı seç.");
    if (stage === "delivered") {
      if (receivedQty === undefined && (locked.requestId || rejectedQty !== undefined)) {
        return error(400, "Teslim aldığın miktarı gir.");
      }
      if (receivedQty !== undefined && (rejectedQty ?? 0) > receivedQty) {
        return error(400, "Ret miktarı teslim alınan miktarı aşamaz.");
      }
    }

    const at = eventTime(scope, last.at);
    const [event] = await tx.insert(t.orderStages).values({ orderId, supplierId: order.supplierId, stage, at, note: note || null })
      .returning({ sequence: t.orderStages.sequence });
    if (stage === "delivered") {
      // Scoring counts physical receipts, with quality rejects as a subset.
      await tx.update(t.deliveries).set({
        deliveryDate: scope.today,
        ...(receivedQty !== undefined && { acceptedQty: receivedQty, rejectedQty: rejectedQty ?? 0 }),
      }).where(eq(t.deliveries.orderId, orderId));
    } else if (stage === "dispatched" || from === "dispatched") {
      const dispatchDate = stage === "dispatched" ? scope.today : null;
      const existing = await tx.query.deliveries.findFirst({ where: eq(t.deliveries.orderId, orderId) });
      const priorDispatchDate = existing?.dispatchTracked ? existing.priorDispatchDate : order.dispatchDate;
      const fields = { dispatchDate, dispatchTracked: true, priorDispatchDate };
      await tx.insert(t.deliveries).values({ orderId, ...fields })
        .onConflictDoUpdate({ target: t.deliveries.orderId, set: fields });
    }
    await audit(tx, scope, correction ? "correct" : "advance", "order_stage", orderId, { from, stage, sequence: event.sequence });
    const [updated] = await trackedOrders(tx, scope, orderId);
    return json(updated);
  });
}

export async function PATCH(request: Request) {
  await connection();
  const scope = await requireMember(request, { minRole: "member" });
  if (scope instanceof Response) return scope;
  return withBody(request, change, body => update(scope, body));
}
