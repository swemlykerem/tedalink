import { eq } from "drizzle-orm";
import { beforeAll, expect, it, vi } from "vitest";
import type { StockResponse } from "@/lib/api-types";
import { database } from "@/server/db/client";
import { member } from "@/server/db/schema";
import { api, buyer, login, setupTestDatabase } from "@/server/test-db";
import { GET, PUT } from "./route";

vi.mock("next/server", () => ({ connection: async () => {} }));
setupTestDatabase();
let cookie: string;
beforeAll(async () => { cookie = await login("buyer"); });

const path = "/api/stock";
const row = { materialId: "m-koli", onHandQty: 12.5, dailyUseQty: 5 };
const put = (rows: unknown[], session = cookie) => PUT(api(path, session, { rows }, "PUT"));
const read = async () => (await GET(api(path, cookie))).json() as Promise<StockResponse>;

it("rejects signed-out and supplier access and makes viewers read-only", async () => {
  for (const [session, status] of [["", 401], [await login("s-inegol-ambalaj"), 403]] as const) {
    expect((await GET(api(path, session))).status).toBe(status);
    expect((await put([row], session)).status).toBe(status);
  }
  const db = await database();
  await db.update(member).set({ role: "viewer" }).where(eq(member.userId, buyer.userId));
  expect((await GET(api(path, cookie))).status).toBe(200);
  expect((await put([row])).status).toBe(403);
  await db.update(member).set({ role: "member" }).where(eq(member.userId, buyer.userId));
});

it("rejects invalid quantities, empty input and unknown materials without partial writes", async () => {
  for (const rows of [[], [{ ...row, dailyUseQty: -1 }], [{ ...row, onHandQty: "12" }],
    [{ ...row, onHandQty: Infinity }], [{ ...row, dailyUseQty: 1e-15 }]]) {
    expect((await put(rows)).status).toBe(400);
  }
  const missing = await put([row, { ...row, materialId: "missing" }]);
  expect(missing.status).toBe(404);
  expect(await missing.json()).toEqual({ error: "Malzeme bulunamadı." });
  expect((await read()).rows.find(r => r.materialId === row.materialId)).toMatchObject({
    onHandQty: null, dailyUseQty: null, coverDays: null, stockOutDate: null, updatedAt: null,
  });
});

it("persists a buyer batch with the session date and returns whole-day cover and forecast", async () => {
  const unused = { materialId: "m-civata", onHandQty: 0, dailyUseQty: 0 };
  const response = await put([row, unused]);
  expect(await response.json()).toEqual({ updatedAt: buyer.today });
  const { rows } = await read();
  expect(rows.find(r => r.materialId === row.materialId)).toMatchObject({
    ...row, updatedAt: buyer.today, coverDays: 2, stockOutDate: "2026-12-22", nextArrival: "2026-12-29",
  });
  expect(rows.find(r => r.materialId === unused.materialId)).toMatchObject({
    ...unused, coverDays: null, stockOutDate: null,
  });
});
