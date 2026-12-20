import { describe, expect, it } from "vitest";
import type { Material } from "@/domain/types";
import { messages } from "@/features/assistant/messages";
import seed from "../../../data/dataset.json";
import { matchMaterial, parseNeededBy, parseQuantity, parseRequestByRules } from "./parse-fallback";

const materials = seed.materials as Material[];

const TODAY = "2026-12-20";

describe("parseRequestByRules", () => {
  it("fills all examples offline, counting next Thursday from the next Monday (Mon–Sun weeks)", () => {
    expect(messages.examples.map(({ text }) => parseRequestByRules(text, materials, TODAY))).toMatchObject([
      { materialId: "m-koli", qty: 2000, neededBy: "2026-12-23" },
      { materialId: "m-kaplama", qty: 800, neededBy: "2026-12-24" },
      { materialId: "m-civata", qty: 30000, neededBy: "2026-12-23" },
    ]);
    expect(parseNeededBy("Gelecek hafta perşembe", "2026-12-21")).toBe("2026-12-31");
  });

  it.each([
    ["BUGÜN", "20"], ["yarına", "21"], ["ÖBÜR GÜNE", "22"], ["bu pazar", "20"],
    ["Bu Pazartesi", "21"], ["SALI’YA", "22"], ["Çarşamba'ya", "23"], ["PERŞEMBE'YE", "24"],
    ["cumaya", "25"], ["cumartesiye", "26"], ["gelecek hafta pazar", "27"],
    ["4 GÜN İÇİNDE", "24"], ["24 ARALIK", "24"], ["24 Aralık’a kadar", "24"],
  ])("reads %s relative to Sunday", (text, day) => {
    expect(parseNeededBy(text, TODAY)).toBe("2026-12-" + day);
  });

  it("reads the hero sentence", () => {
    expect(parseRequestByRules(
      "23 Aralık'a kadar 2.000 koli lazım, Marmara yetiştiremiyor",
      materials,
      TODAY,
    )).toEqual({
      materialId: "m-koli",
      materialText: "Oluklu koli 40x30x30 (5 kat)",
      qty: 2000,
      neededBy: "2026-12-23",
    });
  });

  it.each([
    ["DÜĞME", "m-civata"], ["fermuar", "m-somun"], ["yumuşatıcı", "m-yag"], ["İPLİK", "m-tel"],
    ["boyama", "m-kaplama"], ["boya", "m-kaplama"], ["yıkama", "m-isil"], ["denim", "m-isil"],
  ])("matches the textile hint %s", (text, id) => {
    expect(matchMaterial(text, materials)?.id).toBe(id);
  });

  it("still matches legacy hints with Turkish letters", () => {
    expect(matchMaterial("ÇİNKO kaplama lazım", materials)?.id).toBe("m-kaplama");
    expect(matchMaterial("ısıl işlem yaptıracağız", materials)?.id).toBe("m-isil");
    expect(matchMaterial("ıslah", materials)?.id).toBe("m-isil");
    expect(matchMaterial("[telefon] numarasından aradılar", materials)).toBeNull();
  });

  it("reads quantities", () => {
    expect(parseQuantity("2 bin koli")).toBe(2000);
    expect(parseQuantity("1,5 ton kumaş boyama")).toBe(1500);
    expect(parseQuantity("12.500 adet düğme")).toBe(12500);
    expect(parseQuantity("350 kg")).toBe(350);
    expect(parseQuantity(
      "23 Aralık'a kadar 2.000 oluklu koli lazım, ana tedarikçi bu hafta gönderemiyor",
    )).toBe(2000);
    expect(parseQuantity("Gelecek hafta perşembeye 800 kg kumaş boyama lazım")).toBe(800);
    expect(parseQuantity("2.000 oluklu koli 24/12/2026")).toBe(2000);
    expect(parseQuantity("12/01/2027 2.000 koli")).toBe(2000);
    expect(parseQuantity("2027 koli 5 ocak")).toBe(2027);
    expect(parseQuantity("23 aralık 2026 koli")).toBeNull();
    expect(parseQuantity("acil lazım")).toBeNull();
  });

  it("reads dates in several forms", () => {
    expect(parseNeededBy("23.12 tarihine kadar", TODAY)).toBe("2026-12-23");
    expect(parseNeededBy("2.000 koli 24/12/2026", TODAY)).toBe("2026-12-24");
    expect(parseNeededBy("5 ocak", TODAY)).toBe("2027-01-05");
    expect(parseNeededBy("yarın sabah", TODAY)).toBe("2026-12-21");
    expect(parseNeededBy("3 gün içinde", TODAY)).toBe("2026-12-23");
    expect(parseNeededBy("acil", TODAY)).toBeNull();
  });

  it("does not treat a quantity after a date as its year", () => {
    for (const text of ["23 aralık 2026", "23 aralıkta 2000 koli", "23 aralık 2000 adet", "23.12 2000 koli"]) {
      const request = parseRequestByRules(text, materials, TODAY);
      expect(request.neededBy).toBe("2026-12-23");
      if (text !== "23 aralık 2026") expect(request.qty).toBe(2000);
    }
  });

  it("keeps quantities separate from date years in the date parser", () => {
    expect(parseNeededBy("23 aralık 2026", TODAY)).toBe("2026-12-23");
    expect(parseNeededBy("23 aralıkta 2000 koli", TODAY)).toBe("2026-12-23");
    expect(parseNeededBy("23 aralık 2000 adet", TODAY)).toBe("2026-12-23");
    expect(parseNeededBy("23.12 2000 koli", TODAY)).toBe("2026-12-23");
  });
});
