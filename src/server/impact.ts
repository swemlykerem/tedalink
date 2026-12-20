import { and, desc, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import seed from "../../data/dataset.json";
import { calculateImpact, type ImpactPlan, type PlanEstimate } from "@/domain/impact";
import type { AvailabilityRequest, Dataset } from "@/domain/types";
import { database } from "./db/client";
import { loadDataset, type Scope } from "./db/dataset";
import { auditLog, availabilityRequests } from "./db/schema";
import { answersForNeed, getDeliveries, getOverview } from "./queries";
import { buildRecommendation } from "./recommend";

const snapshot = z.object({
  estimate: z.object({
    orderId: z.string(), riskCostTry: z.number().nonnegative(), planCostTry: z.number().nonnegative(),
  }),
});

// Reprice neither the original risk nor the alternative when the buyer changes
// settings. A reset restores demo rates for all buyers, regardless of its actor.
async function dailyRates(scope: Scope) {
  const db = await database();
  const changes = await db.select({ at: auditLog.at, detail: auditLog.detail }).from(auditLog)
    .where(or(
      and(eq(auditLog.organizationId, scope.organizationId), eq(auditLog.entity, "company"),
        eq(auditLog.entityId, scope.companyId!), eq(auditLog.action, "update")),
      scope.isDemo ? and(eq(auditLog.entity, "demo"), eq(auditLog.action, "reset")) : undefined,
    )).orderBy(desc(auditLog.at));
  const initial = scope.isDemo ? seed.companies.find(c => c.id === scope.companyId)?.downtimeCostPerDayTry : 0;
  return (at: Date) => {
    const change = changes.find(row => row.at <= at);
    const rate = z.object({ downtimeCostPerDayTry: z.number() }).safeParse(change?.detail);
    return rate.data?.downtimeCostPerDayTry ?? initial;
  };
}

// Live create events only carry a timestamp. Replay the risk on its original
// calendar date, excluding later orders, receipts and competing answers.
// Stock and capacity have no complete version history.
function replayEstimate(data: Dataset, request: AvailabilityRequest, daily: number | undefined,
  sentAt: Date | undefined, replies: Map<string, Date>): PlanEstimate | undefined {
  const { createdAt: today, materialId, qty, neededBy, supplierId } = request;
  if (neededBy < today || !data.orders.some(o => o.companyId === data.currentCompanyId &&
    o.materialId === materialId && o.qty === qty && o.supplierId !== supplierId &&
    o.orderDate <= today && o.promisedDeliveryDate < neededBy)) return;
  const past: Dataset = {
    ...data, today,
    companies: data.companies.map(c => ({ ...c, downtimeCostPerDayTry: daily ?? c.downtimeCostPerDayTry })),
    orders: data.orders.filter(o => o.orderDate <= today),
    deliveries: data.deliveries.map(d => ({
      ...d,
      deliveryDate: d.deliveryDate && d.deliveryDate <= today ? d.deliveryDate : undefined,
      dispatchDate: d.dispatchDate && d.dispatchDate <= today ? d.dispatchDate : undefined,
    })),
    capacity: data.capacity.filter(c => c.updatedAt <= today),
    stock: data.stock.filter(s => s.updatedAt <= today),
    availabilityRequests: data.availabilityRequests.filter(r => {
      const answer = replies.get(r.id);
      return r.respondedAt && r.respondedAt <= today && (!sentAt || !answer || answer <= sentAt);
    }),
  };
  const risk = getOverview(past).risks.find(row => {
    if (row.supplierId === supplierId || row.materialId !== materialId ||
      row.qty !== qty || row.prefill.neededBy !== neededBy) return false;
    return row.status === "late" || [neededBy, row.promisedDeliveryDate].some(date =>
      answersForNeed(past, { materialId, qty, neededBy: date }).get(row.supplierId)?.status === "declined");
  });
  if (!risk) return;
  // Use this supplier's own reply even if another request later superseded it.
  const plan = buildRecommendation({ ...past, availabilityRequests: [...past.availabilityRequests, request] },
    { materialId, qty, neededBy, includeNetwork: true });
  const candidate = plan.candidates.find(c => c.supplierId === supplierId);
  if (!candidate) return;
  return {
    orderId: risk.orderId, riskCostTry: risk.expectedDowntimeCostTry,
    planCostTry: candidate.expectedDowntimeCostTry,
  };
}

export async function getImpact(scope: Scope) {
  const data = await loadDataset(scope);
  const deliveries = getDeliveries(data).rows.flatMap(row => row.deliveryDate ? [{
    deliveryDate: row.deliveryDate, promisedDeliveryDate: row.promisedDeliveryDate,
    corrected: row.dispute?.status === "accepted",
  }] : []);
  const db = await database();
  // Restrict both sides of the audit trail to this buyer's request IDs.
  const events = await db.select({
    id: auditLog.entityId, action: auditLog.action, at: auditLog.at, detail: auditLog.detail,
  }).from(auditLog).innerJoin(availabilityRequests, eq(availabilityRequests.id, auditLog.entityId))
    .where(and(eq(availabilityRequests.companyId, data.currentCompanyId),
      eq(auditLog.entity, "availability_request"), inArray(auditLog.action, ["create", "confirmed", "declined"])));
  const rateAt = await dailyRates(scope);
  const creates = new Map(events.filter(e => e.action === "create").map(e => [e.id, e]));
  const replies = new Map(events.filter(e => e.action !== "create").map(e => [e.id, e.at]));
  const materials = new Map(data.materials.map(m => [m.id, m]));
  const suppliers = new Map(data.suppliers.map(s => [s.id, s.name]));
  const plans: ImpactPlan[] = [];
  for (const request of data.availabilityRequests.toReversed()) {
    const sent = creates.get(request.id);
    const reply = replies.get(request.id);
    const estimate = snapshot.safeParse(sent?.detail).data?.estimate ??
      replayEstimate(data, request, sent && rateAt(sent.at), sent?.at, replies);
    if (!estimate) continue;
    const material = materials.get(request.materialId)!;
    const supplierName = suppliers.get(request.supplierId);
    if (!supplierName) continue;
    plans.push({
      ...estimate, request, materialName: material.name, unit: material.unit, supplierName,
      replyHours: sent && reply ? (reply.getTime() - sent.at.getTime()) / 3600000 : null,
    });
  }
  return calculateImpact(data.today, plans, deliveries);
}
