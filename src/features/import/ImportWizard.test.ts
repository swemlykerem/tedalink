import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { ImportCounts } from "@/lib/import-types";
import { categoryOrder } from "@/lib/labels";
import { lastMapping, remember } from "./columns";
import { ImportWizard } from "./ImportWizard";
import { Checks, Result, Review } from "./Review";

vi.mock("@/features/session/SessionProvider", () => ({
  useMember: () => ({ me: { organization: { companyId: "a" }, role: "manager" } }),
}));

const counts: ImportCounts = {
  newSuppliers: 1, existingSuppliers: 0, newMaterials: 1, existingMaterials: 0,
  newOrders: 2, updatedOrders: 1, deliveries: 2,
};

it("offers local file selection, a sample and an actionable empty error report", () => {
  const file = renderToStaticMarkup(createElement(ImportWizard));
  expect(file).toContain('accept=".csv,.xlsx,.xls"');
  expect(file).toContain('href="/ornek/siparis-gecmisi.csv"');
  const errors = [{ number: 12, column: "Birim", message: "Birim eksik." }];
  const invalid = renderToStaticMarkup(createElement(Checks, { total: 1, checked: { rows: [], errors, excluded: 1 } }));
  expect(invalid).toContain("Satır 12");
  expect(invalid).toContain("Hata listesini indir");
  expect(invalid).toContain("Geçerli sipariş yok");
});

it("shows category and approval choices, warnings and all three destinations", () => {
  const preview = {
    counts, materials: [{ key: "0", name: "Kutu" }],
    warnings: { missingCity: ["Çizgili"], missingWeight: ["Kutu"] },
  };
  const html = renderToStaticMarkup(createElement(Review, {
    preview, choices: { "0": { key: "0", category: "consumables", requiresApproval: false } }, change: vi.fn(),
  }));
  for (const category of categoryOrder) expect(html).toContain('value="' + category + '"');
  expect(html).toContain("Müşteri onayı gerekli");
  expect(html).toContain("Çizgili");
  const result = renderToStaticMarkup(createElement(Result, { counts }));
  for (const path of ["/suppliers", "/uretici#uyarilar", "/stok"]) expect(result).toContain('href="' + path + '"');
});

it("remembers only the matching company's column positions without saving header text", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value),
  });
  try {
    const headers = ["Kimlik", "Hesap"];
    remember("a", headers, { externalRef: 0, supplier: 1 });
    expect(lastMapping("a", headers)).toEqual({ externalRef: 0, supplier: 1 });
    expect(lastMapping("b", headers)).toEqual({});
    expect(lastMapping("a", ["Firma", "Fiş no"])).toEqual({ externalRef: 1, supplier: 0 });
    expect(storage.get("import:a")).not.toContain("Kimlik");
  } finally { vi.unstubAllGlobals(); }
});
