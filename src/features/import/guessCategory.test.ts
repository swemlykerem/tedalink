import { expect, it } from "vitest";
import { guessCategory } from "./guessCategory";

it.each([
  ["Metal düğme 17 mm", "fasteners"], ["Fermuar 18 cm", "fasteners"], ["Çıtçıt", "fasteners"],
  ["Dikiş ipliği (polyester)", "consumables"], ["İplik", "consumables"], ["Yumuşatıcı", "consumables"],
  ["Kumaş boyama", "coating"], ["Boyahane", "coating"], ["Terbiye", "coating"], ["Denim yıkama", "heat-treatment"],
  ["Çift katlı taşıma kutusu", "packaging"], ["Taşıma tablası", "packaging"],
  ["M8 flanşlı somun", "fasteners"], ["Koruyucu film", "packaging"],
  ["Kenar koruyucu", "packaging"], ["Kesme sıvısı", "consumables"],
  ["CIVATA", "fasteners"], ["Rulman", "spare-parts"], ["Galvaniz", "coating"], ["Isıl işlem", "heat-treatment"],
] as const)("guesses %s", (name, expected) => expect(guessCategory(name)).toBe(expected));
