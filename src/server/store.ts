import { and, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { addDays, mondayOf } from "@/domain/dates";
import { planDates } from "@/domain/production";
import { validPrice, type ReplyDetails } from "@/features/requests/replies";
import type { ProductInput } from "@/lib/api-types";
import type {
  AvailabilityRequest, CapacityEntry, Dispute, DisputeStatus, IsoDate, ProductionEntry, StockLevel,
} from "@/domain/types";
import { database, type Database } from "./db/client";
import { rejectionText } from "./db/dispute";
import { requestRecord, visibleMaterials, visibleSuppliers, type Scope } from "./db/dataset";
import * as t from "./db/schema";
import { seedDemo } from "./db/seed";

export async function audit(tx: Database, actor: Pick<Scope, "organizationId" | "userId">,
  action: string, entity: string, entityId: string, detail: Record<string, unknown> = {}) {
  const { organizationId, userId } = actor;
  await tx.insert(t.auditLog).values({ organizationId, userId, action, entity, entityId, detail });
}

function checkQuantity(qty: number | undefined): asserts qty is number {
  if (qty === undefined || !Number.isFinite(qty) || qty <= 0) {
    throw new Error("Miktar sıfırdan büyük olmalı.");
  }
}

function checkDate(date: IsoDate | undefined, today: IsoDate): asserts date is IsoDate {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || date < today || addDays(date, 0) !== date) {
    throw new Error("Bugünü veya daha sonraki geçerli bir tarihi seçin.");
  }
}

async function checkOffering(tx: Database, scope: Scope, supplierId: string, materialId: string) {
  const supplier = await tx.query.suppliers.findFirst({
    where: and(eq(t.suppliers.id, supplierId), visibleSuppliers(tx, scope)),
  });
  if (!supplier) throw new Error("Tedarikçi bulunamadı.");
  const material = await tx.query.materials.findFirst({
    where: and(eq(t.materials.id, materialId), visibleMaterials(tx, scope)),
  });
  if (!material) throw new Error("Malzeme bulunamadı.");
  const offer = await tx.query.supplierMaterials.findFirst({
    where: and(eq(t.supplierMaterials.supplierId, supplierId), eq(t.supplierMaterials.materialId, materialId)),
  });
  if (!offer) throw new Error("Tedarikçi bu malzemeyi sağlamıyor.");
}

type RequestInput = Pick<AvailabilityRequest, "supplierId" | "materialId" | "qty" | "neededBy">;

export async function createAvailabilityRequest(scope: Scope, input: RequestInput) {
  if (!input) throw new Error("Talep bilgileri eksik.");
  const { supplierId, materialId, qty, neededBy } = input;
  const { companyId, today } = scope;
  if (!companyId) throw new Error("Firma bulunamadı.");
  checkQuantity(qty);
  checkDate(neededBy, today);
  return (await database()).transaction(async tx => {
    await checkOffering(tx, scope, supplierId, materialId);
    const request: AvailabilityRequest = {
      id: crypto.randomUUID(), companyId, supplierId, materialId, qty, neededBy,
      status: "pending", createdAt: today,
    };
    await tx.insert(t.availabilityRequests).values(request);
    await audit(tx, scope, "create", "availability_request", request.id);
    return request;
  });
}

interface AvailabilityResponse extends ReplyDetails {
  status: "confirmed" | "declined";
  confirmedQty?: number;
  confirmedDispatchDate?: IsoDate;
}

async function writeCapacity(tx: Database, scope: Scope, entry: CapacityEntry, confirmedForCompanyId: string | null = null) {
  const { supplierId, materialId, weekStart, availableQty, source, updatedAt } = entry;
  await tx.insert(t.capacity).values({ ...entry, confirmedForCompanyId }).onConflictDoUpdate({
    target: [t.capacity.supplierId, t.capacity.materialId, t.capacity.weekStart],
    set: { availableQty, source, updatedAt, confirmedForCompanyId },
  });
  await audit(tx, scope, "upsert", "capacity", supplierId, { materialId, weekStart, source, availableQty });
  return entry;
}

export async function respondToAvailabilityRequest(scope: Scope, id: string, response: AvailabilityResponse) {
  const { supplierId, today } = scope;
  if (!supplierId) throw new Error("Talep bulunamadı.");
  const table = t.availabilityRequests;
  return (await database()).transaction(async tx => {
    const where = and(eq(table.id, id), eq(table.supplierId, supplierId));
    const [request] = await tx.select().from(table).where(where).for("update");
    if (!request) throw new Error("Talep bulunamadı.");
    if (request.status !== "pending") throw new Error("Bu talep zaten yanıtlandı.");
    const changes: Partial<AvailabilityRequest> = { respondedAt: today, status: response?.status };
    if (response?.status === "confirmed") {
      const { confirmedQty, confirmedDispatchDate, unitPriceTry } = response;
      checkQuantity(confirmedQty);
      if (confirmedQty > request.qty) throw new Error("Talep miktarını aşamazsın.");
      if (!validPrice(unitPriceTry)) throw new Error("Birim fiyat sıfırdan büyük ve en fazla iki ondalık basamaklı olmalı.");
      checkDate(confirmedDispatchDate, today);
      await writeCapacity(tx, scope, {
        supplierId, materialId: request.materialId, weekStart: mondayOf(confirmedDispatchDate),
        availableQty: confirmedQty, source: "supplier-confirmed", updatedAt: today,
      }, request.companyId);
      Object.assign(changes, { confirmedQty, confirmedDispatchDate, unitPriceTry });
    } else if (response?.status !== "declined") {
      throw new Error("Talep yanıtı geçersiz.");
    }
    const [updated] = await tx.update(table).set(changes).where(where).returning();
    const reason = response.status === "declined" ? response.reason : undefined;
    await audit(tx, scope, response.status, "availability_request", id,
      reason ? { reason, sequence: request.sequence } : {});
    return { ...requestRecord(updated), ...(reason && { reason }) };
  });
}

async function checkDispute(tx: Database, orderId: string) {
  const active = await tx.query.disputes.findFirst({
    where: and(eq(t.disputes.orderId, orderId), ne(t.disputes.status, "rejected")),
  });
  if (active) throw new Error("Bu kayıt için zaten bir itiraz var.");
}

export async function createDispute(scope: Scope, input: Pick<Dispute, "orderId" | "text">) {
  if (!input) throw new Error("İtiraz bilgileri eksik.");
  const { supplierId, today } = scope;
  if (!supplierId) throw new Error("Tedarikçi bulunamadı.");
  const { orderId, text } = input;
  if (typeof text !== "string" || !text.trim()) throw new Error("İtiraz açıklaması gerekli.");
  return (await database()).transaction(async tx => {
    // Serialize objections on the order even when it has no dispute yet.
    const [order] = await tx.select({ id: t.orders.id }).from(t.orders)
      .innerJoin(t.deliveries, eq(t.deliveries.orderId, t.orders.id))
      .innerJoin(t.companies, eq(t.companies.id, t.orders.companyId))
      .innerJoin(t.organization, eq(t.organization.id, t.companies.organizationId))
      .where(and(eq(t.orders.id, orderId), eq(t.orders.supplierId, supplierId),
        eq(t.organization.isDemo, scope.isDemo), isNotNull(t.deliveries.deliveryDate)))
      .for("update", { of: t.orders });
    if (!order) throw new Error("Sipariş bulunamadı.");
    await checkDispute(tx, orderId);
    const dispute: Dispute = {
      id: crypto.randomUUID(), supplierId, orderId, text: text.trim(), status: "open", createdAt: today,
    };
    await tx.insert(t.disputes).values(dispute);
    await audit(tx, scope, "create", "dispute", dispute.id, { orderId });
    return dispute;
  });
}

export async function setDisputeStatus(scope: Scope, id: string, status: DisputeStatus, reason?: string) {
  if (status !== "accepted" && status !== "rejected") {
    throw new Error("İtiraz durumu geçersiz.");
  }
  return (await database()).transaction(async tx => {
    const [row] = await tx.select({ dispute: t.disputes }).from(t.disputes)
      .innerJoin(t.orders, eq(t.orders.id, t.disputes.orderId))
      .where(and(eq(t.disputes.id, id), eq(t.orders.companyId, scope.companyId ?? ""))).for("update");
    if (!row) throw new Error("İtiraz bulunamadı.");
    if (row.dispute.status !== "open") throw new Error("Bu itiraz zaten sonuçlandı.");
    const { orderId, supplierId, text, createdAt } = row.dispute;
    const reply = status === "rejected" ? reason?.trim() || undefined : undefined;
    await tx.update(t.disputes).set({
      status, text: status === "rejected" ? rejectionText(text, reply) : text,
    }).where(eq(t.disputes.id, id));
    await audit(tx, scope, status, "dispute", id);
    return { id, orderId, supplierId, text, status, createdAt, reason: reply };
  });
}

export async function declareCapacity(scope: Scope, input: Pick<CapacityEntry, "materialId" | "weekStart" | "availableQty">) {
  if (!input) throw new Error("Kapasite bilgileri eksik.");
  const { supplierId, today } = scope;
  if (!supplierId) throw new Error("Tedarikçi bulunamadı.");
  const { materialId, weekStart, availableQty } = input;
  if (typeof weekStart !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)
    || addDays(weekStart, 0) !== weekStart || mondayOf(weekStart) !== weekStart
    || weekStart < mondayOf(addDays(today, 1))) {
    throw new Error("Hafta, gelecek sevk haftasından itibaren bir pazartesi olmalı.");
  }
  if (!Number.isInteger(availableQty) || availableQty < 0) {
    throw new Error("Kapasite sıfır veya pozitif bir tam sayı olmalı.");
  }
  return (await database()).transaction(async tx => {
    await checkOffering(tx, scope, supplierId, materialId);
    return writeCapacity(tx, scope, {
      supplierId, materialId, weekStart, availableQty, source: "supplier-declared", updatedAt: today,
    });
  });
}

export async function setStock(scope: Scope, rows: Omit<StockLevel, "updatedAt">[]) {
  const { companyId, organizationId, userId, today } = scope;
  if (!companyId || scope.supplierId) throw new Error("Stok güncelleme yetkiniz yok.");
  await (await database()).transaction(async tx => {
    const [member] = await tx.select({ role: t.member.role }).from(t.member)
      .innerJoin(t.companies, eq(t.companies.organizationId, t.member.organizationId))
      .innerJoin(t.organization, eq(t.organization.id, t.member.organizationId))
      .where(and(eq(t.member.organizationId, organizationId), eq(t.member.userId, userId),
        eq(t.organization.kind, "buyer"), eq(t.organization.isDemo, scope.isDemo),
        eq(t.companies.id, companyId), inArray(t.member.role, ["owner", "admin", "manager", "member"])));
    if (!member) throw new Error("Stok güncelleme yetkiniz yok.");

    const levels = new Map<string, StockLevel>();
    for (const { materialId, onHandQty, dailyUseQty } of rows) {
      if (!Number.isFinite(onHandQty) || onHandQty < 0 || !Number.isFinite(dailyUseQty) || dailyUseQty < 0) {
        throw new Error("Stok ve günlük kullanım sıfır veya pozitif bir sayı olmalı.");
      }
      levels.set(materialId, { materialId, onHandQty, dailyUseQty, updatedAt: today });
    }
    const visible = await tx.select({ id: t.materials.id }).from(t.materials)
      .where(and(visibleMaterials(tx, scope), inArray(t.materials.id, [...levels.keys()])));
    if (visible.length !== levels.size) throw new Error("Malzeme bulunamadı.");

    if (levels.size) {
      await tx.insert(t.materialStock).values([...levels.values()].map(row => ({ ...row, companyId })))
        .onConflictDoUpdate({
          target: [t.materialStock.companyId, t.materialStock.materialId],
          set: { onHandQty: sql`excluded.on_hand_qty`, dailyUseQty: sql`excluded.daily_use_qty`, updatedAt: today },
        });
    }
    await audit(tx, scope, "upsert", "material_stock", companyId, { count: levels.size });
  });
}

// Serialize both kinds of replacements on the buyer, even before its first product exists.
async function productionWrite(scope: Scope, save: (tx: Database, companyId: string, ids: Set<string>) => Promise<void>) {
  const { companyId, organizationId, userId } = scope;
  if (!companyId || scope.supplierId) throw new Error("Üretim planını değiştirme yetkin yok.");
  await (await database()).transaction(async tx => {
    const [buyer] = await tx.select({ id: t.companies.id }).from(t.companies)
      .innerJoin(t.member, eq(t.member.organizationId, t.companies.organizationId))
      .innerJoin(t.organization, eq(t.organization.id, t.member.organizationId))
      .where(and(eq(t.companies.id, companyId), eq(t.member.organizationId, organizationId),
        eq(t.member.userId, userId), eq(t.organization.kind, "buyer"), eq(t.organization.isDemo, scope.isDemo),
        inArray(t.member.role, ["owner", "admin", "manager", "member"]))).for("update");
    if (!buyer) throw new Error("Üretim planını değiştirme yetkin yok.");
    const existing = await tx.select({ id: t.products.id }).from(t.products).where(eq(t.products.companyId, companyId));
    await save(tx, companyId, new Set(existing.map(p => p.id)));
  });
}

export function setProducts(scope: Scope, products: ProductInput[]) {
  return productionWrite(scope, async (tx, companyId, ids) => {
    const materialIds = new Set(products.flatMap(p => p.materials.map(m => m.materialId)));
    const visible = await tx.select({ id: t.materials.id }).from(t.materials)
      .where(and(visibleMaterials(tx, scope), inArray(t.materials.id, [...materialIds])));
    if (visible.length !== materialIds.size) throw new Error("Malzeme bulunamadı.");

    const recipes: (typeof t.productMaterials.$inferInsert)[] = [];
    await tx.delete(t.productMaterials).where(inArray(t.productMaterials.productId, [...ids]));
    for (const { id, name, unit, materials } of products) {
      const productId = id ?? crypto.randomUUID();
      if (id) {
        if (!ids.delete(id)) throw new Error("Ürün bulunamadı.");
        await tx.update(t.products).set({ name, unit }).where(eq(t.products.id, id));
      } else {
        await tx.insert(t.products).values({ id: productId, companyId, name, unit, createdAt: scope.today });
      }
      for (const { materialId, qtyPerUnit } of materials) {
        checkQuantity(qtyPerUnit);
        recipes.push({ productId, materialId, qtyPerUnit });
      }
    }
    // Only omitted products lose their plan. Renames and recipe edits keep the grid intact.
    await tx.delete(t.products).where(inArray(t.products.id, [...ids]));
    if (recipes.length) await tx.insert(t.productMaterials).values(recipes);
    await audit(tx, scope, "replace", "products", companyId, { count: products.length });
  });
}

export function setProductionPlan(scope: Scope, plan: Omit<ProductionEntry, "companyId">[]) {
  return productionWrite(scope, async (tx, companyId, ids) => {
    const dates = planDates(scope.today);
    const entries = new Map<string, Map<string, number>>();
    for (const { productId, date, qty } of plan) {
      if (!ids.has(productId)) throw new Error("Ürün bulunamadı.");
      const row = entries.get(productId) ?? new Map<string, number>();
      if (!dates.includes(date) || row.has(date) || !Number.isFinite(qty) || qty < 0) {
        throw new Error("Plan tarihini ve miktarını kontrol et.");
      }
      row.set(date, qty);
      entries.set(productId, row);
    }
    await tx.delete(t.productionPlan).where(and(eq(t.productionPlan.companyId, companyId),
      inArray(t.productionPlan.date, dates)));
    // Persist trailing empty days too, so the average covers the entire saved horizon.
    const rows = [...entries].flatMap(([productId, row]) =>
      dates.map(date => ({ companyId, productId, date, qty: row.get(date) ?? 0 })));
    if (rows.length) await tx.insert(t.productionPlan).values(rows);
    await audit(tx, scope, "replace", "production_plan", companyId, { count: rows.length });
  });
}

export async function setDowntimeCost(scope: Scope, tryPerDay: number) {
  if (!Number.isFinite(tryPerDay) || tryPerDay <= 0) {
    throw new Error("Günlük duruş maliyeti sıfırdan büyük olmalı.");
  }
  return (await database()).transaction(async tx => {
    const [company] = await tx.update(t.companies).set({ downtimeCostPerDayTry: tryPerDay })
      .where(and(eq(t.companies.id, scope.companyId ?? ""), eq(t.companies.organizationId, scope.organizationId)))
      .returning();
    if (!company) throw new Error("Firma bulunamadı.");
    await audit(tx, scope, "update", "company", company.id, { downtimeCostPerDayTry: tryPerDay });
    const { id, name, sector, location, downtimeCostPerDayTry } = company;
    return { id, name, sector, location, downtimeCostPerDayTry };
  });
}

export async function resetDataset(scope: Scope) {
  if (!scope.isDemo) throw new Error("Firma bulunamadı.");
  await (await database()).transaction(async tx => {
    await seedDemo(tx);
    await audit(tx, scope, "reset", "demo", scope.organizationId);
  });
}
