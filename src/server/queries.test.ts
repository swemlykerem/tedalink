import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as createRequest } from "@/app/api/availability-requests/route";
import { POST as respond } from "@/app/api/availability-requests/[id]/respond/route";
import { POST as dispute } from "@/app/api/disputes/route";
import { PATCH as updateDispute } from "@/app/api/disputes/[id]/route";
import { GET as portal } from "@/app/api/portal/route";
import { POST as reset } from "@/app/api/reset/route";
import { PUT as updateSettings } from "@/app/api/settings/route";
import { GET as supplier } from "@/app/api/suppliers/[id]/route";
import { addDays } from "@/domain/dates";
import { quoteFreight } from "@/domain/freight";
import { getDeliveries, getOverview, getPortal, getSettings, getSupplierDetail, getSuppliers, orderArrival, scoredDeliveries } from "./queries";
import { resetDataset } from "./store";
import { api, buyer, login, snapshot, setupTestDatabase } from "./test-db";

vi.mock("next/server", () => ({ connection: async () => {} }));

setupTestDatabase();
let buyerCookie: string;
let supplierCookie: string;

beforeEach(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.EACHLABS_API_KEY;
  buyerCookie ??= await login("buyer");
  supplierCookie ??= await login(supplierId);
});

const supplierId = "s-inegol-ambalaj";
const materialId = "m-koli";
const context = (id: string) => ({ params: Promise.resolve({ id }) });
function request(body: unknown, method = "POST") {
  return api("/api", buyerCookie, body, method);
}
function supplierRequest(body: unknown) {
  return api("/api", supplierCookie, body);
}

describe("buyer queries", () => {
  it("uses only this buyer's completed route history, with freight for fewer than three receipts", async () => {
    const data = await snapshot();
    const request = { supplierId, materialId, confirmedQty: 2000, confirmedDispatchDate: "2026-12-21" };
    const route = data.orders.filter(o => o.companyId === data.currentCompanyId && o.supplierId === supplierId);
    const other = data.deliveries.filter(d => !route.some(o => o.id === d.orderId));
    data.deliveries = [...other, ...route.slice(0, 2).map(o => ({
      orderId: o.id, dispatchDate: "2026-12-10", deliveryDate: "2026-12-14",
    }))];
    const freight = quoteFreight({
      from: data.suppliers.find(s => s.id === supplierId)!.location,
      to: data.companies.find(c => c.id === data.currentCompanyId)!.location,
      material: data.materials.find(m => m.id === materialId)!, qty: request.confirmedQty,
    });
    expect(orderArrival(data, request)).toBe(addDays(request.confirmedDispatchDate, freight.transitDays));
    data.deliveries.push({ orderId: route[2].id, dispatchDate: "2026-12-10", deliveryDate: "2026-12-11" });
    expect(orderArrival(data, request)).toBe("2026-12-25");
  });

  it("classifies completed and open orders, with lateness taking priority over dispatch", async () => {
    const data = await snapshot();
    data.deliveries.find(d => d.orderId === "po-259")!.dispatchDate = data.today;
    data.deliveries.find(d => d.orderId === "po-288")!.dispatchDate = data.today;
    const { rows } = getDeliveries(data);
    expect(rows).toHaveLength(data.orders.filter(o => o.companyId === data.currentCompanyId).length);
    expect(rows.every((row, i) => !i || row.orderDate <= rows[i - 1].orderDate)).toBe(true);
    const byId = new Map(rows.map(r => [r.orderId, r]));
    expect(byId.get("po-259")).toMatchObject({ status: "in-transit", lateDays: 0 });
    expect(byId.get("po-41")).toMatchObject({ status: "preparing", lateDays: 0 });
    expect(byId.get("po-288")).toMatchObject({ status: "late", lateDays: 2 });
    expect(byId.get("po-179")).toMatchObject({ status: "delivered-late", lateDays: 4 });
    expect(byId.get("po-339")).toMatchObject({ status: "delivered", lateDays: 0 });
    expect(rows[0]).not.toHaveProperty("unitPriceTry");
  });

  it("counts each order once, sorts late first and prefills the hero replacement", async () => {
    const overview = getOverview(await snapshot(), true);
    expect(overview.aiAvailable).toBe(true);
    expect(overview.kpis).toEqual({
      onTimeRate90d: 61 / 72, openOrders: 5, lateOpenOrders: 3, atRiskValueTry: 151403, suppliersTracked: 14,
    });
    expect(overview.alerts).toHaveLength(4);
    // The order the supplier said it cannot ship comes first, then the late ones.
    expect(overview.alerts.slice(1).map(a => a.promisedDeliveryDate))
      .toEqual(["2026-12-18", "2026-12-18", "2026-12-19"]);
    expect(overview.alerts[0]).toMatchObject({
      orderId: "po-41", reason: expect.stringContaining("kapasite"),
      prefill: { materialId, qty: 2000, neededBy: "2026-12-23", excludeSupplierId: "s-marmara-koli" },
    });
    expect(overview.onTimeTrend).toHaveLength(12);
    expect(overview.onTimeTrend[0].month).toBe("2026-01");
    expect(overview.onTimeTrend[11].month).toBe("2026-12");
  });

  it("handles a decline without a shortage and ignores other buyers' declines", async () => {
    const data = await snapshot();
    data.capacity = [];
    expect(getOverview(data).alerts.find(a => a.orderId === "po-41")?.reason).toContain("reddetti");
    data.availabilityRequests[0].companyId = "c2";
    expect(getOverview(data).alerts.some(a => a.orderId === "po-41")).toBe(false);
  });

  it("groups own suppliers first, with scoped scores and private order history", async () => {
    const data = await snapshot();
    const { items } = getSuppliers(data);
    expect(items.slice(0, 14).every(s => s.relation === "own")).toBe(true);
    const own = getSupplierDetail(data, supplierId);
    expect(own.recentDeliveries).toHaveLength(20);
    expect(own.materials.find(m => m.material.id === materialId)?.lastUnitPriceTry).toBe(18.2);
    expect(own.companyScore).toEqual(items.find(s => s.id === supplierId)?.companyScore);
    const network = getSupplierDetail(data, "s-sakarya-karton");
    expect(network).toMatchObject({
      relation: "network", companyScore: null, recentDeliveries: [],
      networkScore: { scope: "network", score: expect.any(Number) },
    });
    expect(network.materials.every(m => m.lastUnitPriceTry === null)).toBe(true);
    expect(network.monthly).toHaveLength(12);
    expect(network.monthly.every(m => m.deliveries === 0 && m.avgLateDays === null && m.onTimeRate === null))
      .toBe(true);
  });

  it("shows the supplier only its own completed score basis, across buyers", async () => {
    const data = await snapshot();
    expect(getPortal(data).supplier.id).toBe(supplierId);
    const response = await portal(api("/api/portal?supplierId=s-sakarya-karton", await login("s-sakarya-karton")));
    const { scoreBasis, networkScore } = await response.json() as ReturnType<typeof getPortal>;
    expect(scoreBasis).toHaveLength(Math.min(50, networkScore.deliveries));
    expect(scoreBasis.every(row => row.supplierId === "s-sakarya-karton" && row.deliveryDate)).toBe(true);
    expect(new Set(scoreBasis.map(r => r.companyName)).size).toBeGreaterThan(1);
    expect(scoreBasis.every((r, i) => !i || r.deliveryDate! <= scoreBasis[i - 1].deliveryDate!)).toBe(true);
  });
});

describe("API mutations", () => {
  beforeEach(async () => { await resetDataset(buyer); }, 15000);

  it("updates current company settings, validates the amount and resets the demo", async () => {
    const original = getSettings(await snapshot(), false, 0, 1.5).company.downtimeCostPerDayTry;
    const response = await updateSettings(request({ downtimeCostPerDayTry: 123, companyId: "c2" }, "PUT"));
    expect(await response.json()).toMatchObject({
      company: { id: "c1", downtimeCostPerDayTry: 123 }, aiAvailable: false, networkMinBuyers: 3,
    });
    expect((await updateSettings(request({ downtimeCostPerDayTry: 0 }, "PUT"))).status).toBe(400);
    expect(getSettings(await snapshot(), true, 0.2, 1.5)).toMatchObject({
      aiAvailable: true, aiSpentUsd: 0.2, aiCapUsd: 1.5, company: { downtimeCostPerDayTry: 123 },
    });
    expect(await (await reset(request({}))).json()).toEqual({ ok: true });
    expect(getSettings(await snapshot(), false, 0, 1.5).company.downtimeCostPerDayTry).toBe(original);
  });

  it("puts a new request first and applies confirmation to dispatch-week capacity", async () => {
    const response = await createRequest(request({
      supplierId, materialId, companyId: "c2", qty: 2250, neededBy: "2026-12-24",
    }));
    const { id } = await response.json();
    expect(getPortal(await snapshot()).requests[0]).toMatchObject({ id, companyId: "c1", status: "pending" });
    expect((await respond(supplierRequest({ status: "confirmed" }), context(id))).status).toBe(400);
    const confirmation = await respond(supplierRequest({
      status: "confirmed", confirmedQty: 2250, confirmedDispatchDate: "2026-12-22", unitPriceTry: 17.4,
    }), context(id));
    expect(await confirmation.json()).toMatchObject({ id, status: "confirmed" });
    const item = getSupplierDetail(await snapshot(), supplierId).materials.find(m => m.material.id === materialId)!;
    expect(item.capacity[0]).toMatchObject({
      weekStart: "2026-12-21", availableQty: 2250, source: "supplier-confirmed",
    });
    const duplicate = await respond(supplierRequest({ status: "declined" }), context(id));
    expect(duplicate.status).toBe(400);
    expect(await duplicate.json()).toEqual({ error: "Bu talep zaten yanıtlandı." });
  });

  it("creates and resolves a dispute visible to the supplier and the ordering buyer", async () => {
    const data = await snapshot();
    const { orderId } = getPortal(data).scoreBasis.find(r => r.companyName === data.companies[0].name && !r.dispute)!;
    const response = await dispute(supplierRequest({ supplierId, orderId, text: "  Miktar hatalı.  " }));
    const { id } = await response.json();
    expect(getPortal(await snapshot()).disputes).toContainEqual(expect.objectContaining({ id, text: "Miktar hatalı." }));
    expect(getSuppliers(await snapshot()).items.find(s => s.id === supplierId)?.openDisputes).toBe(1);
    const patched = await updateDispute(request({ status: "accepted" }, "PATCH"), context(id));
    expect(await patched.json()).toMatchObject({ id, status: "accepted" });
    expect(getSupplierDetail(await snapshot(), supplierId).disputes[0].status).toBe("accepted");
    expect(getSuppliers(await snapshot()).items.find(s => s.id === supplierId)?.openDisputes).toBe(0);
  });

  it("leaves an accepted record out of the score and allows one dispute per record", async () => {
    const data = await snapshot();
    const row = getPortal(data).scoreBasis.find(r => r.companyName === data.companies[0].name &&
      !r.dispute && (r.rejectedQty > 0 || r.lateDays > 0))!;
    const before = getPortal(data).networkScore;
    const response = await dispute(supplierRequest({ supplierId, orderId: row.orderId, text: "Ret miktarı yanlış." }));
    const { id } = await response.json();
    const again = await dispute(supplierRequest({ supplierId, orderId: row.orderId, text: "Yine yanlış." }));
    expect(again.status).toBe(400);
    expect(scoredDeliveries(data).some(d => d.orderId === row.orderId)).toBe(true);
    await updateDispute(request({ status: "accepted" }, "PATCH"), context(id));
    const updated = await snapshot();
    expect(scoredDeliveries(updated).some(d => d.orderId === row.orderId)).toBe(false);
    const after = getPortal(updated);
    expect(after.networkScore?.deliveries).toBe((before?.deliveries ?? 0) - 1);
    expect(after.scoreBasis.find(r => r.orderId === row.orderId)?.dispute).toEqual({ id, status: "accepted" });
  });

  it("maps malformed bodies to 400 and missing suppliers and requests to 404", async () => {
    const malformed = new Request("http://localhost/api/disputes", { method: "POST", headers: { cookie: supplierCookie }, body: "{" });
    expect((await dispute(malformed)).status).toBe(400);
    const missing = await supplier(api("/api/suppliers/x", buyerCookie), context("x"));
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Tedarikçi bulunamadı." });
    const unknown = await respond(supplierRequest({ status: "declined" }), context("x"));
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ error: "Talep bulunamadı." });
  });
});
