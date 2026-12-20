import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import seed from "../../data/dataset.json";
import { database } from "./db/client";
import { loadDataset } from "./db/dataset";
import { member } from "./db/schema";
import { buyer, scopeFor, snapshot, setupTestDatabase } from "./test-db";
import {
  createAvailabilityRequest, createDispute, resetDataset,
  respondToAvailabilityRequest, setDisputeStatus, setDowntimeCost, setStock,
} from "./store";

const input = {
  companyId: "c1", supplierId: "s-gebze-oluklu", materialId: "m-koli",
  qty: 2000, neededBy: "2026-12-24",
};
const confirmation = {
  status: "confirmed", confirmedQty: 1750, confirmedDispatchDate: "2026-12-23", unitPriceTry: 17.4,
} as const;
const order = seed.orders[0];
const buyerStock = seed.stock.flatMap(({ companyId, ...row }) => companyId === buyer.companyId ? [row] : []);
const buyerOrderIds = new Set(seed.orders.filter(o => o.companyId === buyer.companyId).map(o => o.id));
const buyerDisputes = seed.disputes.filter(d => buyerOrderIds.has(d.orderId));
const objection = { supplierId: order.supplierId, orderId: order.id, text: "Tarih hatalı." };
const supplier = scopeFor(input.supplierId);
const objector = scopeFor(order.supplierId);
const create = () => createAvailabilityRequest(buyer, input);
const byWeek = (a: typeof seed.capacity[number], b: typeof seed.capacity[number]) =>
  [a.supplierId, a.materialId, a.weekStart].join().localeCompare([b.supplierId, b.materialId, b.weekStart].join());

setupTestDatabase();
beforeEach(async () => { await resetDataset(buyer); }, 20000);

describe("database snapshots", () => {
  it("persists across reads and never mutates a previous snapshot", async () => {
    const data = await snapshot();
    await setDowntimeCost(buyer, 330000);
    expect(data.companies[0].downtimeCostPerDayTry).toBe(240000);
    expect((await snapshot()).companies[0].downtimeCostPerDayTry).toBe(330000);
  });

  it("isolates nested data and restores all purchases on reset", async () => {
    const original = await snapshot();
    const data = await snapshot();
    data.companies[0].location.city = "Deneme";
    await setDowntimeCost(buyer, 100);
    await setDisputeStatus(buyer, "d-1", "accepted");
    await createDispute(objector, objection);
    await respondToAvailabilityRequest(supplier, (await create()).id, confirmation);
    await resetDataset(buyer);
    expect(await snapshot()).toEqual(original);
    expect((await snapshot()).companies[0].location).not.toBe(seed.companies[0].location);
  });
});

describe("stock", () => {
  const row = { materialId: "m-koli", onHandQty: 3.5, dailyUseQty: 0 };

  it("upserts a batch under the buyer's identity with today's date and one audit entry", async () => {
    const db = await database();
    const before = await db.query.auditLog.findMany();
    expect((await snapshot()).stock).toEqual(buyerStock);
    expect(buyerStock.some(s => s.materialId === row.materialId)).toBe(false);
    const today = "2026-12-21";
    const change = { materialId: buyerStock[0].materialId, onHandQty: 0, dailyUseQty: 0.5 };
    await setStock({ ...buyer, today }, [row, change]);
    const data = await snapshot();
    expect(data.stock).toHaveLength(buyerStock.length + 1);
    expect(data.stock).toContainEqual({ ...row, updatedAt: today });
    expect(data.stock).toContainEqual({ ...change, updatedAt: today });
    const log = await db.query.auditLog.findMany();
    expect(log).toHaveLength(before.length + 1);
    expect(log).toContainEqual(expect.objectContaining({
      organizationId: buyer.organizationId, userId: buyer.userId, entity: "material_stock",
      entityId: buyer.companyId, action: "upsert", detail: { count: 2 },
    }));
    await resetDataset(buyer);
    expect((await snapshot()).stock).toEqual(buyerStock);
  });

  it("checks the current buyer membership and company on each write", async () => {
    const db = await database();
    for (const role of ["owner", "admin", "manager", "member", "viewer"] as const) {
      await db.update(member).set({ role }).where(eq(member.userId, buyer.userId));
      if (role === "viewer") await expect(setStock(buyer, [row])).rejects.toThrow("yetkiniz yok");
      else await setStock(buyer, [row]);
    }
    await expect(setStock(supplier, [row])).rejects.toThrow("yetkiniz yok");
    await expect(setStock({ ...scopeFor("c2"), isDemo: false }, [row])).rejects.toThrow("yetkiniz yok");
    await expect(setStock({ ...scopeFor("c2"), companyId: "c1" }, [row])).rejects.toThrow("yetkiniz yok");
    await expect(setStock({ ...buyer, userId: "unknown" }, [row])).rejects.toThrow("yetkiniz yok");
  });

  it("refuses missing materials and invalid quantities without writing or auditing a partial batch", async () => {
    const db = await database();
    const before = await db.query.auditLog.findMany();
    await expect(setStock(buyer, [row, { ...row, materialId: "missing" }])).rejects.toThrow("Malzeme bulunamadı.");
    for (const field of ["dailyUseQty", "onHandQty"]) {
      for (const value of [-1, Infinity, -Infinity, NaN]) {
        await expect(setStock(buyer, [row, { ...row, [field]: value }])).rejects.toThrow("sıfır veya pozitif");
      }
    }
    expect((await snapshot()).stock).toEqual(buyerStock);
    expect(await db.query.auditLog.findMany()).toHaveLength(before.length);
  });
});

describe("availability", () => {
  it("appends unique pending requests and leaves capacity untouched on decline", async () => {
    const first = await create();
    const second = await create();
    expect(first).toEqual({ ...input, status: "pending", createdAt: seed.today, id: expect.any(String) });
    expect(second.id).not.toBe(first.id);
    expect((await snapshot()).availabilityRequests.at(-1)).toEqual(second);
    const declined = await respondToAvailabilityRequest(supplier, first.id, { status: "declined" });
    expect(declined).toEqual({
      ...input, id: first.id, status: "declined", createdAt: seed.today, respondedAt: seed.today,
    });
    expect((await snapshot()).capacity.sort(byWeek)).toEqual([...seed.capacity].sort(byWeek));
    await expect(respondToAvailabilityRequest(supplier, first.id, confirmation)).rejects.toThrow();
  });

  it("updates only the confirmed supplier, material and dispatch week, auditing both writes", async () => {
    const request = await createAvailabilityRequest(buyer, { ...input, neededBy: "2026-12-30" });
    const db = await database();
    const before = await db.query.auditLog.findMany();
    const result = await respondToAvailabilityRequest(supplier, request.id, confirmation);
    expect(result).toMatchObject({ ...confirmation, respondedAt: seed.today });
    const other = await loadDataset(scopeFor("c2"));
    expect(other.capacity).not.toContainEqual(expect.objectContaining({
      supplierId: input.supplierId, materialId: input.materialId, availableQty: confirmation.confirmedQty,
    }));
    const log = await db.query.auditLog.findMany();
    expect(log).toHaveLength(before.length + 2);
    expect(log).toContainEqual(expect.objectContaining({
      userId: supplier.userId, organizationId: supplier.organizationId, entityId: request.id, action: "confirmed",
    }));
    expect((await snapshot()).capacity.sort(byWeek)).toEqual(seed.capacity.map(entry =>
      entry.supplierId === input.supplierId && entry.materialId === input.materialId
        && entry.weekStart === "2026-12-21"
        ? { ...entry, availableQty: 1750, source: "supplier-confirmed", updatedAt: seed.today }
        : entry).sort(byWeek));
  });

  it("creates a missing capacity week, counting Sunday as the last day", async () => {
    const request = await createAvailabilityRequest(buyer, { ...input, neededBy: "2027-01-11" });
    await respondToAvailabilityRequest(supplier, request.id, { ...confirmation, confirmedDispatchDate: "2027-01-10" });
    const data = await snapshot();
    expect(data.capacity).toHaveLength(seed.capacity.length + 1);
    expect(data.capacity).toContainEqual({
      supplierId: input.supplierId, materialId: input.materialId, weekStart: "2027-01-04",
      availableQty: 1750, source: "supplier-confirmed", updatedAt: seed.today,
    });
  });

  it("rejects unknown references, unavailable pairings and invalid quantities or dates", async () => {
    const buyerRequests = (await snapshot()).availabilityRequests;
    await expect(createAvailabilityRequest({ ...buyer, companyId: null }, input)).rejects.toThrow();
    for (const changes of [
      { supplierId: "missing" }, { materialId: "missing" },
      { materialId: "m-yag" }, { qty: -1 }, { qty: 0 }, { qty: NaN }, { qty: Infinity },
      { neededBy: "2026-12-19" }, { neededBy: "2027-02-29" }, { neededBy: "tomorrow" },
    ]) {
      await expect(createAvailabilityRequest(buyer, { ...input, ...changes })).rejects.toThrow();
    }
    expect((await snapshot()).availabilityRequests).toEqual(buyerRequests);
  });

  it("rejects invalid responses before changing either record", async () => {
    const request = await create();
    const buyerRequests = (await snapshot()).availabilityRequests;
    await expect(respondToAvailabilityRequest(supplier, "missing", confirmation)).rejects.toThrow();
    for (const changes of [
      { confirmedQty: undefined }, { confirmedQty: NaN }, { confirmedQty: 0 }, { confirmedQty: request.qty + 1 },
      { unitPriceTry: undefined }, { unitPriceTry: 0 }, { unitPriceTry: 17.401 },
      { confirmedDispatchDate: undefined }, { confirmedDispatchDate: "2026-12-32" },
      { confirmedDispatchDate: "2026-12-18" }, { status: "unknown" as never },
    ]) {
      await expect(respondToAvailabilityRequest(supplier, request.id, { ...confirmation, ...changes })).rejects.toThrow();
    }
    const data = await snapshot();
    expect(data.availabilityRequests).toEqual(buyerRequests);
    expect(data.capacity.sort(byWeek)).toEqual([...seed.capacity].sort(byWeek));
  });
});

describe("disputes", () => {
  it("opens and resolves objections on the fixed demo date", async () => {
    const dispute = await createDispute(objector, objection);
    expect(dispute).toEqual({ ...objection, id: expect.any(String), status: "open", createdAt: seed.today });
    await expect(createDispute(objector, objection)).rejects.toThrow("Bu kayıt için zaten bir itiraz var.");
    expect((await setDisputeStatus(buyer, dispute.id, "rejected")).status).toBe("rejected");
    const retry = await createDispute(objector, objection);
    expect(retry.id).not.toBe(dispute.id);
    await expect(setDisputeStatus(buyer, dispute.id, "accepted")).rejects.toThrow();
    expect((await setDisputeStatus(buyer, retry.id, "accepted")).status).toBe("accepted");
    expect((await setDisputeStatus(buyer, "d-1", "rejected")).status).toBe("rejected");
  });

  it("rejects unknown IDs, wrong ownership, blank explanations and bad statuses", async () => {
    const other = seed.suppliers.find(s => s.id !== order.supplierId)!;
    await expect(createDispute(scopeFor(other.id), objection)).rejects.toThrow();
    await expect(createDispute(objector, { ...objection, orderId: "missing" })).rejects.toThrow();
    await expect(createDispute(objector, { ...objection, orderId: "po-41" })).rejects.toThrow("Sipariş bulunamadı.");
    await expect(createDispute(objector, { ...objection, text: "  " })).rejects.toThrow();
    await expect(setDisputeStatus(buyer, "missing", "accepted")).rejects.toThrow();
    await expect(setDisputeStatus(scopeFor("c2"), "d-1", "accepted")).rejects.toThrow();
    await expect(setDisputeStatus(buyer, "d-1", "invalid" as never)).rejects.toThrow();
    expect((await snapshot()).disputes).toEqual(buyerDisputes);
  });
});

describe("downtime cost", () => {
  it("only changes the specified company", async () => {
    const other = scopeFor("c2");
    const company = await setDowntimeCost(other, 12345.5);
    expect(company).toEqual({ ...seed.companies[1], downtimeCostPerDayTry: 12345.5 });
    expect((await loadDataset(other)).companies).toEqual([company]);
    expect((await snapshot()).companies).toEqual([seed.companies[0]]);
  });

  it("requires an existing company and a positive finite cost", async () => {
    await expect(setDowntimeCost({ ...buyer, companyId: "missing" }, 200)).rejects.toThrow();
    for (const amount of [0, -1, NaN, Infinity, -Infinity]) {
      await expect(setDowntimeCost(buyer, amount)).rejects.toThrow();
    }
    expect((await snapshot()).companies).toEqual([seed.companies[0]]);
  });
});
