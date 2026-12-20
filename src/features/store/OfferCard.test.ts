import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { Candidate } from "@/domain/types";
import { useCart } from "@/features/cart/store";
import { best, item, material, recommendation } from "./fixtures";
import { OfferCard, SupplierDemoLink, Warnings } from "./OfferCard";

vi.mock("@/features/cart/store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/features/cart/store")>(), useCart: vi.fn(() => []),
}));
const useMember = vi.hoisted(() => vi.fn(() => ({ me: { organization: { isDemo: false } } })));
vi.mock("@/features/session/SessionProvider", () => ({ useMember }));

function render(candidate: Candidate = best) {
  return renderToStaticMarkup(createElement(OfferCard, {
    candidate, material, request: recommendation.request, today: "2026-12-20", recommended: true,
  }));
}

it("shows price, arrival from P50, freight and actions", () => {
  const html = render();
  for (const text of ["Önerilen", "/suppliers/s1", "13.500 TL", "5,00 TL / koli", "Nakliye 2.500 TL (parsiyel, 100 km)",
    "22 Ara 2026", "2–3 gün", "%86 zamanında", "(12 teslimat)", "Sepete ekle", "Hemen sor"]) {
    expect(html).toContain(text);
  }
});

it("shows the trip vehicle and charge before opening offer details", () => {
  const html = render({ ...best, freight: { ...best.freight, vehicleType: "truck" } });
  expect(html.split("Teklif ayrıntıları")[0]).toContain("Nakliye 2.500 TL (parsiyel, 100 km) · kamyon");
});

it("shows the named shortcut only between example accounts", () => {
  const props = { supplierId: "s-inegol-ambalaj", supplierName: "İnegöl Ambalaj" };
  expect(renderToStaticMarkup(createElement(SupplierDemoLink, props))).toBe("");
  const example = { me: { organization: { isDemo: true } } };
  useMember.mockReturnValueOnce(example).mockReturnValueOnce(example);
  const html = renderToStaticMarkup(createElement(SupplierDemoLink, props));
  expect(html).toContain("İnegöl Ambalaj olarak yanıtla →");
  expect(html).toContain("/demo/gecis?hesap=s-inegol-ambalaj&amp;sonra=/tedarikci/talepler");
  expect(renderToStaticMarkup(createElement(SupplierDemoLink, { ...props, supplierId: "s-sakarya-karton" }))).toBe("");
});

it("renders the three summary tiles", () => {
  const html = render();
  for (const label of ["Ne zaman", "Beklenen toplam", "Duruş riski"]) expect(html).toContain(label);
});

it("shows zero downtime as Yok", () => {
  expect(render({ ...best, expectedDowntimeCostTry: 0 })).toContain(">Yok<");
});

it("shows one priority warning with a count and keeps capacity in details", () => {
  const html = render({ ...best, flags: ["low-data", "price-unknown", "capacity-insufficient"] });
  expect(html).toContain("Kapasite yetersiz");
  expect(html).toContain("+2");
  expect(html).toContain("Teyitli");
});

it("keeps freight visible without presenting unknown costs as a total", () => {
  const html = render({ ...best, unitPriceTry: null, materialCostTry: null, expectedTotalCostTry: null,
    flags: ["price-unknown"] });
  expect(html).toContain("Teklif gerekli");
  expect(html).toContain("Fiyat bilinmiyor");
  expect(html).toContain("Nakliye 2.500 TL");
  expect(html).not.toContain("TL / koli");
  expect(html).not.toContain("13.500 TL");
});

it.each([
  ["too-few-buyers", "En az 3 alıcı gerekir"], ["no-deliveries", "Teslimat yok"],
] as const)("explains a hidden score (%s)", (hiddenReason, label) => {
  const html = render({ ...best, score: { ...best.score, score: null, hiddenReason } });
  expect(html).toContain(label);
  expect(html).not.toContain("(12 teslimat)");
});

it("links to the basket only for the exact supplier and material pair", () => {
  vi.mocked(useCart).mockReturnValueOnce([{ ...item, materialId: "m2" }]).mockReturnValueOnce([item]);
  expect(render()).toContain("Sepete ekle");
  const html = render();
  expect(html).toContain("Sepette · Sepete git");
  expect(html).toContain('href="/sepet"');
  expect(html).not.toContain("Sepete ekle");
});

it("makes the warning row a closed toggle and renders nothing without warnings", () => {
  const html = renderToStaticMarkup(createElement(Warnings, { flags: ["misses-date", "price-unknown"] }));
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain("Uyarıları göster");
  expect(html).toContain("Tarihi kaçırabilir");
  expect(html).toContain("+1");
  expect(html).not.toContain("Geçmiş teslim sürelerine göre");
  expect(renderToStaticMarkup(createElement(Warnings, { flags: [] }))).toBe("");
});
