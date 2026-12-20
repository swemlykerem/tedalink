import { describe, expect, it } from "vitest";
import type { Material } from "@/domain/types";
import { messages } from "@/features/assistant/messages";
import { matchMaterial, parseNeededBy, parseQuantity, parseRequestByRules } from "./parse-fallback";

const material = (id: string, name: string, category: Material["category"]): Material => ({
  id,
  name,
  category,
  unit: "adet",
  unitWeightKg: 1,
  unitVolumeDm3: 1,
  requiresApproval: false,
});

const materials: Material[] = [
  material("m-koli", "Oluklu koli 40x30x30 (5 kat)", "packaging"),
  material("m-tel", "Kaynak teli SG2 1,0 mm", "consumables"),
  material("m-kaplama", "Çinko-nikel kaplama (fason)", "coating"),
  material("m-isil", "Islah ısıl işlemi (fason)", "heat-treatment"),
];

const TODAY = "2026-12-20";

describe("parseRequestByRules", () => {
  it("fills both examples offline, counting next Thursday from the next Monday (Mon–Sun weeks)", () => {
    expect(messages.examples.map(({ text }) => parseRequestByRules(text, materials, TODAY))).toMatchObject([
      { materialId: "m-koli", qty: 2000, neededBy: "2026-12-23" },
      { materialId: "m-kaplama", qty: 800, neededBy: "2026-12-24" },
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

  it("matches materials by hint words with Turkish letters", () => {
    expect(matchMaterial("ÇİNKO kaplama lazım", materials)?.id).toBe("m-kaplama");
    expect(matchMaterial("ısıl işlem yaptıracağız", materials)?.id).toBe("m-isil");
    expect(matchMaterial("[telefon] numarasından aradılar", materials)).toBeNull();
  });

  it("reads quantities", () => {
    expect(parseQuantity("2 bin koli")).toBe(2000);
    expect(parseQuantity("1,5 ton kaplama")).toBe(1500);
    expect(parseQuantity("12.500 adet civata")).toBe(12500);
    expect(parseQuantity("350 kg")).toBe(350);
    expect(parseQuantity(
      "23 Aralık'a kadar 2.000 oluklu koli lazım, ana tedarikçi bu hafta gönderemiyor",
    )).toBe(2000);
    expect(parseQuantity("Gelecek hafta perşembeye 800 kg çinko-nikel kaplama lazım")).toBe(800);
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
