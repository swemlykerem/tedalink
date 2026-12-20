import { describe, expect, it } from "vitest";
import { snapshot, setupTestDatabase } from "../test-db";
import { buildAliases } from "./alias";

setupTestDatabase();
const data = await snapshot();
const aliases = buildAliases(data);
const marmara = data.suppliers.find((s) => s.id === "s-marmara-koli")!;
const code = `TDR-${String(data.suppliers.indexOf(marmara) + 1).padStart(2, "0")}`;

describe("buildAliases", () => {
  it("replaces names and ids with stable codes", () => {
    const text = aliases.toCodes(JSON.stringify({ supplierId: marmara.id, supplierName: marmara.name }));
    expect(text).not.toContain("Marmara");
    expect(text).not.toContain("marmara");
    expect(text).toContain(code);
    expect(aliases.idFor(code)).toBe(marmara.id);
  });

  it("reads short names in the user's words, with suffixes and any case", () => {
    const masked = aliases.userTextToCodes("marmara'dan gelmedi, MARMARA KOLİ ne zaman yollar?");
    expect(masked).not.toMatch(/marmara/i);
    expect(masked).toContain(`${code}'dan`);
  });

  it("does not take a city for a company", () => {
    expect(aliases.userTextToCodes("Bursa'daki tedarikçiler")).toBe("Bursa'daki tedarikçiler");
  });

  it("puts ids back in links and names back in text", () => {
    const reply = aliases.toNames(`${code} gecikiyor. [Alternatif bul](/assistant?materialId=m-koli&excludeSupplierId=${code}) [Aç](/suppliers/${code})`);
    expect(reply).toBe(
      `${marmara.name} gecikiyor. [Alternatif bul](/assistant?materialId=m-koli&excludeSupplierId=${marmara.id}) [Aç](/suppliers/${marmara.id})`,
    );
  });

  it("names the current company with a buyer code", () => {
    const company = data.companies.find((c) => c.id === data.currentCompanyId)!;
    expect(aliases.toCodes(company.name)).toMatch(/^FRM-\d{2}$/);
  });
});
