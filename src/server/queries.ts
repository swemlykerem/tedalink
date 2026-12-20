import { scoringConfig } from "@/domain/config";
import { addDays, compareDates, daysBetween, mondayOf } from "@/domain/dates";
import { quoteFreight } from "@/domain/freight";
import { estimateLeadTime } from "@/domain/leadtime";
import { computeScores, computeSupplierScore } from "@/domain/scoring";
import { mean } from "@/domain/stats";
import { materialUse, planDays, stockForecast } from "@/domain/production";
import type { Dataset, IsoDate, PurchaseOrder } from "@/domain/types";
import { messages as risk } from "@/features/risk/messages";
import { formatDays } from "@/lib/format";
import type {
  BuyerRequestsResponse, DeliveriesResponse, DeliveryRow, DeliveryStatus, MaterialsResponse, OverviewResponse,
  OrderRisk, PortalResponse, ProductionResponse, SettingsResponse, StockResponse, SupplierDetailResponse, SuppliersResponse,
} from "@/lib/api-types";

/** Weeks a supplier can declare capacity for, from the next dispatch week. */
export const CAPACITY_WEEKS = 4;

export function currentCompany(data: Dataset) {
  return data.companies.find(company => company.id === data.currentCompanyId)!;
}

export function dispatchWeek(today: IsoDate) {
  return mondayOf(addDays(today, 1));
}

export function buyerTerms(data: Dataset, supplierId: string, materialId: string) {
  const matches = (row: { companyId: string; supplierId: string; materialId: string }) =>
    row.companyId === data.currentCompanyId && row.supplierId === supplierId && row.materialId === materialId;
  let latest: PurchaseOrder | undefined;
  for (const order of data.orders) {
    if (matches(order) && (!latest || order.orderDate > latest.orderDate)) latest = order;
  }
  return {
    approval: data.approvals.find(matches)?.status ?? "none" as const,
    lastUnitPriceTry: latest?.unitPriceTry ?? null,
  };
}

/** Deliveries that count for scores: a record whose dispute the buyer accepted is left out. */
export function scoredDeliveries(data: Dataset) {
  const accepted = new Set(data.disputes.filter(d => d.status === "accepted").map(d => d.orderId));
  return data.deliveries.filter(d => !accepted.has(d.orderId));
}

/** The latest dispute on each order (a newer one replaces a rejected one). */
function latestDisputes(data: Dataset) {
  return new Map(data.disputes.map(d => [d.orderId, { id: d.id, status: d.status }]));
}

function deliveryRows(data: Dataset, orders: PurchaseOrder[]): DeliveryRow[] {
  const companies = new Map(data.companies.map(c => [c.id, c.name]));
  const suppliers = new Map(data.suppliers.map(s => [s.id, s.name]));
  const materials = new Map(data.materials.map(m => [m.id, m]));
  const deliveries = new Map(data.deliveries.map(d => [d.orderId, d]));
  const disputes = latestDisputes(data);

  return orders.map(order => {
    const { id, companyId, supplierId, materialId, qty, orderDate, promisedDeliveryDate } = order;
    const material = materials.get(materialId)!;
    const delivery = deliveries.get(id);
    const deliveryDate = delivery?.deliveryDate ?? null;
    const dispatchDate = delivery?.dispatchDate ?? null;
    const lateDays = Math.max(0, daysBetween(promisedDeliveryDate, deliveryDate ?? data.today));
    let status: DeliveryStatus;
    if (deliveryDate) status = lateDays ? "delivered-late" : "delivered";
    else if (lateDays) status = "late";
    else status = dispatchDate ? "in-transit" : "preparing";

    return {
      orderId: id, companyName: companies.get(companyId)!, supplierId, supplierName: suppliers.get(supplierId)!,
      materialId, materialName: material.name, unit: material.unit, qty, orderDate, promisedDeliveryDate,
      dispatchDate, deliveryDate, status, lateDays,
      quantityIssue: [delivery?.waybillQty, delivery?.acceptedQty, delivery?.invoicedQty]
        .some(value => value !== undefined && value !== qty),
      rejectedQty: delivery?.rejectedQty ?? 0,
      dispute: disputes.get(id) ?? null,
    };
  });
}

/** One order as the supplier sees it behind its score; null when it is not this supplier's. */
export function deliveryRowFor(data: Dataset, supplierId: string, orderId: string): DeliveryRow | null {
  const order = data.orders.find(o => o.id === orderId && o.supplierId === supplierId);
  return order ? deliveryRows(data, [order])[0] : null;
}

function buyerOrders(data: Dataset) {
  return data.orders.filter(order => order.companyId === data.currentCompanyId)
    .sort((a, b) => compareDates(b.orderDate, a.orderDate));
}

export function getDeliveries(data: Dataset): DeliveriesResponse {
  return { today: data.today, rows: deliveryRows(data, buyerOrders(data)) };
}

// The assistant's waiting baseline exposes only non-negative delay. Stock also
// needs the arrival date when a delivery will arrive before stock runs out.
function forecastOrders(data: Dataset, orders: PurchaseOrder[]) {
  const buyer = currentCompany(data);
  const week = dispatchWeek(data.today);
  const materials = new Map(data.materials.map(m => [m.id, m]));
  const suppliers = new Map(data.suppliers.map(s => [s.id, s]));
  const history = Map.groupBy(orders, o => o.supplierId);
  const deliveries = new Map(data.deliveries.map(d => [d.orderId, d]));
  return (order: PurchaseOrder) => {
    const { supplierId, materialId, qty, promisedDeliveryDate } = order;
    const neededBy = [addDays(promisedDeliveryDate, 1), addDays(data.today, 3)].sort()[1];
    const pair = (item: { supplierId: string; materialId: string }) =>
      item.supplierId === supplierId && item.materialId === materialId;
    const capacity = data.capacity.filter(c => pair(c) && c.weekStart >= week);
    const first = capacity.filter(c => c.availableQty >= qty)
      .sort((a, b) => compareDates(a.weekStart, b.weekStart))[0];
    const responses = data.availabilityRequests.filter(r => pair(r) && r.companyId === buyer.id &&
      r.qty === qty && (r.neededBy === promisedDeliveryDate || r.neededBy === neededBy));
    const confirmed = responses.findLast(r => r.neededBy === neededBy && r.status === "confirmed" &&
      (r.confirmedQty ?? 0) >= qty);
    const { transitDays } = quoteFreight({
      from: suppliers.get(supplierId)!.location, to: buyer.location, material: materials.get(materialId)!, qty,
    });
    let expectedArrival: IsoDate;
    if (first) {
      expectedArrival = addDays(confirmed?.confirmedDispatchDate ?? first.weekStart, transitDays);
    } else {
      const supplierOrders = history.get(supplierId)!;
      const offer = data.supplierMaterials.find(pair);
      expectedArrival = offer ? addDays(data.today, estimateLeadTime({
        supplierId, materialId, statedPrepDays: offer.statedPrepDays, transitDays,
        orders: supplierOrders, deliveries: supplierOrders.flatMap(o => deliveries.get(o.id) ?? []),
      }).totalDaysP50) : promisedDeliveryDate;
    }
    return {
      neededBy, expectedArrival,
      shortage: capacity.some(c => c.weekStart === week && c.availableQty < qty),
      declined: responses.some(r => r.status === "declined"),
      partial: responses.some(r => r.status === "confirmed" && (r.confirmedQty ?? 0) < qty),
    };
  };
}

export function getProduction(data: Dataset): ProductionResponse {
  const { today, products, productMaterials, productionPlan } = data;
  const levels = new Map(data.stock.map(level => [level.materialId, level]));
  const uses = materialUse(data);
  const materials = data.materials.map(({ id, name, unit }) => ({ id, name, unit }))
    .sort((a, b) => a.name.localeCompare(b.name, "tr-TR"));
  const requirements = materials.flatMap(({ id: materialId }) => {
    const use = uses.get(materialId);
    if (!use) return [];
    const stock = levels.get(materialId);
    // As the window rolls forward, its final days can fall beyond the last saved date.
    const total = use.total + Math.max(0, planDays - use.daily.length) * use.average;
    return [{
      materialId, total, onHandQty: stock?.onHandQty ?? null,
      forecast: stock ? stockForecast({ today, neededBy: today, stock, use }) : null,
    }];
  });
  return { today, products, productMaterials, productionPlan, materials, requirements };
}

export function getStock(data: Dataset): StockResponse {
  const orders = buyerOrders(data);
  const forecast = forecastOrders(data, orders);
  const delivered = new Set(data.deliveries.filter(d => d.deliveryDate).map(d => d.orderId));
  const stock = new Map(data.stock.map(s => [s.materialId, s]));
  const ids = new Set([...stock.keys(), ...orders.map(o => o.materialId)]);
  const uses = materialUse(data);
  const next = new Map<string, IsoDate>();
  for (const order of orders) {
    if (delivered.has(order.id)) continue;
    const { expectedArrival } = forecast(order);
    const current = next.get(order.materialId);
    if (!current || expectedArrival < current) next.set(order.materialId, expectedArrival);
  }
  const rows = data.materials.filter(m => ids.has(m.id) || uses.has(m.id)).map(({ id: materialId, name, unit }) => {
    const level = stock.get(materialId);
    const use = uses.get(materialId);
    const forecast = stockForecast({ today: data.today, neededBy: data.today, stock: level, use });
    // Preserve null legacy fields for disabled daily use. The forecast includes plan-only cover.
    const coverDays = level?.dailyUseQty ? forecast.coverDays : null;
    return {
      materialId, name, unit, use, forecast: level ? forecast : undefined,
      onHandQty: level?.onHandQty ?? null, dailyUseQty: level?.dailyUseQty ?? null,
      updatedAt: level?.updatedAt ?? null, coverDays, nextArrival: next.get(materialId) ?? null,
      stockOutDate: coverDays === null ? null : forecast.stopDate,
    };
  });
  rows.sort((a, b) => a.name.localeCompare(b.name, "tr-TR"));
  return { today: data.today, rows: rows.filter(r => ids.has(r.materialId)),
    plannedOnly: rows.filter(r => !ids.has(r.materialId)) };
}

function onTimeRate(completed: DeliveryRow[]) {
  return completed.length ? completed.filter(row => !row.lateDays).length / completed.length : null;
}

function monthlyDeliveries(today: IsoDate, rows: DeliveryRow[]): SupplierDetailResponse["monthly"] {
  const result: SupplierDetailResponse["monthly"] = [];
  let month = today.slice(0, 7);
  for (let i = 0; i < 12; i++) {
    const completed = rows.filter(row => row.deliveryDate?.startsWith(month));
    result.unshift({
      month, deliveries: completed.length, onTimeRate: onTimeRate(completed),
      avgLateDays: completed.length ? mean(completed.map(row => row.lateDays)) : null,
    });
    month = addDays(month + "-01", -1).slice(0, 7);
  }
  return result;
}

export function getOverview(data: Dataset, aiAvailable = false): OverviewResponse {
  const { today } = data;
  const orders = buyerOrders(data);
  const rows = deliveryRows(data, orders);
  const start = addDays(today, -89);
  const recent = rows.filter(row => row.deliveryDate && row.deliveryDate >= start && row.deliveryDate <= today);
  const forecast = forecastOrders(data, orders);
  const stock = new Map(data.stock.map(s => [s.materialId, s]));
  const company = currentCompany(data);
  const risks: OrderRisk[] = [];
  const uses = materialUse(data);
  const found: { alert: OverviewResponse["alerts"][number]; blocked: boolean }[] = [];
  let atRiskValueTry = 0;
  let openOrders = 0;
  let lateOpenOrders = 0;

  for (const [index, row] of rows.entries()) {
    if (row.deliveryDate) continue;
    openOrders++;
    const { orderId, supplierId, supplierName, materialId, materialName, unit, qty, promisedDeliveryDate, status } = row;
    const { neededBy, expectedArrival, shortage, declined, partial } = forecast(orders[index]);
    const prefill = { materialId, qty, neededBy, excludeSupplierId: supplierId };
    const details = { orderId, supplierId, supplierName, materialId, materialName, unit, qty, promisedDeliveryDate, status, prefill };
    const level = stock.get(materialId);
    const { coverDays: cover, stopDate: stop, source } = stockForecast({
      stock: level, today, neededBy, use: uses.get(materialId),
    });
    // Detect a missed promise even during the replacement grace period.
    // Price waiting against the exact deadline passed to the assistant.
    const gap = daysBetween(cover === null ? promisedDeliveryDate : stop, expectedArrival);
    if (gap > 0 || shortage || declined || partial || row.lateDays) {
      const expectedDelayDays = Math.max(0, daysBetween(stop, expectedArrival));
      const reason = declined ? risk.declined : partial ? risk.partial : shortage ? risk.shortage :
        cover !== null && gap > 0 ? risk.gap(formatDays(cover), formatDays(gap)) :
        row.lateDays ? risk.late(formatDays(row.lateDays)) : risk.forecast(formatDays(gap));
      risks.push({
        ...details, reason, expectedArrival, stockCoverDays: cover, downtimeFrom: stop, source, expectedDelayDays,
        expectedDowntimeCostTry: expectedDelayDays * company.downtimeCostPerDayTry,
      });
    }

    // The existing order-value KPI counts late, capacity-short and declined orders only.
    const reasons: string[] = [];
    if (status === "late") {
      lateOpenOrders++;
      reasons.push(risk.late(formatDays(row.lateDays)));
    }
    if (shortage) reasons.push(risk.shortage);
    if (declined) reasons.push(risk.declined);
    if (!reasons.length) continue;
    atRiskValueTry += qty * orders[index].unitPriceTry;
    found.push({
      // The supplier said it cannot ship: the line will stop unless someone acts now.
      blocked: reasons.length > (status === "late" ? 1 : 0),
      alert: { ...details, reason: reasons.join(" ") },
    });
  }
  // Orders the supplier said it cannot ship come first, then late ones, earliest promise first.
  const alerts = found
    .sort((a, b) => Number(b.blocked) - Number(a.blocked) ||
      Number(b.alert.status === "late") - Number(a.alert.status === "late") ||
      compareDates(a.alert.promisedDeliveryDate, b.alert.promisedDeliveryDate))
    .map(item => item.alert);

  risks.sort((a, b) => b.expectedDowntimeCostTry - a.expectedDowntimeCostTry ||
    b.expectedDelayDays - a.expectedDelayDays || compareDates(a.promisedDeliveryDate, b.promisedDeliveryDate));
  return {
    today, company, aiAvailable, alerts, risks,
    kpis: {
      onTimeRate90d: onTimeRate(recent), openOrders, lateOpenOrders, atRiskValueTry,
      suppliersTracked: new Set(orders.map(order => order.supplierId)).size,
    },
    onTimeTrend: monthlyDeliveries(today, rows).map(({ month, deliveries, onTimeRate }) =>
      ({ month, deliveries, onTimeRate })),
  };
}

function buyerDisputes(data: Dataset) {
  const ids = new Set(data.orders.filter(o => o.companyId === data.currentCompanyId).map(o => o.id));
  return data.disputes.filter(d => ids.has(d.orderId));
}

export function getSuppliers(data: Dataset): SuppliersResponse {
  const supplierIds = data.suppliers.map(s => s.id);
  const inputs = { supplierIds, orders: data.orders, deliveries: scoredDeliveries(data) };
  const companyScores = computeScores({ ...inputs, scope: "company", companyId: data.currentCompanyId });
  const networkScores = computeScores({ ...inputs, scope: "network" });
  const own = new Set(data.orders.filter(o => o.companyId === data.currentCompanyId).map(o => o.supplierId));
  const disputes = buyerDisputes(data);
  const items: SuppliersResponse["items"] = data.suppliers.map(supplier => {
    const {
      id, name, location, categories, isSoleProprietorship, employeeRange, foundedYear,
      companyType, portalStatus, capabilities,
    } = supplier;
    const materials = data.supplierMaterials.filter(sm => sm.supplierId === id).map(sm => {
      const material = data.materials.find(m => m.id === sm.materialId)!;
      return { id: material.id, name: material.name };
    });
    return {
      id, name, city: location.city, categories, isSoleProprietorship, materials,
      employeeRange, foundedYear, companyType, portalStatus, capabilities, certificates: supplier.certificates,
      relation: own.has(id) ? "own" : "network",
      companyScore: own.has(id) ? companyScores.get(id)! : null,
      networkScore: networkScores.get(id)!,
      openDisputes: disputes.filter(d => d.supplierId === id && d.status === "open").length,
    };
  });
  items.sort((a, b) => Number(b.relation === "own") - Number(a.relation === "own") ||
    a.name.localeCompare(b.name, "tr-TR"));
  return { items };
}

function findSupplier(data: Dataset, supplierId: string) {
  const supplier = data.suppliers.find(s => s.id === supplierId);
  if (!supplier) throw new Error("Tedarikçi bulunamadı.");
  return supplier;
}

export function getSupplierDetail(data: Dataset, supplierId: string): SupplierDetailResponse {
  const supplier = findSupplier(data, supplierId);
  const rows = deliveryRows(data, buyerOrders(data).filter(o => o.supplierId === supplierId));
  const inputs = { supplierId, orders: data.orders, deliveries: scoredDeliveries(data) };
  const materials = data.supplierMaterials.filter(sm => sm.supplierId === supplierId)
    .map(({ materialId, statedPrepDays }) => ({
      material: data.materials.find(m => m.id === materialId)!,
      statedPrepDays, ...buyerTerms(data, supplierId, materialId),
      capacity: data.capacity.filter(c => c.supplierId === supplierId && c.materialId === materialId)
        .sort((a, b) => compareDates(a.weekStart, b.weekStart)),
    }));
  return {
    supplier, relation: rows.length ? "own" : "network",
    companyScore: rows.length
      ? computeSupplierScore({ ...inputs, scope: "company", companyId: data.currentCompanyId }) : null,
    networkScore: computeSupplierScore({ ...inputs, scope: "network" }),
    materials, monthly: monthlyDeliveries(data.today, rows), recentDeliveries: rows.slice(0, 20),
    disputes: buyerDisputes(data).filter(d => d.supplierId === supplierId),
  };
}

export function getMaterials(data: Dataset): MaterialsResponse {
  const delivered = new Set(data.deliveries.filter(d => d.deliveryDate).map(d => d.orderId));
  const summaries = data.materials.map(material => {
    const offering = new Set(data.supplierMaterials.filter(sm => sm.materialId === material.id).map(sm => sm.supplierId));
    const mine = data.orders.filter(o => o.companyId === data.currentCompanyId && o.materialId === material.id);
    const ownSuppliers = new Set(mine.map(o => o.supplierId).filter(id => offering.has(id)));
    const latest = mine.reduce<PurchaseOrder | null>((a, o) => (!a || o.orderDate > a.orderDate ? o : a), null);
    const quantities = mine.map(o => o.qty).sort((a, b) => a - b);
    return {
      materialId: material.id,
      suppliers: offering.size,
      ownSuppliers: ownSuppliers.size,
      lastUnitPriceTry: latest?.unitPriceTry ?? null,
      typicalQty: quantities.length ? quantities[Math.floor((quantities.length - 1) / 2)] : null,
      openOrders: mine.filter(o => !delivered.has(o.id)).length,
    };
  });
  return { today: data.today, materials: data.materials, summaries };
}

export function getBuyerRequests(data: Dataset): BuyerRequestsResponse {
  const requests = data.availabilityRequests
    .filter(r => r.companyId === data.currentCompanyId)
    .map((request, index) => ({ request, index }))
    // Newest first; among the same day, the one created later first.
    .sort((a, b) => compareDates(b.request.createdAt, a.request.createdAt) || b.index - a.index)
    .map(({ request }) => {
      const supplier = findSupplier(data, request.supplierId);
      const material = data.materials.find(m => m.id === request.materialId)!;
      return {
        ...request, supplierName: supplier.name, city: supplier.location.city,
        materialName: material.name, unit: material.unit,
      };
    });
  return { today: data.today, requests };
}

export function getPortal(data: Dataset, supplierId = "s-inegol-ambalaj"): PortalResponse {
  const supplier = findSupplier(data, supplierId);
  const requests = data.availabilityRequests.filter(r => r.supplierId === supplierId)
    .reverse().sort((a, b) => compareDates(b.createdAt, a.createdAt))
    .map(request => {
      const material = data.materials.find(m => m.id === request.materialId)!;
      return {
        ...request, materialName: material.name, unit: material.unit,
        companyName: data.companies.find(c => c.id === request.companyId)!.name,
      };
    });
  const orders = data.orders.filter(o => o.supplierId === supplierId);
  const scoreBasis = deliveryRows(data, orders).filter(row => row.deliveryDate)
    .sort((a, b) => compareDates(b.deliveryDate!, a.deliveryDate!)).slice(0, 50);
  const firstWeek = dispatchWeek(data.today);
  const weeks = Array.from({ length: CAPACITY_WEEKS }, (_, i) => addDays(firstWeek, 7 * i));
  const capacity = data.supplierMaterials.filter(sm => sm.supplierId === supplierId).map(sm => {
    const material = data.materials.find(m => m.id === sm.materialId)!;
    return {
      material: { id: material.id, name: material.name, unit: material.unit },
      weeks: weeks.map(weekStart => {
        const entry = data.capacity.find(c =>
          c.supplierId === supplierId && c.materialId === sm.materialId && c.weekStart === weekStart);
        return {
          weekStart,
          availableQty: entry?.availableQty ?? null,
          source: entry?.source ?? null,
          updatedAt: entry?.updatedAt ?? null,
        };
      }),
    };
  });
  return {
    today: data.today, supplier, requests, scoreBasis, capacity,
    options: data.suppliers.map(({ id, name }) => ({ id, name })),
    networkScore: computeSupplierScore({ supplierId, orders, deliveries: scoredDeliveries(data), scope: "network" }),
    disputes: data.disputes.filter(d => d.supplierId === supplierId),
  };
}

export function getSettings(data: Dataset, aiAvailable: boolean, spentUsd: number, capUsd: number): SettingsResponse {
  return {
    company: currentCompany(data), aiAvailable, aiSpentUsd: spentUsd, aiCapUsd: capUsd,
    networkMinBuyers: scoringConfig.networkMinBuyers,
  };
}
