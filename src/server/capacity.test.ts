import { beforeEach, describe, expect, it, vi } from "vitest";
import { PUT } from "@/app/api/capacity/route";
import { buildRecommendation } from "./recommend";
import { getPortal } from "./queries";
import { api, login, snapshot, setupTestDatabase } from "./test-db";

vi.mock("next/server", () => ({ connection: async () => {} }));

setupTestDatabase();
let cookie: string;
const put = (body: unknown) => PUT(api("/api/capacity", cookie, body, "PUT"));

beforeEach(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.EACHLABS_API_KEY;
  cookie ??= await login("s-gebze-oluklu");
});

describe("declared capacity", () => {
  it("shows four weeks per material in the supplier panel", async () => {
    const { capacity } = getPortal(await snapshot(), "s-marmara-koli");
    expect(capacity[0].material.id).toBe("m-koli");
    expect(capacity[0].weeks.map(w => w.weekStart)).toEqual(["2026-12-21", "2026-12-28", "2027-01-04", "2027-01-11"]);
    expect(capacity[0].weeks[0]).toMatchObject({ availableQty: 0 });
  });

  it("updates the buyer's ranking input", async () => {
    const response = await put({ supplierId: "s-gebze-oluklu", materialId: "m-koli", weekStart: "2026-12-21", availableQty: 500 });
    expect(response.status).toBe(200);
    const gebze = buildRecommendation(await snapshot(), {
      materialId: "m-koli", qty: 2000, neededBy: "2026-12-23", includeNetwork: true,
    }).candidates.find(c => c.supplierId === "s-gebze-oluklu")!;
    expect(gebze.availability).toMatchObject({ status: "insufficient", availableQty: 500 });
  });

  it("refuses past weeks, non-Mondays, negative quantities and materials not offered", async () => {
    const base = { supplierId: "s-gebze-oluklu", materialId: "m-koli", weekStart: "2026-12-21", availableQty: 10 };
    expect((await put({ ...base, weekStart: "2026-12-14" })).status).toBe(400);
    expect((await put({ ...base, weekStart: "2026-12-22" })).status).toBe(400);
    expect((await put({ ...base, availableQty: -1 })).status).toBe(400);
    expect((await put({ ...base, materialId: "m-rulman" })).status).toBe(400);
    expect((await put({ ...base, supplierId: "s-yok" })).status).toBe(403);
  });
});
