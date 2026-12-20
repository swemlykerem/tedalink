import { eq } from "drizzle-orm";
import { beforeAll, expect, it, vi } from "vitest";
import { POST as reset } from "@/app/api/reset/route";
import type { ProductionResponse } from "@/lib/api-types";
import { database } from "@/server/db/client";
import { loadDataset } from "@/server/db/dataset";
import { member } from "@/server/db/schema";
import { setProducts, setProductionPlan } from "@/server/store";
import { api, buyer, login, scopeFor, setupTestDatabase } from "@/server/test-db";
import { PUT as savePlan } from "./plan/route";
import { PUT as saveProducts } from "./products/route";
import { GET } from "./route";

vi.mock("next/server", () => ({ connection: async () => {} }));
setupTestDatabase();
let cookie: string;
beforeAll(async () => { cookie = await login("buyer"); });

const path = "/api/production";
const products = (items: unknown[], session = cookie) =>
  saveProducts(api(path + "/products", session, { products: items }, "PUT"));
const plan = (items: unknown[], session = cookie) =>
  savePlan(api(path + "/plan", session, { plan: items }, "PUT"));
const read = async () => (await GET(api(path, cookie))).json() as Promise<ProductionResponse>;
const item = { materialId: "m-civata", qtyPerUnit: 2 };
const product = { name: "Köşe sacı", unit: "adet", materials: [item] };
const entry = { productId: "p-ayak", date: buyer.today, qty: 1 };

it("requires a buyer and reserves both writes for members", async () => {
  for (const [session, status] of [["", 401], [await login("s-inegol-ambalaj"), 403]] as const) {
    expect((await GET(api(path, session))).status).toBe(status);
    expect((await products([], session)).status).toBe(status);
    expect((await plan([], session)).status).toBe(status);
  }
  const db = await database();
  await db.update(member).set({ role: "viewer" }).where(eq(member.userId, buyer.userId));
  try {
    expect((await GET(api(path, cookie))).status).toBe(200);
    expect((await products([])).status).toBe(403);
    expect((await plan([])).status).toBe(403);
  } finally {
    await db.update(member).set({ role: "owner" }).where(eq(member.userId, buyer.userId));
  }
});

it("rejects invalid rows, duplicate keys, forged ownership and dates outside the horizon atomically", async () => {
  const initial = await read();
  for (const invalid of [{ ...product, name: " " }, { ...product, unit: "" }, { ...product, companyId: "c2" },
    { ...product, materials: [item, item] }, { ...product, materials: [{ ...item, qtyPerUnit: 0 }] }]) {
    expect((await products([invalid])).status).toBe(400);
  }
  expect((await products([product, product])).status).toBe(400);
  expect((await products([{ ...product, materials: [{ ...item, materialId: "unknown" }] }])).status).toBe(404);
  expect((await products([product, { ...product, id: "missing", name: "Sac" }])).status).toBe(404);
  for (const invalid of [{ ...entry, qty: -1 }, { ...entry, qty: "5" }, { ...entry, companyId: "c2" },
    { ...entry, date: "2026-12-19" }, { ...entry, date: "2027-01-03" }, { ...entry, date: "2026-12-32" }]) {
    expect((await plan([invalid])).status).toBe(400);
  }
  expect((await plan([entry, entry])).status).toBe(400);
  expect((await plan([entry, { ...entry, productId: "missing" }])).status).toBe(404);
  expect(await read()).toEqual(initial);
});

it("scopes recipes and dates to each buyer and excludes suppliers", async () => {
  const other = scopeFor("c2");
  for (const scope of [other, scopeFor("s-inegol-ambalaj")]) {
    expect(await loadDataset(scope)).toMatchObject({ products: [], productMaterials: [], productionPlan: [] });
  }
  await expect(setProductionPlan(other, [entry])).rejects.toThrow("Ürün bulunamadı.");
  await expect(setProducts(other, [{ ...product, id: entry.productId }])).rejects.toThrow("Ürün bulunamadı.");
  await setProducts(other, [product]);
  const [created] = (await loadDataset(other)).products;
  await setProductionPlan(other, [{ ...entry, productId: created.id }]);
  expect((await read()).products.every(p => p.companyId === "c1")).toBe(true);
  expect((await read()).productMaterials.some(p => p.productId === created.id)).toBe(false);
  expect((await read()).productionPlan.some(p => p.productId === created.id)).toBe(false);
});

it("saves a sparse grid, preserves it on rename, cascades deletion and restores the demo on reset", async () => {
  const original = await read();
  expect((await products([product])).status).toBe(200);
  const [{ id }] = (await read()).products;
  expect((await plan([{ productId: id, qty: 500, date: "2026-12-21" }])).status).toBe(200);
  expect((await products([{ ...product, id, name: "Yeni sac" }])).status).toBe(200);
  const saved = await read();
  expect(saved.products[0].name).toBe("Yeni sac");
  expect(saved.productionPlan).toHaveLength(14);
  expect(saved.requirements).toEqual([{
    materialId: item.materialId, total: 1000, onHandQty: 750,
    forecast: { stopDate: "2026-12-21", coverDays: 1, source: "plan" },
  }]);
  expect((await products([])).status).toBe(200);
  expect(await read()).toMatchObject({ products: [], productMaterials: [], productionPlan: [], requirements: [] });
  expect((await reset(api("/api/reset", cookie, {}))).status).toBe(200);
  expect(await read()).toEqual(original);
});
