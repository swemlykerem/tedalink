import { beforeAll, expect, it, vi } from "vitest";
import { POST as create } from "@/app/api/availability-requests/route";
import { POST as respond } from "@/app/api/availability-requests/[id]/respond/route";
import type { Impact } from "@/domain/impact";
import { buildRecommendation } from "@/server/recommend";
import { resetDataset, setDisputeStatus, setDowntimeCost } from "@/server/store";
import { api, buyer, login, setupTestDatabase, snapshot } from "@/server/test-db";
import { GET } from "./route";

vi.mock("next/server", () => ({ connection: async () => {} }));
setupTestDatabase();
const supplierId = "s-inegol-ambalaj";
let cookie: string, supplier: string;

beforeAll(async () => {
  cookie = await login("buyer");
  supplier = await login(supplierId);
}, 30000);

async function read(cookie: string): Promise<Impact> {
  const result = await GET(api("/api/impact", cookie));
  expect(result.status).toBe(200);
  return result.json();
}

it("keeps the buyer's figures private and restores the exact six-month history on reset", async () => {
  expect((await GET(api("/api/impact"))).status).toBe(401);
  expect((await GET(api("/api/impact", supplier))).status).toBe(403);
  expect(await read(await login("c2"))).toMatchObject({ avoidedTry: 0, recent: [], sent: 0 });
  const before = await read(cookie);
  expect(before).toMatchObject({ sent: 3, confirmed: 3, avoidedTry: 1008000, medianReplyHours: 9, corrected: 0 });
  expect(before.monthly.map(m => m.avoidedTry)).toEqual([360000, 0, 600000, 432000, 360000, 216000]);
  expect(before.recent).toHaveLength(5);
  expect(before.recent[1]).toMatchObject({ partial: true, confirmedQty: 12000 });
  await setDisputeStatus(buyer, "d-1", "accepted");
  expect((await read(cookie)).corrected).toBe(1);
  await resetDataset(buyer);
  expect(await read(cookie)).toEqual(before);
}, 30000);

it("adds only the confirmed İnegöl plan's avoided downtime via the real request and respond routes", async () => {
  const need = { supplierId, materialId: "m-koli", qty: 2000, neededBy: "2026-12-23" };
  const path = "/api/availability-requests";
  const before = await read(cookie);
  const result = await create(api(path, cookie, need));
  expect(result.status).toBe(200);
  const { id } = await result.json();
  expect(await read(cookie)).toMatchObject({ sent: before.sent + 1, confirmed: before.confirmed, avoidedTry: before.avoidedTry });
  const reply = { status: "confirmed", confirmedQty: 2000, confirmedDispatchDate: "2026-12-21", unitPriceTry: 17.4 };
  const answer = await respond(api(path + "/" + id + "/respond", supplier, reply), { params: Promise.resolve({ id }) });
  expect(answer.status).toBe(200);
  const plan = buildRecommendation(await snapshot(), { ...need, includeNetwork: true, excludeSupplierId: "s-marmara-koli" });
  const cost = plan.candidates.find(c => c.supplierId === supplierId)!.expectedDowntimeCostTry;
  const delta = 1440000 - cost;
  expect(delta).toBeGreaterThan(0);
  const after = await read(cookie);
  expect(after.avoidedTry).toBe(before.avoidedTry + delta);
  expect(after.monthly[5].avoidedTry).toBe(before.monthly[5].avoidedTry + delta);
  expect(after.recent[0]).toMatchObject({ id, supplierName: "İnegöl Ambalaj", confirmedQty: 2000, avoidedTry: delta });
  expect(after.confirmed).toBe(before.confirmed + 1);
  expect(after.medianReplyHours).toBe(6.5);

  // A request for a different date and quantity does not cover this risk.
  const unrelated = await create(api(path, cookie, { ...need, qty: 1500, neededBy: "2026-12-24" }));
  expect(unrelated.status).toBe(200);
  const { id: otherId } = await unrelated.json();
  const other = await respond(api(path + "/" + otherId + "/respond", supplier, { ...reply, confirmedQty: 1500 }),
    { params: Promise.resolve({ id: otherId }) });
  expect(other.status).toBe(200);
  expect(await read(cookie)).toEqual(after);
  await setDowntimeCost(buyer, 350000);
  expect(await read(cookie)).toEqual(after);
}, 30000);
