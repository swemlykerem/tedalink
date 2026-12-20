import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { canVerify, certificateStatus, factoryProfile } from "@/domain/trust";
import type { Dataset } from "@/domain/types";
import { Results } from "@/features/assistant/Results";
import { OfferCard } from "@/features/store/OfferCard";
import { best, material, recommendation } from "@/features/store/fixtures";
import { SupplierHome } from "@/features/supplier-home/SupplierHome";
import { SupplierCard } from "@/features/suppliers/SupplierCard";
import { SupplierDetail } from "@/features/suppliers/SupplierDetailPage";
import { getPortal, getSupplierDetail, getSuppliers } from "@/server/queries";
import { recommend } from "@/server/recommend";
import seed from "../../../data/dataset.json";
import { SupplierTrust } from "./SupplierTrust";
import { CertificateForm, ProfileForm } from "./TrustForms";

const data = seed as Dataset;
const { today } = data;
const portal = getPortal(data, "s-inegol-ambalaj");
const { supplier } = portal;
const render = renderToStaticMarkup;
const noop = () => {};

it("seeds complete trade documents with one expired and several expiring certificates", () => {
  const states = data.suppliers.flatMap(s => {
    const documents = s.certificates!;
    const kinds = documents.map(c => c.kind);
    expect(kinds).toContain("ISO 9001");
    if (s.companyType === "subcontractor") expect(kinds).toEqual(expect.arrayContaining(["IATF 16949", "ISO 14001"]));
    if (s.capabilities?.includes("oluklu-kesim")) expect(kinds).toContain("FSC");
    expect(factoryProfile(s.location)?.contactName).toBeTruthy();
    return documents.map(c => {
      expect(canVerify(c, c.validFrom!)).toBe(true);
      expect(Boolean(c.verifiedBy && c.verifiedOn)).toBe(c.source === "verified");
      return certificateStatus(c, today);
    });
  });
  expect(states.filter(s => s === "expired")).toHaveLength(1);
  expect(states.filter(s => s === "expiring").length).toBeGreaterThan(1);
});

it("links the supplier home to the single pending check and hides controls for viewers", () => {
  expect(render(createElement(SupplierHome, { portal, link: href => href }))).toContain('href="/tedarikci/sertifikalar"');
  const page = (editable: boolean) => render(createElement(SupplierTrust, {
    supplier, today, reload: noop, editable, loading: false,
  }));
  const html = page(true);
  expect(html.match(/Doğrulamayı başlat/g)).toHaveLength(1);
  expect(html).toContain("Pilotta doğrulama otomatik kontrol ile yapılır.");
  for (const label of ["ISO 14001", "İnceleniyor", "Sertifika ekle", "Yenile", "Kaldır", "İpek Çınarlı"]) {
    expect(html).toContain(label);
  }
  expect(page(false)).not.toContain("<button");
});

it("offers the full type list, optional document URL and a bounded profile editor", () => {
  const form = { today, cancel: noop, submit: noop, pending: false };
  const html = render(createElement(CertificateForm, form));
  for (const label of ["ISO 9001", "ISO 14001", "IATF 16949", "ISO 45001", "FSC", "TSE", "CE", "Diğer"]) {
    expect(html).toContain(label);
  }
  expect(html).toContain('type="url"');
  const profile = render(createElement(ProfileForm, { ...form, supplier }));
  expect(profile).toContain('maxLength="400"');
  expect(profile).toContain("Fabrika ziyaretine açığız");
});

it("shows public trust and measured facts on the buyer detail and list without edits", () => {
  const item = getSuppliers(data).items.find(row => row.id === supplier.id)!;
  const card = render(createElement(SupplierCard, { supplier: item, today }));
  expect(card).toContain("Doğrulanmış sertifika · 2");
  const detail = getSupplierDetail(data, supplier.id);
  const html = render(createElement(SupplierDetail, { ...detail, reload: noop, today }));
  for (const label of ["Sertifikalar ve güven", "İpek Çınarlı", "Doğrulama · 24 Şub 2025",
    "Kabul edilen itiraz", "17 Şub 2028", "İnceleniyor", "Doğrulanmış sertifika · 2"]) {
    expect(html).toContain(label);
  }
  expect(html).not.toContain("Doğrulamayı başlat");
});

it("shows missing requirements on store cards and preserves Sakarya's Plan B warning and rank", async () => {
  const html = render(createElement(OfferCard, {
    candidate: best, material: { ...material, requiredCertificates: ["FSC"] },
    request: recommendation.request, today, certificates: [],
  }));
  expect(html).toContain("FSC eksik");
  const result = await recommend(structuredClone(data), { materialId: "m-koli", qty: 2000,
    excludeSupplierId: "s-marmara-koli", neededBy: "2026-12-23", explain: false });
  const cards = render(createElement(Results, {
    recommendation: result.recommendation!, today, material: result.material!, suppliers: getSuppliers(data).items,
  }));
  expect(result.recommendation!.candidates[1].supplierId).toBe("s-sakarya-karton");
  expect(cards).toContain("Doğrulanmış sertifika · 2");
  expect(cards).toContain("Sertifika süresi doluyor");
  expect(cards).toContain("ISO 9001 31 Ara 2026&#x27;da bitiyor");
});
