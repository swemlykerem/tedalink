import { and, between, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { addDays } from "@/domain/dates";
import { planDays } from "@/domain/production";
import { scoringConfig } from "@/domain/config";
import { declineReasons } from "@/features/requests/replies";
import { timeline, type StageEvent, type TrackedOrder } from "@/features/deliveries/stages";
import type { AvailabilityRequest, Dataset, Delivery, PurchaseOrder, Supplier } from "@/domain/types";
import type { SessionOrganization } from "@/lib/session-types";
import { database, type Database } from "./client";
import { readDispute } from "./dispute";
import * as t from "./schema";

export type Scope = Pick<SessionOrganization, "companyId" | "supplierId" | "isDemo"> & {
  organizationId: string;
  userId: string;
  today: string;
};

export function todayInIstanbul() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul" }).format(new Date());
}

// Unlike the scoring snapshot, tracking never crosses the order's two parties.
export function trackingScope(scope: Scope) {
  return and(
    scope.supplierId ? eq(t.orders.supplierId, scope.supplierId) : eq(t.orders.companyId, scope.companyId!),
    eq(t.organization.isDemo, scope.isDemo),
  );
}

export async function trackedOrders(db: Database, scope: Scope, orderId?: string) {
  const rows = await db.select({
    orderId: t.orders.id, orderDate: t.orders.orderDate, promisedDeliveryDate: t.orders.promisedDeliveryDate,
    supplierId: t.orders.supplierId, supplierName: t.suppliers.name, companyName: t.companies.name,
    materialName: t.materials.name, qty: t.orders.qty, unit: t.materials.unit, isSample: t.orders.isSample,
    dispatchDate: t.deliveries.dispatchDate, deliveryDate: t.deliveries.deliveryDate,
    priorDispatchDate: t.deliveries.priorDispatchDate,
    stage: t.orderStages.stage, at: t.orderStages.at, note: t.orderStages.note,
  }).from(t.orders)
    .innerJoin(t.companies, eq(t.orders.companyId, t.companies.id))
    .innerJoin(t.organization, eq(t.companies.organizationId, t.organization.id))
    .innerJoin(t.suppliers, eq(t.orders.supplierId, t.suppliers.id))
    .innerJoin(t.materials, and(eq(t.orders.materialId, t.materials.id), visibleMaterials(db, scope)))
    .leftJoin(t.deliveries, eq(t.orders.id, t.deliveries.orderId))
    .leftJoin(t.orderStages, and(eq(t.orders.id, t.orderStages.orderId), eq(t.orders.supplierId, t.orderStages.supplierId)))
    .where(and(trackingScope(scope), orderId !== undefined ? eq(t.orders.id, orderId)
      : scope.supplierId ? isNull(t.deliveries.deliveryDate)
      : or(isNull(t.deliveries.deliveryDate), isNotNull(t.orderStages.sequence))))
    .orderBy(t.orders.promisedDeliveryDate, t.orders.id, t.orderStages.sequence);
  const orders = new Map<string, TrackedOrder & { priorDispatchDate: string | null }>();
  for (const { stage, at, note, ...row } of rows) {
    const order = orders.get(row.orderId) ?? { ...row, history: [] as StageEvent[] };
    if (stage && at) order.history.push({ orderId: row.orderId, stage, at: at.toISOString(), ...(note && { note }) });
    orders.set(row.orderId, order);
  }
  return Array.from(orders.values(), ({ priorDispatchDate, ...order }) => ({
    ...order, history: timeline(order, order.history, priorDispatchDate),
  }));
}

// SQL NULL represents an absent optional field in the domain.
function optionalFields<T>(row: object): T {
  return Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null)) as T;
}

export function requestRecord({ sequence, ...row }: typeof t.availabilityRequests.$inferSelect) {
  void sequence;
  return optionalFields<AvailabilityRequest>(row);
}

// Lead time can fall back from one material to all of a supplier's orders.
// Protect each material before that fallback, while keeping delivery dates
// and quantities available to the network scoring function.
function protectDispatchHistory(data: Dataset) {
  const orders = new Map(data.orders.map(order => [order.id, order]));
  const excluded = new Set(data.disputes.filter(d => d.status === "accepted").map(d => d.orderId));
  const buyers = new Map<string, Set<string>>();
  const key = (order: Dataset["orders"][number]) => JSON.stringify([order.supplierId, order.materialId]);
  for (const delivery of data.deliveries) {
    if (!delivery.deliveryDate || !delivery.dispatchDate || excluded.has(delivery.orderId)) continue;
    const order = orders.get(delivery.orderId)!;
    const group = key(order);
    if (!buyers.has(group)) buyers.set(group, new Set());
    buyers.get(group)!.add(order.companyId);
  }
  for (const delivery of data.deliveries) {
    const order = orders.get(delivery.orderId)!;
    if (order.companyId !== data.currentCompanyId &&
      (buyers.get(key(order))?.size ?? 0) < scoringConfig.networkMinBuyers) delete delivery.dispatchDate;
  }
}

export function visibleMaterials(db: Database, scope: Scope) {
  const shared = and(isNull(t.materials.companyId), eq(t.materials.isDemo, scope.isDemo));
  if (!scope.supplierId) return or(shared, eq(t.materials.companyId, scope.companyId!));

  // Only an order from the owner grants the addressed supplier access to a private material.
  const addressed = db.select({ id: t.orders.materialId }).from(t.orders)
    .innerJoin(t.materials, and(eq(t.orders.materialId, t.materials.id), eq(t.orders.companyId, t.materials.companyId)))
    .innerJoin(t.companies, eq(t.orders.companyId, t.companies.id))
    .innerJoin(t.organization, eq(t.companies.organizationId, t.organization.id))
    .where(and(eq(t.orders.supplierId, scope.supplierId), eq(t.organization.isDemo, scope.isDemo)));
  return or(shared, inArray(t.materials.id, addressed));
}

// Unregistered suppliers are private to buyers that already work with them.
// Registered suppliers with a listing participate in their own network.
export function visibleSuppliers(db: Database, scope: Scope) {
  if (scope.supplierId) return eq(t.suppliers.id, scope.supplierId);
  const companyId = scope.companyId!;
  const own = or(
    inArray(t.suppliers.id, db.select({ id: t.orders.supplierId }).from(t.orders).where(eq(t.orders.companyId, companyId))),
    inArray(t.suppliers.id, db.select({ id: t.approvals.supplierId }).from(t.approvals).where(eq(t.approvals.companyId, companyId))),
  );
  const network = db.select({ id: t.organization.id }).from(t.organization).where(eq(t.organization.isDemo, scope.isDemo));
  const listed = db.select({ id: t.supplierMaterials.supplierId }).from(t.supplierMaterials)
    .innerJoin(t.materials, eq(t.materials.id, t.supplierMaterials.materialId))
    .where(visibleMaterials(db, scope));
  return or(
    and(inArray(t.suppliers.organizationId, network), or(own, inArray(t.suppliers.id, listed))),
    !scope.isDemo ? and(isNull(t.suppliers.organizationId), own) : undefined,
  );
}

export async function loadDataset(scope: Scope): Promise<Dataset> {
  const db = await database();
  return db.transaction(async tx => {
    const { today, companyId, supplierId, isDemo } = scope;
    const currentCompanyId = companyId ?? "";
    const materials = await tx.query.materials.findMany({
      where: visibleMaterials(tx, scope), columns: { isDemo: false, companyId: false }, orderBy: t.materials.id,
    });
    const materialIds = materials.map(m => m.id);
    const stock = companyId && !supplierId ? await tx.query.materialStock.findMany({
      where: and(eq(t.materialStock.companyId, companyId), inArray(t.materialStock.materialId, materialIds)),
      columns: { companyId: false }, orderBy: t.materialStock.materialId,
    }) : [];
    const products = companyId && !supplierId ? await tx.query.products.findMany({
      where: eq(t.products.companyId, companyId), orderBy: [t.products.createdAt, t.products.name],
    }) : [];
    const productIds = products.map(p => p.id);
    const productMaterials = products.length ? await tx.query.productMaterials.findMany({
      where: and(inArray(t.productMaterials.productId, productIds), inArray(t.productMaterials.materialId, materialIds)),
      orderBy: [t.productMaterials.productId, t.productMaterials.materialId],
    }) : [];
    const productionPlan = products.length ? await tx.query.productionPlan.findMany({
      where: and(eq(t.productionPlan.companyId, currentCompanyId),
        between(t.productionPlan.date, today, addDays(today, planDays - 1))),
      orderBy: [t.productionPlan.productId, t.productionPlan.date],
    }) : [];
    const suppliers = await tx.query.suppliers.findMany({
      where: visibleSuppliers(tx, scope), columns: { organizationId: false }, orderBy: t.suppliers.id,
    });
    const supplierIds = suppliers.map(s => s.id);
    const buyers = tx.select({ id: t.companies.id }).from(t.companies)
      .innerJoin(t.organization, eq(t.companies.organizationId, t.organization.id))
      .where(eq(t.organization.isDemo, isDemo));
    // ERP imports stay out of other buyers' network history even on a shared catalogue item.
    const orderFilter = and(
      eq(t.orders.isSample, false),
      inArray(t.orders.companyId, buyers), inArray(t.orders.supplierId, supplierIds),
      inArray(t.orders.materialId, materialIds),
      supplierId ? undefined : or(eq(t.orders.companyId, currentCompanyId), isNull(t.orders.externalRef)),
    );
    const orderIds = tx.select({ id: t.orders.id }).from(t.orders).where(orderFilter);
    const orders = await tx.query.orders.findMany({
      where: orderFilter, columns: { isSample: false }, orderBy: [t.orders.orderDate, t.orders.id],
    });
    const deliveries = await tx.query.deliveries.findMany({ where: inArray(t.deliveries.orderId, orderIds) });
    const disputes = await tx.query.disputes.findMany({
      where: inArray(t.disputes.orderId, orderIds), columns: { sequence: false }, orderBy: t.disputes.sequence,
    });
    const requests = await tx.query.availabilityRequests.findMany({
      where: and(inArray(t.availabilityRequests.materialId, materialIds), supplierId
        ? and(eq(t.availabilityRequests.supplierId, supplierId), inArray(t.availabilityRequests.companyId, buyers))
        : eq(t.availabilityRequests.companyId, currentCompanyId)),
      orderBy: t.availabilityRequests.sequence,
    });
    // Only read reasons for visible declines. A demo reset reuses IDs but not sequences.
    const declined = requests.filter(r => r.status === "declined").map(r => r.id);
    const reasons = new Map<number, string>();
    if (declined.length) {
      const entries = await tx.query.auditLog.findMany({
        where: and(eq(t.auditLog.entity, "availability_request"), eq(t.auditLog.action, "declined"),
          inArray(t.auditLog.entityId, declined)),
        columns: { detail: true },
      });
      for (const { detail } of entries) {
        const { sequence, reason } = detail as Record<string, unknown>;
        const choice = declineReasons.find(value => value === reason);
        if (typeof sequence === "number" && choice) reasons.set(sequence, choice);
      }
    }
    const companyIds = supplierId
      ? [...new Set([...orders, ...requests].map(row => row.companyId))]
      : [currentCompanyId];
    const companies = await tx.query.companies.findMany({
      where: inArray(t.companies.id, companyIds), columns: { organizationId: false }, orderBy: t.companies.id,
    });
    const supplierMaterials = await tx.query.supplierMaterials.findMany({
      where: and(inArray(t.supplierMaterials.supplierId, supplierIds),
        inArray(t.supplierMaterials.materialId, materialIds)),
    });
    const approvals = await tx.query.approvals.findMany({
      where: and(eq(t.approvals.companyId, currentCompanyId), inArray(t.approvals.materialId, materialIds)),
    });
    const capacity = await tx.query.capacity.findMany({
      where: and(
        inArray(t.capacity.supplierId, supplierIds), inArray(t.capacity.materialId, materialIds),
        supplierId ? undefined : or(
          isNull(t.capacity.confirmedForCompanyId), eq(t.capacity.confirmedForCompanyId, currentCompanyId),
        ),
      ),
      columns: { confirmedForCompanyId: false },
    });

    // The score needs cross-buyer dates, quantities and accepted exclusions.
    // Keep buyer identities out of alias expansion and private terms out of the snapshot.
    const ownIds = new Set(orders.filter(o => o.companyId === companyId).map(o => o.id));
    const linked = new Map(orders.flatMap(o => o.requestId && ownIds.has(o.id) ? [[o.requestId, o] as const] : []));
    const data: Dataset = {
      today, currentCompanyId,
      suppliers: suppliers.map(row => {
        const supplier = optionalFields<Supplier>(row);
        return {
        ...supplier,
        capabilities: supplier.capabilities ?? [],
        certificates: supplier.certificates ?? [],
        };
      }),
      materials: materials.map(row => optionalFields<Dataset["materials"][number]>(row)),
      stock, products, productMaterials, productionPlan, supplierMaterials, approvals, capacity,
      companies: supplierId ? companies.map(c => ({ ...c, downtimeCostPerDayTry: 0 })) : companies,
      orders: orders.map(({ externalRef, requestId, ...order }): PurchaseOrder => {
        void requestId; // Only the buyer's request carries the link, never network history.
        if (!ownIds.has(order.id)) return { ...order, unitPriceTry: 0 };
        return externalRef === null ? order : { ...order, externalRef };
      }),
      // Lead times include open dispatches. Keep floor updates out of the
      // historical sample until receipt, including corrections to existing dates.
      deliveries: deliveries.map(({ dispatchTracked, priorDispatchDate, ...d }) => optionalFields<Delivery>({
        ...d, dispatchDate: dispatchTracked && !d.deliveryDate ? priorDispatchDate : d.dispatchDate,
      })),
      availabilityRequests: requests.map(row => {
        const reason = reasons.get(row.sequence);
        const order = linked.get(row.id);
        // Only prefill example accounts. Never expose an ERP import or another buyer's price.
        const latest = isDemo && supplierId && row.status === "pending" && orders.findLast(o =>
          o.companyId === row.companyId && o.supplierId === supplierId && o.materialId === row.materialId && !o.externalRef);
        return { ...requestRecord(row), ...(reason && { reason }),
          ...(order && { orderId: order.id, expectedArrival: order.promisedDeliveryDate }),
          ...(latest && { lastUnitPriceTry: latest.unitPriceTry }) };
      }),
      disputes: disputes.flatMap(d => supplierId || ownIds.has(d.orderId) ? [readDispute(d)]
        : d.status === "accepted" ? [{ ...d, text: "" }] : []),
    };
    // Preserve the frozen synthetic demonstration. Real buyer estimates use
    // other companies' history only above the anonymity threshold.
    if (!isDemo && companyId) protectDispatchHistory(data);
    return data;
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
