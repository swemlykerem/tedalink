import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { Candidate, Dataset, Recommendation } from "@/domain/types";
import { best, material, recommendation } from "@/features/store/fixtures";
import { factsForModel } from "@/server/ai";
import { recommend } from "@/server/recommend";
import seed from "../../../data/dataset.json";
import { Assistant } from "./Assistant";
import { parsePrefill } from "./helpers";
import { Results } from "./Results";

function render(overrides: Partial<Recommendation>) {
  return renderToStaticMarkup(createElement(Results, {
    material, today: "2026-12-20", recommendation: { ...recommendation, ...overrides },
  }));
}

async function demoPlan(materialId: string, qty: number, excludeSupplierId: string) {
  const data = structuredClone(seed) as Dataset;
  const result = await recommend(data, { materialId, qty, excludeSupplierId, neededBy: "2026-12-23", explain: false });
  const plan = result.recommendation!;
  const html = renderToStaticMarkup(createElement(Results, {
    material: result.material!, today: data.today, recommendation: plan,
  }));
  return { html, plan, facts: factsForModel(plan, data.today) };
}

it("keeps the dyeing shortlist, explanation and anonymised model facts honest", async () => {
  const data = structuredClone(seed) as Dataset;
  const result = await recommend(data, { materialId: "m-kaplama", qty: 800, neededBy: "2026-12-24" });
  const plan = result.recommendation!;
  const html = render(plan);
  expect(plan.aiUsed).toBe(false);
  expect(plan.candidates[0]).toMatchObject({
    supplierName: "İzmit Boya Terbiye", approval: "approved", freight: { vehicleType: "van", costTry: 7250 },
  });
  expect(html).toContain("Öneri: İzmit Boya Terbiye");
  expect(html).toContain("Reaktif boyama");
  expect(html).not.toContain("cinko-nikel");
  expect(html).toContain("Müşteri onayı gerekir");
  expect(html).toContain("kamyonet");
  const facts = factsForModel(plan, data.today);
  expect(facts).not.toContain(plan.candidates[0].supplierName);
  expect(facts).toContain("tarih ve miktar uygun görünüyor");
  expect(plan.rationale).toContain("İzmit Boya Terbiye");
  expect(plan.rationale).toContain("%87");
  expect(plan.rationale).toContain("64.002 TL");
});

it("withholds the recommendation if even the fastest dyehouse cannot make the date", async () => {
  const data = structuredClone(seed) as Dataset;
  const result = await recommend(data, { materialId: "m-kaplama", qty: 800, neededBy: data.today });
  const plan = result.recommendation!;
  const html = render(plan);
  expect(html).toContain("Hiçbiri tam yetişmiyor");
  expect(html).toContain(plan.candidates[0].supplierName + " ile miktarı ve tarihi teyit et");
  expect(html.match(/En iyi seçenek/g)).toHaveLength(1);
  expect(html).not.toMatch(/Öneri:|Önerilen|gerçek alternatif/);
  expect(factsForModel(plan, data.today)).toContain("Tedarikçi önerme");
  expect(plan.rationale).toContain("Hiçbir firma tarih ve miktarı birlikte karşılamıyor");
});

it("does not print raw material and supplier ids while resolving a prefilled request", () => {
  const prefill = { materialId: "m-koli", qty: 2000, neededBy: "2026-12-23", excludeSupplierId: "s-marmara-koli" };
  const html = renderToStaticMarkup(createElement(Assistant, { prefill }));
  expect(html).toContain("Mevcut tedarikçi");
  expect(html).not.toMatch(/>m-koli<|s-marmara-koli/);
});

it("matches the company type to the offer by supplier id", () => {
  const html = renderToStaticMarkup(createElement(Results, {
    material, today: "2026-12-20", recommendation,
    suppliers: [{ id: "other", companyType: "distributor" }, { id: best.supplierId, companyType: "subcontractor" }],
  }));
  expect(html).toContain("Bursa · 100 km · Fason işleyici");
  expect(html).not.toContain("Distribütör");
});

it("shows same-city distance on the card and freight line and keeps positive distances", () => {
  const html = render({ candidates: [{ ...best, freight: { ...best.freight, distanceKm: 0 } }] });
  expect(html).toContain("Bursa · aynı şehir");
  expect(html).toContain("parsiyel, aynı şehir");
  expect(html).not.toContain("0 km");
  expect(render({})).toContain("Bursa · 100 km");
});

it("keeps the box recommendation and the network score when switching saves money", async () => {
  const { html, plan, facts } = await demoPlan("m-koli", 2000, "s-marmara-koli");
  const comparison = html.split("</section>")[0];
  expect(comparison).toContain("Beklemeye göre olası kazancın");
  expect(comparison.match(/Duruş \+ ek nakliye/g)).toHaveLength(2);
  expect(comparison).toMatch(/İnegöl Ambalaj ile<\/p>.*?Duruş \+ ek nakliye<\/p><\/div><span[^>]*>1\.800 TL/);
  expect(comparison).toMatch(/İnegöl Ambalaj · Malzeme dahil beklenen toplam<\/dt><dd[^>]*>38\.200 TL/);
  for (const text of ["Öneri: İnegöl Ambalaj", "%95", "38.200 TL", "1.440.000 TL", "1.438.200 TL", "Önerilen"]) {
    expect(html).toContain(text);
  }
  expect(html.match(/Nasıl hesaplandı\?/g)).toHaveLength(plan.candidates.length);
  for (const [index, distanceKm, minimumAdjustment] of [[0, 52, 934], [1, 167, 785]]) {
    const { freight } = plan.candidates[index];
    expect(freight).toMatchObject({
      distanceKm, chargeableKg: 1600, returnLoad: index === 1, costTry: 1800, breakdown: { minimumAdjustment },
    });
    expect(html).toContain(`Nakliye · parsiyel asgari ücret 1.800 TL (${distanceKm} km)`);
  }
  expect(html.match(/<p>parsiyel asgari ücret 1\.800 TL<\/p>/g)?.length).toBeGreaterThanOrEqual(2);
  for (const label of ["Hazırlık (P50–P80)", "25 geçmiş teslimattan", "mesafeden tahmin", "Boş dönüş",
    "Dönüşte başka yük varsaydık", "Yakıt", "Otoyol ve köprü", "Şoför", "Araç sabit gideri", "Aşınma",
    "Yükleme ve boşaltma", "Kâr payı", "Taban fiyat farkı", "934 TL", "Toplam", "22 Ara 2026 – 23 Ara 2026"]) {
    expect(html).toContain(label);
  }
  expect(plan.candidates[1]).toMatchObject({ supplierId: "s-sakarya-karton", score: { score: 94, deliveries: 39 } });
  expect(facts).toContain("T1 (1. sırada)");
});

it("explains historical overruns when the supplier confirms dispatch", () => {
  const leadTime = { ...best.leadTime, confirmedDispatchDate: "2026-12-21" };
  const html = render({ candidates: [{ ...best, leadTime }] });
  expect(html).toContain("Onaylanan sevk tarihini (21 Ara 2026) ve 3 sevkteki gecikmeleri esas aldık.");
});

it("shows the button supplier as an alternative and advises waiting in both explanations", async () => {
  const { html, plan, facts } = await demoPlan("m-civata", 30000, "s-yivkent");
  expect(html).toContain("Yivkent Aksesuar beklenirse 480.000 TL, en iyi alternatif 841.800 TL");
  expect(html).toContain("Alternatifler");
  expect(html).toContain("Sıkıyiv Düğme");
  expect(html).toContain("Düğme presi");
  expect(html).not.toContain("soguk-dovme");
  expect(html).not.toMatch(/Önerilen|olası kazancın|≈ -|Öneri:/);
  for (const explanation of [plan.rationale, facts]) {
    expect(explanation).toContain("Beklemek daha ucuz");
    expect(explanation).toContain("480.000 TL");
    expect(explanation).toContain("841.800 TL");
    expect(explanation).toContain("bekle ve erken veya kısmi sevkiyat iste");
    expect(explanation).not.toContain("Sıkıyiv");
  }
  expect(facts).toContain("MEVCUT");
  expect(facts).not.toContain("Yivkent");
});

it("prefills a sentence from search and immediately shows the pending request", () => {
  const text = "23 Aralık için 100 koli lazım";
  const prefill = parsePrefill(new URLSearchParams({ text }));
  const html = renderToStaticMarkup(createElement(Assistant, { prefill }));
  expect(html).toContain(`>${text}</textarea>`);
  expect(html).toContain("Alternatifler hesaplanıyor");
  expect(html).not.toContain("Anladığım ihtiyaç");
});

it("shows the downtime and freight saving alongside the full alternative total", () => {
  const html = render({});
  for (const text of ["16.500 TL", "13.500 TL", "Duruş ve ek nakliye farkı", "2–3 gün", "%86",
    "20 Ara 2026", "22 Ara 2026", "Hemen sor", "Sepete ekle", "Kutu B beklenirse", "Kutu A ile", "Şablon açıklama", best.facts[0]]) {
    expect(html).toContain(text);
  }
  expect(html).toContain("Nasıl hesaplandı?");
});

it("shows known cover above the comparison, including zero days and empty results", () => {
  const html = render({ stockCoverDays: 1, downtimeFrom: "2026-12-21" });
  expect(html.split("Beklemeye göre olası kazancın")[0]).toContain("Stok 1 gün yeter; malzeme gelmezse hat 21 Ara 2026 günü durur.");
  expect(render({ stockCoverDays: 0, candidates: [] })).toContain("Stok 0 gün yeter");
  expect(render({ stockCoverDays: null })).not.toContain("malzeme gelmezse");
});

it("keeps quote-only costs unknown and puts the fourth supplier in the disclosure", () => {
  const network: Candidate = {
    ...best, relation: "network", score: { ...best.score, scope: "network", distinctBuyers: 3 },
    materialCostTry: null, unitPriceTry: null, expectedTotalCostTry: null, flags: ["price-unknown"],
  };
  const html = render({
    baseline: null, aiUsed: true,
    candidates: [1, 2, 3, 4].map((n) => ({ ...network, supplierId: String(n), supplierName: `Aday ${n}` })),
  });
  const comparison = render({ candidates: [network] }).split("</section>")[0];
  expect(comparison).toMatch(/Malzeme dahil beklenen toplam<\/dt><dd[^>]*>Teklif gerekli/);
  expect(html).not.toContain("Beklemeye göre olası kazancın");
  expect(html).toContain("Claude ile yazıldı");
  expect(html).toContain("Ağ puanı");
  expect(html).toContain("Teklif gerekli");
  expect(html.match(/Sepete ekle/g)).toHaveLength(4);
  expect(html).toMatch(/<details(?![^>]* open)[^>]*><summary[^>]*>Diğer adaylar \(1\).*Aday 4.*<\/details>/);
  expect(html.split("Diğer adaylar")[0]).not.toContain("Aday 4");
  expect(html.match(/Önerilen/g)).toHaveLength(1);
});

it("has an empty state when no alternative exists", () => {
  const html = render({ candidates: [] });
  expect(html).toContain("Uygun tedarikçi bulunamadı");
  expect(html).not.toContain("Beklemeye göre olası kazancın");
});
