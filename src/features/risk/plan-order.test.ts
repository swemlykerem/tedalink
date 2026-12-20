import { sql } from "drizzle-orm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { POST as create } from "@/app/api/availability-requests/route";
import { POST as place } from "@/app/api/availability-requests/[id]/order/route";
import { POST as respond } from "@/app/api/availability-requests/[id]/respond/route";
import { GET as deliveries } from "@/app/api/deliveries/route";
import { GET as impact } from "@/app/api/impact/route";
import { PATCH as advance } from "@/app/api/orders/stages/route";
import { GET as overview } from "@/app/api/overview/route";
import { POST as recommend } from "@/app/api/recommend/route";
import { Results } from "@/features/assistant/Results";
import { TrackedDeliveryTable } from "@/features/deliveries/DeliveryTable";
import { selectDeliveries } from "@/features/deliveries/filters";
import { stages, trackingPath, type TrackedOrder } from "@/features/deliveries/stages";
import type { DeliveriesResponse, OverviewResponse, RecommendResponse } from "@/lib/api-types";
import { database } from "@/server/db/client";
import { api, login, setupTestDatabase } from "@/server/test-db";
import { RiskCentre } from "./RiskCentre";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("siparis=po-41") }));
vi.mock("@/features/session/SessionProvider", () => ({ useMember: () => ({ me: { role: "member" } }) }));
setupTestDatabase();

async function read<T>(response: Promise<Response>): Promise<T> {
  const result = await response;
  expect(result.status).toBe(200);
  return result.json();
}

it("replaces Marmara's declined order with SP-403 and reconciles the receipt with quarterly impact", async () => {
  const buyer = await login("buyer");
  const supplierId = "s-inegol-ambalaj";
  const supplier = await login(supplierId);
  const home = () => read<OverviewResponse>(overview(api("/api/overview", buyer)));
  const render = (data: OverviewResponse) => renderToStaticMarkup(createElement(RiskCentre, data));
  const list = async (label: string) => {
    const data = await read<DeliveriesResponse & { orders: TrackedOrder[] }>(deliveries(api("/api/deliveries", buyer)));
    const row = data.rows.find(r => r.orderId === "po-41")!;
    expect(row).toMatchObject({ status: "preparing", lateDays: 0 });
    const html = renderToStaticMarkup(createElement(TrackedDeliveryTable, {
      rows: [row], tracking: {
        data, orders: data.orders, byId: new Map(data.orders.map(o => [o.orderId, o])),
        reload: vi.fn(), loading: false, error: null,
      },
    }));
    const [table, detail] = html.split("<dialog");
    expect(table).toContain(label);
    expect(detail).toContain(label);
    return selectDeliveries(data.rows, "all", "").counts;
  };
  const before = await home();
  const original = before.risks.find(r => r.orderId === "po-41")!;
  const { materialId, qty, neededBy } = original.prefill;
  expect(original.reason).toBe("Marmara Koli müsaitlik talebini reddetti.");
  const clean = render(before);
  expect(clean).toContain("Bugün 5 sipariş seni bekliyor");
  expect(clean).toContain("Toplam duruş riski 1.920.000 TL (tahmini)");
  expect(clean).toContain("Hat durur: 21 Ara 2026");
  expect(clean).toContain("Hat durur: 26 Ara 2026");
  const counts = await list("Tedarikçi gönderemiyor");

  // Match the live order number in this test's isolated in-memory database.
  await (await database()).execute(sql`select setval(pg_get_serial_sequence('availability_requests', 'sequence'), 402)`);
  const path = "/api/availability-requests";
  const { id } = await read<{ id: string }>(create(api(path, buyer, { supplierId, materialId, qty, neededBy })));
  const context = { params: Promise.resolve({ id }) };
  await read(respond(api(`${path}/${id}/respond`, supplier, {
    status: "confirmed", confirmedQty: 2000, confirmedDispatchDate: "2026-12-21", unitPriceTry: 17.4,
  }), context));
  expect((await home()).risks[0].expectedDowntimeCostTry).toBe(1440000);
  const { orderId } = await read<{ orderId: string }>(place(api(`${path}/${id}/order`, buyer, undefined, "POST"), context));
  expect(orderId).toBe("SP-403");
  const placed = await home();
  expect(placed.risks.find(r => r.orderId === "po-41")).toMatchObject({
    covered: true, expectedDelayDays: 0, expectedDowntimeCostTry: 0,
    reason: "Marmara Koli müsaitlik talebini reddetti. Alternatif sipariş verildi: İnegöl Ambalaj, 2.000 koli.",
  });
  const pending = render(placed);
  expect(pending).toContain("teslim 22 Ara");
  expect(pending).toContain("Bugün 4 sipariş seni bekliyor");
  expect(pending).toContain("Toplam duruş riski 480.000 TL (tahmini)");
  for (let step = 1; step < stages.length; step++) {
    const receipt = stages[step] === "delivered";
    await read(advance(api(trackingPath, receipt ? buyer : supplier, {
      orderId, from: stages[step - 1], stage: stages[step], ...(receipt && { receivedQty: qty }),
    }, "PATCH")));
  }
  const after = await home();
  expect(after.kpis).toMatchObject({ atRiskValueTry: 151403 - 33800, openOrders: 5, lateOpenOrders: 3 });
  expect(after.risks.filter(r => !r.covered)).toHaveLength(4);
  const html = render(after);
  expect(html).toContain("Bugün 4 sipariş seni bekliyor");
  expect(html).toContain("Toplam duruş riski 480.000 TL (tahmini)");
  expect(html).toContain("1 sipariş alternatif siparişle karşılandı");
  expect(html).toContain("teslim edildi 20 Ara");
  const card = html.split('id="uyarilar"')[1].split("</li>").find(item => item.includes("Marmara Koli"))!;
  expect(card).toContain("Alternatif siparişle karşılandı");
  expect(card).toMatch(/href="\/deliveries\?siparis=SP-403"[^>]*>Siparişi izle/);
  expect(card).not.toMatch(/Beklenen duruş|Tahmini duruş maliyeti|Alternatif bul/);
  expect(await list("Alternatif siparişle karşılandı")).toEqual({ ...counts, all: counts.all + 1, delivered: counts.delivered + 1 });
  expect(await read(impact(api("/api/impact", buyer)))).toMatchObject({ avoidedTry: 2448000 });
  const result = await read<RecommendResponse>(recommend(api("/api/recommend", buyer, { ...original.prefill, explain: false })));
  const results = renderToStaticMarkup(createElement(Results, {
    recommendation: result.recommendation, material: result.material!, today: after.today,
  }));
  expect(results.match(/Bu ihtiyaç için alternatif sipariş verildi:/g)).toHaveLength(1);
  expect(results).toMatch(/href="\/deliveries\?siparis=SP-403"[^>]*>İnegöl Ambalaj, 2.000 koli \(SP-403\)\./);
  expect(results).toContain("Sepete ekle");
}, 30000);
