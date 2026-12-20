import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { PortalResponse } from "@/lib/api-types";
import { SupplierHome } from "@/features/supplier-home/SupplierHome";
import { Disputes } from "./Disputes";
import { Requests } from "./Requests";
import { Score, ScoreBasis } from "./Score";

const request: PortalResponse["requests"][number] = {
  id: "r1", supplierId: "s1", materialId: "m1", materialName: "Koli", unit: "adet",
  companyId: "c1", companyName: "Alıcı A", qty: 2000, neededBy: "2026-12-23",
  createdAt: "2026-12-19", status: "pending",
};
const confirmed: typeof request = {
  ...request, id: "r2", companyName: "Alıcı B", status: "confirmed",
  confirmedQty: 1250, confirmedDispatchDate: "2026-12-22",
};
const link = (path: string) => `${path}?supplierId=s1`;
const portal: PortalResponse = {
  today: "2026-12-20",
  supplier: {
    id: "s1", name: "Kutu A", categories: ["packaging"], isSoleProprietorship: false,
    location: { city: "Bursa", lat: 40, lon: 29 },
  },
  requests: [confirmed, request],
  options: [], scoreBasis: [], disputes: [], capacity: [],
  networkScore: {
    supplierId: "s1", score: null, scope: "network", deliveries: 10, distinctBuyers: 2,
    breakdown: null, confidence: "low", hiddenReason: "too-few-buyers",
  },
};
const inbox = { today: portal.today, reload: () => {}, scoreHref: link("/tedarikci/puan") };

it("links to the current supplier and highlights the most urgent request on the home page", () => {
  const html = renderToStaticMarkup(createElement(SupplierHome, { portal, link }));
  expect(html).toContain("Hoş geldin, Kutu A");
  expect(html).toContain("20 Aralık 2026 Pazar");
  expect(html).toContain("Alıcı A 2.000 adet soruyor");
  expect(html).toContain("Koli · İhtiyaç 23 Ara 2026 · 3 gün kaldı");
  expect(html).toContain("Hemen yanıtla");
  expect(html).toContain('href="/tedarikci/talepler?supplierId=s1"');
  expect(html).toContain('href="/tedarikci/puan?supplierId=s1#dayanak"');
  expect(html).toContain('href="/tedarikci/itirazlar?supplierId=s1"');
  expect(html).toContain('href="/yardim#puan"');
});

it("shows the calm banner when only answered requests remain", () => {
  const html = renderToStaticMarkup(createElement(SupplierHome, { portal: { ...portal, requests: [confirmed] }, link }));
  expect(html).toContain("Yeni talep yok");
  expect(html).not.toContain("Hemen yanıtla");
  expect(html).toContain("Puanını gör");
});

it("defaults to pending and pre-fills the requested amount and tomorrow", () => {
  const html = renderToStaticMarkup(createElement(Requests, { ...inbox, requests: portal.requests }));
  expect(html).toContain("Alıcı A");
  expect(html).not.toContain("Alıcı B");
  expect(html).toContain('value="2000"');
  expect(html).toContain('value="2026-12-21"');
  expect(html).toContain("3 gün kaldı");
  expect(html).toContain("bg-amber-50");
  expect(html.match(/<form/g)).toHaveLength(1);
});

it("defaults to all when there is nothing pending and shows the confirmed quantity and date", () => {
  const html = renderToStaticMarkup(createElement(Requests, {
    ...inbox, requests: [confirmed, { ...request, status: "declined" }],
  }));
  expect(html).toContain("Onaylandı: 1.250 adet, sevk 22 Ara 2026");
  expect(html).toContain("Reddedildi");
  expect(html).not.toContain("<form");
});

it("explains a hidden score and omits the breakdown", () => {
  const html = renderToStaticMarkup(createElement(Score, { score: portal.networkScore }));
  expect(html).toContain("Ağ puanın en az 3 alıcı olunca görünür");
  expect(html).not.toContain("<progress");
});

it("displays the network score with its sample, confidence and breakdown", () => {
  const html = renderToStaticMarkup(createElement(Score, { score: {
    supplierId: "s1", score: 90, scope: "network", deliveries: 52, distinctBuyers: 4, confidence: "high",
    breakdown: { onTimeRate: 0.91, avgLateDays: 1.2, quantityAccuracy: 0.93, qualityAcceptRate: 0.96 },
  } }));
  expect(html).toContain("4 alıcı · 52 teslimat");
  expect(html).toContain("Yüksek güven");
  expect(html).toContain("1,2 gün");
  expect(html.match(/<progress/g)).toHaveLength(3);
});

it("shows both quantity and quality issues on a disputable delivery", () => {
  const html = renderToStaticMarkup(createElement(ScoreBasis, {
    reload: () => {}, deliveries: 1,
    scoreBasis: [{
      orderId: "po-41", companyName: "Alıcı A", supplierId: "s1", supplierName: "Kutu A",
      materialId: "m1", materialName: "Koli", qty: 100, unit: "adet", orderDate: "2026-12-12",
      promisedDeliveryDate: "2026-12-14", dispatchDate: "2026-12-14", deliveryDate: "2026-12-15",
      status: "delivered-late", lateDays: 1, quantityIssue: true, rejectedQty: 5, dispute: null,
    }],
  }));
  expect(html).toContain('id="dayanak"');
  expect(html).toContain("Sipariş 41");
  expect(html).not.toContain("po-41");
  expect(html).toContain("Miktar uyuşmuyor");
  expect(html).toContain("5 adet");
  expect(html).toContain("İtiraz et");
});

it("links an empty dispute list to the supplier's score basis", () => {
  const html = renderToStaticMarkup(createElement(Disputes, {
    disputes: [], basisHref: link("/tedarikci/puan") + "#dayanak",
  }));
  expect(html).toContain('href="/tedarikci/puan?supplierId=s1#dayanak"');
});
