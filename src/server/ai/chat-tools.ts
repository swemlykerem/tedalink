// What the sidebar assistant can look up: read-only views over the dataset, small enough to
// hand to the model. Shared by the Claude loop and the rule-based fallback. Nothing here
// changes data: the assistant suggests a page or a button, the user acts.
import type { Dataset, IsoDate, SupplierScore } from "@/domain/types";
import type { DeliveryRow, DeliveryStatus } from "@/lib/api-types";
import { recommend } from "../recommend";
import {
  getBuyerRequests, getDeliveries, getMaterials, getOverview, getPortal, getSupplierDetail, getSuppliers,
} from "../queries";

const pct = (rate: number | null | undefined) => (rate === null || rate === undefined ? null : Math.round(rate * 100));

export function planBLink(prefill: { materialId: string; qty: number; neededBy: IsoDate; excludeSupplierId?: string }) {
  const params = new URLSearchParams({
    materialId: prefill.materialId,
    qty: String(prefill.qty),
    neededBy: prefill.neededBy,
  });
  if (prefill.excludeSupplierId) params.set("excludeSupplierId", prefill.excludeSupplierId);
  return `/assistant?${params.toString()}`;
}

function compactScore(score: SupplierScore | null) {
  if (!score) return null;
  return {
    score: score.score,
    hiddenReason: score.hiddenReason ?? null,
    confidence: score.confidence,
    deliveries: score.deliveries,
    distinctBuyers: score.distinctBuyers,
    onTimePct: pct(score.breakdown?.onTimeRate),
    avgLateDays: score.breakdown ? Math.round(score.breakdown.avgLateDays * 10) / 10 : null,
    quantityAccuracyPct: pct(score.breakdown?.quantityAccuracy),
    qualityAcceptPct: pct(score.breakdown?.qualityAcceptRate),
  };
}

function compactDelivery(row: DeliveryRow) {
  return {
    orderId: row.orderId,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    material: row.materialName,
    qty: row.qty,
    unit: row.unit,
    orderDate: row.orderDate,
    promised: row.promisedDeliveryDate,
    delivered: row.deliveryDate,
    status: row.status,
    lateDays: row.lateDays,
    quantityIssue: row.quantityIssue,
    rejectedQty: row.rejectedQty,
  };
}

export function lookupOverview(data: Dataset) {
  const overview = getOverview(data);
  return {
    today: overview.today,
    company: overview.company.name,
    downtimeCostPerDayTry: overview.company.downtimeCostPerDayTry,
    onTimePct90d: pct(overview.kpis.onTimeRate90d),
    openOrders: overview.kpis.openOrders,
    lateOpenOrders: overview.kpis.lateOpenOrders,
    atRiskValueTry: overview.kpis.atRiskValueTry,
    risks: overview.risks.map(row => ({
      material: row.materialName, stopDate: row.downtimeFrom, source: row.source,
      coverDays: row.stockCoverDays, expectedDelayDays: row.expectedDelayDays,
      estimatedDowntimeCostTry: row.expectedDowntimeCostTry,
    })),
    ordersNeedingAttention: overview.alerts.map((alert) => ({
      orderId: alert.orderId,
      supplierId: alert.supplierId,
      supplierName: alert.supplierName,
      material: alert.materialName,
      qty: alert.qty,
      unit: alert.unit,
      promised: alert.promisedDeliveryDate,
      status: alert.status,
      reason: alert.reason,
      planBLink: planBLink(alert.prefill),
    })),
  };
}

export function lookupDeliveries(
  data: Dataset,
  filter: { status?: DeliveryStatus | null; supplierId?: string | null; materialId?: string | null; limit?: number | null },
) {
  const rows = getDeliveries(data).rows.filter(
    (row) =>
      (!filter.status || row.status === filter.status) &&
      (!filter.supplierId || row.supplierId === filter.supplierId) &&
      (!filter.materialId || row.materialId === filter.materialId),
  );
  const limit = Math.min(Math.max(filter.limit ?? 15, 1), 30);
  return { matching: rows.length, shown: Math.min(limit, rows.length), rows: rows.slice(0, limit).map(compactDelivery) };
}

export function lookupSuppliers(data: Dataset) {
  return getSuppliers(data).items.map((item) => ({
    id: item.id,
    name: item.name,
    city: item.city,
    relation: item.relation,
    materials: item.materials.map((m) => m.name),
    companyScore: compactScore(item.companyScore),
    networkScore: compactScore(item.networkScore),
    openDisputes: item.openDisputes,
    link: `/suppliers/${item.id}`,
  }));
}

export function lookupSupplier(data: Dataset, supplierId: string) {
  const detail = getSupplierDetail(data, supplierId);
  return {
    id: detail.supplier.id,
    name: detail.supplier.name,
    city: detail.supplier.location.city,
    relation: detail.relation,
    companyScore: compactScore(detail.companyScore),
    networkScore: compactScore(detail.networkScore),
    materials: detail.materials.map((m) => ({
      materialId: m.material.id,
      material: m.material.name,
      unit: m.material.unit,
      statedPrepDays: m.statedPrepDays,
      approval: m.approval,
      lastUnitPriceTry: m.lastUnitPriceTry,
      declaredCapacity: m.capacity.map((c) => ({ weekStart: c.weekStart, availableQty: c.availableQty })),
    })),
    lastMonths: detail.monthly.slice(-6).map((m) => ({
      month: m.month,
      onTimePct: pct(m.onTimeRate),
      deliveries: m.deliveries,
      avgLateDays: m.avgLateDays,
    })),
    recentDeliveries: detail.recentDeliveries.slice(0, 10).map(compactDelivery),
    disputes: detail.disputes.map((d) => ({ orderId: d.orderId, text: d.text, status: d.status })),
    link: `/suppliers/${detail.supplier.id}`,
  };
}

export function lookupMaterials(data: Dataset) {
  const { materials, summaries } = getMaterials(data);
  return materials.map((m) => {
    const summary = summaries.find((s) => s.materialId === m.id);
    return {
      id: m.id,
      name: m.name,
      unit: m.unit,
      requiresApproval: m.requiresApproval,
      suppliers: summary?.suppliers ?? 0,
      ownSuppliers: summary?.ownSuppliers ?? 0,
      lastUnitPriceTry: summary?.lastUnitPriceTry ?? null,
      openOrders: summary?.openOrders ?? 0,
      link: `/malzeme/${m.id}`,
    };
  });
}

export function lookupBuyerRequests(data: Dataset) {
  return getBuyerRequests(data).requests.map((r) => ({
    supplierId: r.supplierId,
    supplierName: r.supplierName,
    material: r.materialName,
    qty: r.qty,
    unit: r.unit,
    neededBy: r.neededBy,
    status: r.status,
    confirmedQty: r.confirmedQty ?? null,
    confirmedDispatchDate: r.confirmedDispatchDate ?? null,
  }));
}

export async function lookupPlanB(
  data: Dataset,
  input: { materialId: string; qty: number; neededBy: IsoDate; excludeSupplierId?: string | null },
) {
  const response = await recommend(data, {
    materialId: input.materialId,
    qty: input.qty,
    neededBy: input.neededBy,
    excludeSupplierId: input.excludeSupplierId ?? undefined,
    explain: false,
  });
  if (!response.recommendation) return { missing: response.missing };
  const { candidates, baseline, rationale } = response.recommendation;
  return {
    summary: rationale,
    stopDate: response.recommendation.downtimeFrom,
    source: response.recommendation.stockSource,
    coverDays: response.recommendation.stockCoverDays,
    waitingForCurrentSupplier: baseline,
    candidates: candidates.slice(0, 3).map((c, index) => ({
      rank: index + 1,
      supplierId: c.supplierId,
      supplierName: c.supplierName,
      city: c.city,
      relation: c.relation,
      onTimePct: pct(c.onTimeProbability),
      expectedTotalCostTry: c.expectedTotalCostTry === null ? null : Math.round(c.expectedTotalCostTry),
      expectedDowntimeCostTry: Math.round(c.expectedDowntimeCostTry),
      flags: c.flags,
      facts: c.facts.slice(0, 3),
    })),
    link: planBLink({ ...input, excludeSupplierId: input.excludeSupplierId ?? undefined }),
  };
}

/** The signed-in supplier's own view: never another supplier's data or a buyer's internals. */
export function lookupMyPortal(data: Dataset, supplierId: string) {
  const portal = getPortal(data, supplierId);
  return {
    supplier: portal.supplier.name,
    networkScore: compactScore(portal.networkScore),
    requests: portal.requests.map((r) => ({
      company: r.companyName,
      material: r.materialName,
      qty: r.qty,
      unit: r.unit,
      neededBy: r.neededBy,
      status: r.status,
    })),
    disputes: portal.disputes.map((d) => ({ orderId: d.orderId, text: d.text, status: d.status })),
    capacity: portal.capacity.map((c) => ({
      material: c.material.name,
      weeks: c.weeks.map((w) => ({ weekStart: w.weekStart, availableQty: w.availableQty })),
    })),
    latestDeliveriesBehindScore: portal.scoreBasis.slice(0, 10).map((row) => ({
      orderId: row.orderId,
      material: row.materialName,
      promised: row.promisedDeliveryDate,
      delivered: row.deliveryDate,
      lateDays: row.lateDays,
      quantityIssue: row.quantityIssue,
      rejectedQty: row.rejectedQty,
    })),
  };
}
