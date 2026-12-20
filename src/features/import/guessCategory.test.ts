import { expect, it } from "vitest";
import { guessCategory } from "./guessCategory";

it.each([
  ["Çift katlı taşıma kutusu", "packaging"], ["Taşıma tablası", "packaging"],
  ["M8 flanşlı somun", "fasteners"], ["Koruyucu film", "packaging"],
  ["Kenar koruyucu", "packaging"], ["Kesme sıvısı", "consumables"],
  ["CIVATA", "fasteners"], ["Rulman", "spare-parts"], ["Galvaniz", "coating"], ["Isıl işlem", "heat-treatment"],
] as const)("guesses %s", (name, expected) => expect(guessCategory(name)).toBe(expected));
