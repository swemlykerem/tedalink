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
  return { html, plan, facts: factsForModel(plan) };
}

it("keeps the box recommendation and the network score when switching saves money", async () => {
  const { html, plan, facts } = await demoPlan("m-koli", 2000, "s-marmara-koli");
  for (const text of ["Öneri: İnegöl Ambalaj", "%93", "37.900 TL", "1.440.000 TL", "1.438.500 TL", "Önerilen"]) {
    expect(html).toContain(text);
  }
  expect(plan.candidates[1]).toMatchObject({ supplierId: "s-sakarya-karton", score: { score: 94, deliveries: 39 } });
  expect(facts).toContain("T1 (1. sırada)");
});

it("shows the bolt supplier as an alternative and advises waiting in both explanations", async () => {
  const { html, plan, facts } = await demoPlan("m-civata", 30000, "s-yivkent");
  expect(html).toContain("Yivkent Bağlantı beklenirse 480.000 TL, en iyi alternatif 1.129.500 TL");
  expect(html).toContain("Alternatifler");
  expect(html).toContain("Sıkıyiv Metal");
  expect(html).not.toMatch(/Önerilen|Olası kazanç|≈ -|Öneri:/);
  for (const explanation of [plan.rationale, facts]) {
    expect(explanation).toContain("Beklemek daha ucuz");
    expect(explanation).toContain("480.000 TL");
    expect(explanation).toContain("1.129.500 TL");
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
  expect(html).toContain("B planı hazırlanıyor");
  expect(html).not.toContain("Anladığım ihtiyaç");
});

it("shows the downtime and freight saving alongside the full alternative total", () => {
  const html = render({});
  for (const text of ["16.500 TL", "13.500 TL", "duruş ve nakliye farkı", "2–3 gün", "%86",
    "20 Ara 2026", "22 Ara 2026", "Hemen sor", "Sepete ekle", "Kutu B beklenirse", "Kutu A ile", "Şablon açıklama", best.facts[0]]) {
    expect(html).toContain(text);
  }
  expect(html).toContain("Nasıl hesaplandı?");
});

it("shows known cover above the comparison, including zero days and empty results", () => {
  const html = render({ stockCoverDays: 1, downtimeFrom: "2026-12-21" });
  expect(html.split("Olası kazanç")[0]).toContain("Stok 1 gün yeter; malzeme gelmezse hat 21 Ara 2026 günü durur.");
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
  expect(html).not.toContain("Olası kazanç");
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
  expect(html).not.toContain("Olası kazanç");
});
