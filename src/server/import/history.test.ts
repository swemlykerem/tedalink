import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { beforeAll, expect, it, vi } from "vitest";
import { POST as commit } from "@/app/api/import/route";
import { POST as preview } from "@/app/api/import/preview/route";
import { checkRows } from "@/features/import/check";
import { suggest } from "@/features/import/columns";
import { parseCsv } from "@/features/import/csv";
import type { ImportRow } from "@/lib/import-types";
import { database } from "@/server/db/client";
import { loadDataset, type Scope } from "@/server/db/dataset";
import * as t from "@/server/db/schema";
import { getOverview, getSuppliers } from "@/server/queries";
import * as store from "@/server/store";
import { api, buyer, login, setupTestDatabase, snapshot } from "@/server/test-db";
import { importHistory, previewImport } from "./history";
import { province, provinces } from "./provinces";

vi.mock("next/server", () => ({ connection: async () => {} }));
setupTestDatabase();
const factory = (id: string): Scope => ({
  ...buyer, companyId: id, organizationId: id, isDemo: false,
});
const a = factory("import-a");
const b = factory("import-b");
const sample = factory("import-sample");
const sparse = factory("import-sparse");
const row: ImportRow = {
  externalRef: "P1", supplier: "Gökyüzü Kalıp", taxNumber: "10000000001", material: "İnce kutu", code: "KT-08",
  qty: 50, unit: "adet", unitPriceTry: 17.25, orderDate: "2026-12-01", promisedDispatchDate: "2026-12-03",
  promisedDeliveryDate: "2026-12-08", deliveryDate: "2026-12-10", acceptedQty: 50,
};
let cookie: string;
beforeAll(async () => {
  const db = await database();
  for (const { organizationId: id } of [a, b, sample, sparse]) {
    await db.insert(t.organization).values({ id, name: id, slug: id, city: "izmir", kind: "buyer" });
    await db.insert(t.companies).values({
      id, name: id, organizationId: id, sector: "Kalıp", downtimeCostPerDayTry: 5000,
      location: { city: "izmir", lat: 0, lon: 0 },
    });
  }
  cookie = await login("buyer");
  expect((await commit(api("/", cookie, { rows: [row] }))).status).toBe(400);
  await db.insert(t.member).values({ id: "access", organizationId: a.organizationId, userId: buyer.userId, role: "owner" });
  await db.update(t.session).set({ activeOrganizationId: a.organizationId }).where(eq(t.session.userId, buyer.userId));
});

it("matches all provinces without Turkish case or accents", () => {
  expect(provinces.size).toBe(81);
  expect(province(" ISTANBUL ")).toMatchObject({ city: "İstanbul" });
  expect(province("igdir")).toMatchObject({ city: "Iğdır" });
});

it("rolls the sample back on audit failure, then populates scores and overdue orders", async () => {
  const [header, ...data] = parseCsv(readFileSync("public/ornek/siparis-gecmisi.csv", "utf8"));
  const { rows } = checkRows(data, suggest(header.cells));
  const db = await database();
  const failed = vi.spyOn(store, "audit").mockRejectedValueOnce(new Error("audit failure"));
  try {
    await expect(importHistory(sample, rows, [])).rejects.toThrow("audit failure");
  } finally { failed.mockRestore(); }
  expect(await loadDataset(sample)).toMatchObject({ materials: [], suppliers: [], orders: [], deliveries: [] });
  expect(await db.query.suppliers.findMany({ where: eq(t.suppliers.name, rows[0].supplier) })).toHaveLength(0);
  expect(await importHistory(sample, rows, [])).toMatchObject({
    newOrders: 55, deliveries: 49, newMaterials: 6, newSuppliers: 4,
  });
  const loaded = await loadDataset(sample);
  expect(getSuppliers(loaded).items).toHaveLength(4);
  expect(getOverview(loaded).kpis).toMatchObject({ openOrders: 6, lateOpenOrders: 3 });
  expect(await importHistory(sample, rows, [])).toMatchObject({
    updatedOrders: 55, newOrders: 0, newMaterials: 0, newSuppliers: 0,
  });
  expect((await loadDataset(sample)).orders).toHaveLength(55);
});

it("uses codes, tax numbers and weights supplied later in the same file", async () => {
  const rows = [
    { ...row, externalRef: "A1", taxNumber: undefined, code: undefined },
    { ...row, externalRef: "A2", city: "istanbul", unitWeightKg: 3, unitVolumeDm3: 4 },
  ];
  const plan = await previewImport(sparse, rows);
  expect(plan.warnings).toEqual({ missingWeight: [], missingCity: [] });
  expect(plan.counts).toMatchObject({ newSuppliers: 1, newMaterials: 1 });
  await importHistory(sparse, rows, []);
  const loaded = await loadDataset(sparse);
  expect(loaded.materials.find(m => m.name === row.material)).toMatchObject({ unitWeightKg: 3, unitVolumeDm3: 4 });
  expect(loaded.suppliers.find(s => s.name === row.supplier)).toMatchObject({
    location: province("İstanbul"), isSoleProprietorship: true,
  });
  const renamed = { ...row, supplier: "Yeni şirket", material: "Farklı kutu" };
  expect((await previewImport(sparse, [renamed])).counts).toMatchObject({ existingSuppliers: 1, existingMaterials: 1 });
});

it("checks authorization before input and rejects malformed or duplicate rows", async () => {
  const db = await database();
  const supplier = await login("s-gebze-oluklu");
  for (const handler of [preview, commit]) {
    expect((await handler(api("/", "", {}))).status).toBe(401);
    expect((await handler(api("/", supplier, {}))).status).toBe(403);
    for (const role of ["viewer", "member", "manager", "admin", "owner"] as const) {
      await db.update(t.member).set({ role }).where(eq(t.member.id, "access"));
      const response = await handler(api("/", cookie, { rows: [{ ...row, qty: -1 }] }));
      expect(response.status).toBe(role === "viewer" || role === "member" ? 403 : 400);
    }
    for (const rows of [[row, row], [{ ...row, unit: "oz" }], [{ ...row, companyId: b.companyId }], []]) {
      expect((await handler(api("/", cookie, { rows }))).status).toBe(400);
    }
  }
});

it("does not include driver details in the API response when a write fails", async () => {
  const failed = vi.spyOn(store, "audit").mockRejectedValueOnce(new Error("private query parameters"));
  try {
    const response = await commit(api("/", cookie, { rows: [row] }));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("private query");
  } finally { failed.mockRestore(); }
});

it("previews, writes and corrects history without exposing it to other buyers", async () => {
  const second = { ...row, externalRef: "P2", qty: 30, promisedDispatchDate: "2026-12-07",
    deliveryDate: undefined, acceptedQty: undefined };
  const rows = [row, second];
  const result = await preview(api("/", cookie, { rows }));
  expect(result.status).toBe(200);
  const plan = await result.json();
  expect(plan.counts).toEqual({
    newSuppliers: 1, existingSuppliers: 0, newMaterials: 1, existingMaterials: 0,
    newOrders: 2, updatedOrders: 0, deliveries: 1,
  });
  expect(plan.warnings).toEqual({ missingCity: [row.supplier], missingWeight: [row.material] });
  expect((await loadDataset(a)).orders).toHaveLength(0);
  const choices = [{ key: plan.materials[0].key, category: "packaging", requiresApproval: true }];
  expect(await (await commit(api("/", cookie, { rows, choices }))).json()).toEqual(plan.counts);
  const first = await loadDataset(a);
  expect(first.companies[0].location).toEqual(province("İzmir"));
  expect(first.suppliers).toMatchObject([{ location: province("izmir"), isSoleProprietorship: true, categories: ["packaging"] }]);
  expect(first.materials).toMatchObject([{ unitWeightKg: 1, unitVolumeDm3: 1, category: "packaging", requiresApproval: true }]);
  expect(first.supplierMaterials).toMatchObject([{ statedPrepDays: 4, minOrderQty: 30 }]);
  expect(first.approvals).toMatchObject([{ status: "approved" }]);
  expect(getSuppliers(first).items).toHaveLength(1);
  expect(getOverview(first).kpis.atRiskValueTry).toBe(517.5);
  const corrected = { ...row, material: "Kutu", supplier: "Başka ad", unitPriceTry: 19, acceptedQty: 49 };
  expect((await previewImport(a, [corrected])).counts).toMatchObject({
    newMaterials: 0, newSuppliers: 0, updatedOrders: 1, existingMaterials: 1, existingSuppliers: 1,
  });
  expect((await previewImport(a, [{ ...row, supplier: "GOKYUZU KALIP", material: "ince kutu",
    taxNumber: undefined, code: undefined }])).counts).toMatchObject({ existingMaterials: 1, existingSuppliers: 1 });
  expect((await commit(api("/", cookie, { rows: [corrected] }))).status).toBe(200);
  const updated = await loadDataset(a);
  expect(updated.orders).toHaveLength(2);
  expect(updated.orders.find(o => o.externalRef === row.externalRef)?.unitPriceTry).toBe(19);
  expect(updated.deliveries).toMatchObject([{ orderId: first.deliveries[0].orderId, acceptedQty: 49 }]);
  expect(updated.supplierMaterials).toEqual(first.supplierMaterials);
  const db = await database();
  expect(await db.query.auditLog.findMany({ where: eq(t.auditLog.organizationId, a.organizationId) })).toHaveLength(2);
  expect(await loadDataset(b)).toMatchObject({ suppliers: [], materials: [], orders: [], deliveries: [], supplierMaterials: [] });
  expect((await previewImport(b, [row])).counts).toMatchObject({ newMaterials: 1, newSuppliers: 1, newOrders: 1 });
  await importHistory(b, [{ ...row, city: "KOCAELI", unitWeightKg: 2, unitPriceTry: 7 }], []);
  const other = await loadDataset(b);
  expect(other.orders).toMatchObject([{ unitPriceTry: 7 }]);
  expect(other.suppliers[0].id).not.toBe(first.suppliers[0].id);
  expect(other.suppliers[0].location).toEqual(province("Kocaeli"));
  expect(other.materials[0].id).not.toBe(first.materials[0].id);
  expect(other.materials[0]).toMatchObject({ category: "consumables", unitWeightKg: 2, requiresApproval: false });
  expect(getOverview(await snapshot()).kpis).toMatchObject({
    onTimeRate90d: 61 / 72, openOrders: 5, lateOpenOrders: 3, atRiskValueTry: 151403,
  });
});
