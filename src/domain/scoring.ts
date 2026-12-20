import { scoringConfig } from "./config";
import { daysBetween } from "./dates";
import { shrink } from "./stats";
import type { Delivery, PurchaseOrder, ScoreScope, SupplierScore } from "./types";

interface ScoreInputs {
  scope: ScoreScope;
  companyId?: string;
  orders: PurchaseOrder[];
  deliveries: Delivery[];
}

interface Totals {
  buyers: Set<string>;
  deliveries: number;
  onTime: number;
  lateDays: number;
  quantityMatches: number;
  accepted: number;
  rejected: number;
}

function scoreFromTotals(supplierId: string, scope: ScoreScope, totals: Totals): SupplierScore {
  const { confidence, networkMinBuyers, priorRates, priorStrength, latenessScaleDays, weights } =
    scoringConfig;
  const { deliveries: n, buyers, onTime, lateDays, quantityMatches, accepted, rejected } = totals;
  const distinctBuyers = buyers.size;
  const result: SupplierScore = {
    supplierId,
    scope,
    deliveries: n,
    distinctBuyers,
    confidence: n < confidence.low ? "low" : n < confidence.high ? "medium" : "high",
    score: null,
    breakdown: null,
  };

  if (n === 0) return { ...result, hiddenReason: "no-deliveries" };
  if (scope === "network" && distinctBuyers < networkMinBuyers) {
    return { ...result, hiddenReason: "too-few-buyers" };
  }

  // Without accepted units there is no measured quality rate.
  const quality = accepted > 0 ? 1 - rejected / accepted : priorRates.quality;
  const onTimeRate = shrink(onTime / n, n, priorRates.onTime, priorStrength);
  const avgLateDays = lateDays / n;
  const quantityAccuracy = shrink(quantityMatches / n, n, priorRates.quantity, priorStrength);
  const qualityAcceptRate = shrink(quality, n, priorRates.quality, priorStrength);
  const score = Math.round(
    100 *
      (weights.onTime * onTimeRate +
        weights.lateness * Math.exp(-avgLateDays / latenessScaleDays) +
        weights.quantity * quantityAccuracy +
        weights.quality * qualityAcceptRate),
  );
  return {
    ...result,
    score,
    breakdown: { onTimeRate, avgLateDays, quantityAccuracy, qualityAcceptRate },
  };
}

export function computeScores({
  scope,
  companyId,
  supplierIds,
  orders,
  deliveries,
}: ScoreInputs & { supplierIds: string[] }): Map<string, SupplierScore> {
  if (scope === "company" && !companyId) {
    throw new Error("companyId is required for company scores");
  }

  const bySupplier = new Map<string, Totals>();
  for (const supplierId of supplierIds) {
    bySupplier.set(supplierId, {
      buyers: new Set(),
      deliveries: 0,
      onTime: 0,
      lateDays: 0,
      quantityMatches: 0,
      accepted: 0,
      rejected: 0,
    });
  }

  const byOrder = new Map<string, PurchaseOrder>();
  for (const order of orders) {
    if (scope === "company" && order.companyId !== companyId) continue;
    if (bySupplier.has(order.supplierId)) byOrder.set(order.id, order);
  }

  for (const delivery of deliveries) {
    if (!delivery.deliveryDate) continue;
    const order = byOrder.get(delivery.orderId);
    if (!order) continue;

    const totals = bySupplier.get(order.supplierId)!;
    const lateDays = daysBetween(order.promisedDeliveryDate, delivery.deliveryDate);
    const accepted = delivery.acceptedQty ?? order.qty;
    totals.buyers.add(order.companyId);
    totals.deliveries++;
    if (lateDays <= 0) totals.onTime++;
    totals.lateDays += Math.max(0, lateDays);
    if (
      (delivery.waybillQty ?? order.qty) === order.qty &&
      accepted === order.qty &&
      (delivery.invoicedQty ?? order.qty) === order.qty
    ) {
      totals.quantityMatches++;
    }
    totals.accepted += accepted;
    totals.rejected += delivery.rejectedQty ?? 0;
  }

  const scores = new Map<string, SupplierScore>();
  for (const [supplierId, totals] of bySupplier) {
    scores.set(supplierId, scoreFromTotals(supplierId, scope, totals));
  }
  return scores;
}

export function computeSupplierScore({
  supplierId,
  ...inputs
}: ScoreInputs & { supplierId: string }): SupplierScore {
  return computeScores({ ...inputs, supplierIds: [supplierId] }).get(supplierId)!;
}
