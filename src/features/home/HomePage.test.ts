import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import HomePage from "@/app/(uretici)/uretici/page";
import type { OverviewResponse } from "@/lib/api-types";
import { useApi } from "@/lib/client";

vi.mock("@/lib/client", () => ({ useApi: vi.fn() }));

const overview: OverviewResponse = {
  today: "2026-12-20",
  company: {
    id: "c1", name: "Kuzey", sector: "Tekstil",
    location: { city: "Bursa", lat: 40, lon: 29 }, downtimeCostPerDayTry: 2000,
  },
  kpis: { onTimeRate90d: null, openOrders: 0, lateOpenOrders: 0, atRiskValueTry: 0, suppliersTracked: 0 },
  alerts: [], risks: [], onTimeTrend: [], aiAvailable: false,
};

const order: OverviewResponse["risks"][number] = {
  orderId: "o1", supplierId: "s1", supplierName: "Kıyı", materialId: "m1",
  materialName: "Fermuar", unit: "adet", qty: 2000, promisedDeliveryDate: "2026-12-18",
  status: "late", reason: "Teslimat gecikti.", stockCoverDays: 1, downtimeFrom: "2026-12-21",
  expectedDelayDays: 2, expectedArrival: "2026-12-23", expectedDowntimeCostTry: 4000,
  prefill: { materialId: "m1", qty: 2000, neededBy: "2026-12-23", excludeSupplierId: "s1" },
};

function renderHome(data: OverviewResponse | null, error: string | null = null) {
  vi.mocked(useApi).mockImplementation((path) => path === "/api/overview"
    ? { data, error, loading: !data && !error, reload: vi.fn() }
    : path === "/api/impact"
    ? { data: { avoidedTry: 1234567 }, error: null, loading: false, reload: vi.fn() }
    : { data: { materials: [] }, error: null, loading: false, reload: vi.fn() });
  return renderToStaticMarkup(createElement(HomePage));
}

it("links both the impact shortcut and the quarter estimate to the buyer report", () => {
  const html = renderHome(overview);
  expect(html.match(/href="\/kazanim"/g)).toHaveLength(2);
  expect(html).toContain("Kazanımın");
  expect(html).toContain("1.234.567 TL");
});

it("renders the greeting, shortcuts and actionable empty states without fabricating a rate", () => {
  const html = renderHome(overview);
  expect(html).toContain("İyi çalışmalar, Kuzey");
  expect(html.match(/Tedarik Asistanı/g)).toHaveLength(2);
  expect(html).toContain("Alternatif bul");
  expect(html).toContain("20 Aralık 2026 Pazar");
  expect(html).toContain('href="/deliveries?durum=gecikti"');
  expect(html).toContain('href="/sepet"');
  expect(html).toContain('id="uyarilar"');
  expect(html).toContain('href="/ice-aktar"');
  expect(html).toContain("Sipariş geçmişini yükle");
  expect(renderHome({ ...overview, kpis: { ...overview.kpis, suppliersTracked: 1 } }))
    .toContain("Bugün dikkat isteyen sipariş yok");
  expect(html).toContain("Bu dönemde teslimat yok");
  expect(html).toContain("Henüz malzeme yok");
  expect(html).toContain("Henüz tamamlanan teslimat yok.");
  expect(html).not.toContain("gönderemiyor");
});

it("uses the same replacement deadline and excluded supplier for both plan links", () => {
  const html = renderHome({
    ...overview,
    risks: [order],
  });
  expect(html).toContain("Bugün 1 sipariş seni bekliyor");
  expect(html).toContain(">Alternatifi gör</a>");
  expect(html).not.toContain("Siparişi izle");
  expect(html).toContain("Toplam duruş riski 4.000 TL");
  expect(html).toContain("Hat durur: 21 Ara 2026");
  expect(html).toContain("Kıyı · Fermuar · 2.000 adet · 23 Ara 2026");
  expect(html.match(/neededBy=2026-12-23&amp;excludeSupplierId=s1/g)).toHaveLength(2);
  expect(html).toContain('href="/suppliers/s1"');
  expect(html).toContain('aria-label="Önceki slayt"');
  expect(html).toContain('aria-label="Sonraki slayt"');
});

it("replaces the hero recommendation with the placed order and its delivery date", () => {
  const placed = { orderId: "SP-1", supplierName: "İnegöl Ambalaj", qty: 2000, expectedArrival: "2026-12-22" };
  const risks: OverviewResponse["risks"] = [{ ...order, materialName: "Oluklu koli", unit: "koli", planOrders: [placed] }];
  const hero = renderHome({ ...overview, risks }).split('id="uyarilar"')[0];
  expect(hero).toContain("Alternatif sipariş verildi · İnegöl Ambalaj · 2.000 koli · teslim 22 Ara");
  expect(hero).toMatch(/href="\/deliveries\?siparis=SP-1"[^>]*>Siparişi izle<\/a>/);
  expect(hero).not.toContain(">Alternatifi gör</a>");
  expect(hero).not.toContain("excludeSupplierId=s1");
});

it("totals downtime across the same rows and links to settings instead of pricing at zero cost", () => {
  const risks = [order, { ...order, orderId: "o2", expectedDowntimeCostTry: 2000 }];
  expect(renderHome({ ...overview, risks })).toContain("Toplam duruş riski 6.000 TL");
  const html = renderHome({ ...overview, risks, company: { ...overview.company, downtimeCostPerDayTry: 0 } });
  expect(html).toContain("Bugün 2 sipariş seni bekliyor");
  expect(html).toContain("Günlük duruş maliyetini girersen riskleri TL olarak gösteririz.");
  expect(html).toContain('href="/hesabim/ayarlar"');
  expect(html).toContain("Beklenen duruş: 2 gün");
  expect(html).not.toContain("4.000 TL");
  expect(html).not.toContain("Toplam duruş riski");
});

it("explains covered delays and keeps the stock-out date without a zero cost or zero days", () => {
  const covered = { ...order, expectedDelayDays: 0, expectedDowntimeCostTry: 0,
    stockCoverDays: 6, downtimeFrom: "2026-12-26" };
  const row = renderHome({ ...overview, risks: [covered] }).split('id="uyarilar"')[1].split("</ul>")[0];
  expect(row).toContain("Duruş beklenmiyor");
  expect(row).toContain("Stok 26 Ara 2026 tarihine kadar yetiyor.");
  expect(row).toContain("Hat durur: 26 Ara 2026");
  expect(row).not.toMatch(/0 TL|0 gün|Beklenen duruş/);
  const unknown = renderHome({ ...overview, risks: [{ ...covered, stockCoverDays: null }] });
  expect(unknown).not.toMatch(/Stok 26 Ara|Hat durur:|Beklenen duruş:/);
});

it("keeps the catalog and editorial links usable while the overview loads or fails", () => {
  expect(renderHome(null)).toContain("Yükleniyor");
  const html = renderHome(null, "Failed to fetch");
  expect(html).toContain("Tekrar dene");
  expect(html).toContain("Sunucuya ulaşılamadı.");
  expect(html).toContain('href="/malzemeler"');
  expect(html).toContain('href="/assistant"');
});
