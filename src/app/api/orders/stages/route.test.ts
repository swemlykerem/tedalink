import { eq } from "drizzle-orm";
import { beforeAll, expect, it, vi } from "vitest";
import { stages, trackingPath, type TrackedOrder } from "@/features/deliveries/stages";
import { database } from "@/server/db/client";
import { trackedOrders } from "@/server/db/dataset";
import { deliveries, member, orders } from "@/server/db/schema";
import { getDeliveries, getOverview, getSuppliers } from "@/server/queries";
import { buildRecommendation } from "@/server/recommend";
import { api, login, scopeFor, setupTestDatabase, snapshot } from "@/server/test-db";
import seed from "../../../../../data/dataset.json";
import { GET, PATCH } from "./route";

vi.mock("next/server", () => ({ connection: async () => {} }));
setupTestDatabase();

let buyer: string, inegol: string, yivkent: string;
beforeAll(async () => {
  buyer = await login("buyer");
  inegol = await login("s-inegol-ambalaj");
  yivkent = await login("s-yivkent");
}, 30000);

const sample = "po-inegol-1";
const read = (cookie: string, id?: string) => GET(api(trackingPath + (id ? "?orderId=" + id : ""), cookie));
const change = (cookie: string, orderId: string, from: string, stage: string, note?: string) =>
  PATCH(api(trackingPath, cookie, { orderId, from, stage, note }, "PATCH"));
async function list(cookie: string, id?: string): Promise<TrackedOrder[]> {
  const result = await read(cookie, id);
  expect(result.status).toBe(200);
  return (await result.json()).orders;
}

it("seeds chronological, dispatch-consistent stages for every open order across buyers", async () => {
  const db = await database();
  const orders = (await Promise.all(seed.companies.map(c => trackedOrders(db, scopeFor(c.id))))).flat();
  const closed = new Set(seed.deliveries.filter(d => d.deliveryDate).map(d => d.orderId));
  expect(orders.map(o => o.orderId).sort()).toEqual([...seed.orders, ...seed.sampleOrders]
    .filter(o => !closed.has(o.id)).map(o => o.id).sort());
  for (const { orderDate, dispatchDate, history } of orders) {
    expect(history.map(e => e.stage)).toEqual(stages.slice(0, history.length));
    expect(history[0].at.slice(0, 10)).toBe(orderDate);
    expect(history.map(e => e.at)).toEqual(history.map(e => e.at).sort());
    expect(history.find(e => e.stage === "dispatched")?.at.slice(0, 10) ?? null).toBe(dispatchDate);
  }
  const latest = (id: string) => orders.find(o => o.orderId === id)?.history.at(-1);
  expect(latest("po-361")).toMatchObject({ stage: "dispatched", at: expect.stringContaining("2026-12-20") });
  expect(latest("po-238")?.stage).toBe("production");
  expect(latest("po-41")?.stage).toBe("received");
  const multi = await trackedOrders(db, scopeFor("s-kivrilim"));
  expect(new Set(multi.map(o => o.companyName)).size).toBe(3);
  expect(multi.every(o => o.supplierId === "s-kivrilim" && !o.deliveryDate)).toBe(true);
});

it("restricts timelines, notes, transitions and receipts to the two parties", async () => {
  expect((await read("")).status).toBe(401);
  expect((await read(yivkent, sample)).status).toBe(404);
  expect((await change(yivkent, sample, "received", "production")).status).toBe(404);
  expect((await read(buyer, "po-531")).status).toBe(404);
  expect((await change(buyer, "po-531", "dispatched", "delivered")).status).toBe(404);
  expect((await change(buyer, sample, "received", "production")).status).toBe(403);
  expect((await change(buyer, sample, "received", "delivered")).status).toBe(400);
  expect((await list(buyer)).some(o => o.orderId === "po-531")).toBe(false);
  const [own] = await list(inegol);
  expect(own).toMatchObject({ orderId: sample, isSample: true });
  expect(own).not.toHaveProperty("unitPriceTry");
  expect(own).not.toHaveProperty("externalRef");
  expect(await list(buyer, sample)).toEqual([own]);
});

it("checks membership again on writes and leaves viewers read-only", async ({ onTestFinished }) => {
  const db = await database();
  const user = eq(member.userId, scopeFor("s-inegol-ambalaj").userId);
  await db.update(member).set({ role: "viewer" }).where(user);
  onTestFinished(async () => { await db.update(member).set({ role: "owner" }).where(user); });
  expect((await list(inegol, sample))[0].orderId).toBe(sample);
  expect((await change(inegol, sample, "received", "production")).status).toBe(403);
});

async function figures() {
  const data = await snapshot();
  const overview = getOverview(data);
  return {
    overview, suppliers: getSuppliers(data),
    plans: overview.risks.map(risk => buildRecommendation(data, { ...risk.prefill, includeNetwork: true })),
  };
}

it("preserves the full buyer overview, scores and Plan B through advances, dispatch and correction", async () => {
  const before = await figures();
  const id = "po-238";
  for (const [stage, note] of [["packed"], ["production"], ["received", "  "], ["inspection", "x".repeat(241)]]) {
    expect((await change(yivkent, id, "production", stage, note)).status).toBe(400);
  }
  const advance = () => change(yivkent, id, "production", "inspection", "  Ölçüm tamamlandı.  ");
  expect((await Promise.all([advance(), advance()])).map(r => r.status).sort()).toEqual([200, 400]);
  expect((await change(yivkent, id, "inspection", "received", "Yanlış kayıt")).status).toBe(400);
  expect((await change(yivkent, id, "inspection", "packed")).status).toBe(200);
  expect((await change(yivkent, id, "packed", "dispatched")).status).toBe(200);
  const dispatch = async () => (await database()).query.deliveries.findFirst({ where: eq(deliveries.orderId, id) });
  expect((await dispatch())?.dispatchDate).toBe(seed.today);
  expect(await figures()).toEqual(before);
  expect((await change(yivkent, id, "dispatched", "packed", "Araç yarın çıkacak.")).status).toBe(200);
  expect((await dispatch())?.dispatchDate).toBeNull();
  const [order] = await list(buyer, id);
  expect(order.history.map(e => e.stage)).toEqual([...stages.slice(0, 5), "packed"]);
  expect(order.history[2].note).toBe("Ölçüm tamamlandı.");
  expect(order.history.at(-1)?.note).toBe("Araç yarın çıkacak.");
  expect(await figures()).toEqual(before);
}, 30000);

it("allows the buyer alone to receive the sample and closes it without changing any demo figure", async () => {
  const before = await figures();
  for (let i = 1; i <= 4; i++) {
    expect((await change(inegol, sample, stages[i - 1], stages[i])).status).toBe(200);
  }
  expect((await change(inegol, sample, "dispatched", "delivered")).status).toBe(403);
  expect((await list(buyer, sample))[0].dispatchDate).toBe(seed.today);
  const result = await change(buyer, sample, "dispatched", "delivered", "Eksiksiz geldi.");
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({ deliveryDate: seed.today });
  expect((await list(buyer, sample))[0].history.at(-1)).toMatchObject({ stage: "delivered", note: "Eksiksiz geldi." });
  expect(await list(inegol)).toEqual([]);
  expect((await change(inegol, sample, "delivered", "dispatched", "Yanlış")).status).toBe(400);
  expect(await figures()).toEqual(before);
}, 30000);

it("keeps a corrected imported dispatch in history and records a real buyer receipt", async ({ onTestFinished }) => {
  const db = await database();
  const id = "po-import";
  const original = seed.orders.find(o => o.id === "po-238")!;
  await db.insert(orders).values({ ...original, id, externalRef: "ERP-22" });
  onTestFinished(async () => { await db.delete(orders).where(eq(orders.id, id)); });
  await db.insert(deliveries).values({ orderId: id, dispatchDate: "2026-12-19", waybillQty: original.qty });
  const before = await figures();
  expect((await change(yivkent, id, "dispatched", "packed", "Aracı değiştirdik.")).status).toBe(200);
  const [corrected] = await list(buyer, id);
  expect(corrected.dispatchDate).toBeNull();
  expect(corrected.history.map(e => e.stage)).toEqual(["received", "dispatched", "packed"]);
  expect(corrected.history[1].at).toBe("2026-12-19");
  expect((await change(yivkent, id, "packed", "dispatched")).status).toBe(200);
  expect(await figures()).toEqual(before);
  expect((await change(buyer, id, "dispatched", "delivered")).status).toBe(200);
  expect((await list(buyer, id))[0].history.map(e => e.stage)).toEqual([
    "received", "dispatched", "packed", "dispatched", "delivered",
  ]);
  expect(getDeliveries(await snapshot()).rows.find(row => row.orderId === id)).toMatchObject({
    deliveryDate: seed.today, dispatchDate: seed.today,
  });
  expect((await db.query.deliveries.findFirst({ where: eq(deliveries.orderId, id) }))?.waybillQty).toBe(original.qty);
}, 30000);
