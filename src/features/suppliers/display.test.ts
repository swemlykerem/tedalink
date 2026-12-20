import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { CapacityEntry, SupplierScore } from "@/domain/types";
import type { SupplierDetailResponse, SupplierListItem } from "@/lib/api-types";
import { MaterialsTable } from "./MaterialsTable";
import { SupplierCard } from "./SupplierCard";
import { SupplierDetail } from "./SupplierDetailPage";
import { getSupplierDetail, getSuppliers } from "@/server/queries";
import type { Dataset } from "@/domain/types";
import seed from "../../../data/dataset.json";
import { ScoreCard, ScoreCell } from "./Scores";
import { capacityLines, filterSuppliers, scoreBars } from "./display";
import { approvals, confidence, disputeStatuses, relations } from "./messages";

const hidden: SupplierScore = {
  supplierId: "s1", scope: "network", score: null, breakdown: null, deliveries: 17,
  confidence: "medium", distinctBuyers: 2, hiddenReason: "too-few-buyers",
};

it("filters by relationship without changing API order", () => {
  const own: SupplierListItem = {
    id: "s1", name: "Kuzey", city: "Bursa", categories: [], isSoleProprietorship: false,
    relation: "own", companyScore: null, networkScore: hidden, materials: [], openDisputes: 0,
  };
  const network: SupplierListItem = { ...own, id: "s2", relation: "network" };
  const items = [own, network];
  expect(filterSuppliers(items, "all")).toEqual(items);
  expect(filterSuppliers(items, "own")).toEqual([own]);
  expect(filterSuppliers(items, "network")).toEqual([network]);
  expect(filterSuppliers([], "all")).toEqual([]);
});

it("shows hidden reasons without revealing network delivery counts", () => {
  const html = renderToStaticMarkup(createElement(ScoreCard, { score: hidden, title: "Ağ puanı" }));
  expect(html).toContain("Yetersiz veri");
  expect(html).toContain("En az 3 alıcı gerekir");
  expect(html).not.toContain("17 teslimat");
  expect(renderToStaticMarkup(createElement(ScoreCell, { score: null }))).toContain("Teslimat yok");
  expect(renderToStaticMarkup(createElement(ScoreCell, {
    score: { ...hidden, hiddenReason: "no-deliveries", deliveries: 0 },
  }))).toContain("Teslimat yok");
});

it("preserves a real zero score and the company delivery count", () => {
  const html = renderToStaticMarkup(createElement(ScoreCell, {
    score: { ...hidden, scope: "company", score: 0, hiddenReason: undefined },
  }));
  expect(html).toContain(">0<");
  expect(html).toContain("17 teslimat");
});

it("uses the scoring decay for lateness and displays the raw average in Turkish", () => {
  const breakdown = { onTimeRate: 0.91, avgLateDays: 1.23, quantityAccuracy: 1, qualityAcceptRate: 0.98 };
  const bars = scoreBars(breakdown);
  expect(bars.map((bar) => bar.label)).toEqual([
    "Zamanında teslim", "Gecikme (ort. 1,2 gün)", "Miktar doğruluğu", "Kalite kabul",
  ]);
  expect(bars.map((bar) => bar.value)).toEqual([0.91, Math.exp(-1.23 / 3), 1, 0.98]);
  expect(scoreBars({ ...breakdown, avgLateDays: 0 })[1].value).toBe(1);
});

it("uses the Turkish labels for each approval, dispute, relation and confidence", () => {
  expect(Object.values(approvals).map((item) => item.label))
    .toEqual(["Onaylı", "Onay bekliyor", "Onaysız", "—"]);
  expect(Object.values(disputeStatuses).map((item) => item.label))
    .toEqual(["Açık", "Kabul edildi", "Reddedildi"]);
  expect(relations.own).toEqual({ label: "Kendi tedarikçin", variant: "info" });
  expect(relations.network).toEqual({ label: "Ağdan", variant: "neutral" });
  expect(confidence).toEqual({ low: "Düşük güven", medium: "Orta güven", high: "Yüksek güven" });
});

it("orders and limits the supplied weeks and preserves declared zero capacity", () => {
  const week: CapacityEntry = {
    supplierId: "s1", materialId: "m1", weekStart: "2026-12-21", updatedAt: "2026-12-20",
    availableQty: 3000, source: "supplier-confirmed",
  };
  const entries: CapacityEntry[] = [
    { ...week, weekStart: "2027-01-04" }, week,
    { ...week, weekStart: "2026-12-28", availableQty: 0, source: "supplier-declared" },
  ];
  expect(capacityLines(entries, "koli").map((line) => line.text))
    .toEqual(["21 Ara: 3.000 koli · teyitli", "28 Ara: 0 koli · beyan"]);
  expect(entries[0].weekStart).toBe("2027-01-04");
  expect(capacityLines([], "koli")).toEqual([]);
});

it("labels a subcontractor on both the supplier card and detail page", () => {
  const data = structuredClone(seed) as Dataset;
  const supplier = getSuppliers(data).items.find(item => item.companyType === "subcontractor")!;
  const detail = getSupplierDetail(data, supplier.id);
  expect(renderToStaticMarkup(createElement(SupplierCard, { supplier }))).toContain("Fason işleyici");
  expect(renderToStaticMarkup(createElement(SupplierDetail, { ...detail, reload: () => {} })))
    .toContain("Fason işleyici");
});

it("only titles a populated product section and keeps company information", () => {
  const detail = getSupplierDetail(structuredClone(seed) as Dataset, "s-inegol-ambalaj");
  const render = (capabilities: string[], materials = detail.materials) =>
    renderToStaticMarkup(createElement(SupplierDetail, {
      ...detail, supplier: { ...detail.supplier, capabilities }, materials, reload: () => {},
    }));
  expect(render([])).not.toContain("Ürün ve hizmetler");
  expect(render([])).toContain("Firma bilgileri");
  expect(render(["baski"], [])).not.toContain("Ürün ve hizmetler");
  expect(render(["baski"])).toContain("Ürün ve hizmetler");
  expect(render(["baski"])).toContain("Baskı");
});

it("keeps missing prices distinct from free materials", () => {
  const html = renderToStaticMarkup(createElement(MaterialsTable, {
    materials: [null, 0].map<SupplierDetailResponse["materials"][number]>((lastUnitPriceTry, index) => ({
      material: {
        id: String(index), name: "Koli", unit: "koli", category: "packaging",
        unitWeightKg: 1, unitVolumeDm3: 1, requiresApproval: false,
      },
      statedPrepDays: 3, capacity: [], approval: "approved", lastUnitPriceTry,
    })),
  }));
  expect(html).toContain("3 iş günü");
  expect(html).toContain('href="/malzeme/0"');
  expect(html).toContain('href="/malzeme/1"');
  expect(html.match(/>Malzemeyi gör<\/a>/g)).toHaveLength(2);
  expect(html).toContain('aria-label="Malzemeyi gör · Koli"');
  expect(html.match(/0 TL/g)).toHaveLength(1);
  expect(html).toContain(">—<");
});
