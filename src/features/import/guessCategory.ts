import type { MaterialCategory } from "@/domain/types";

const rules: readonly [MaterialCategory, readonly string[]][] = [
  ["packaging", ["koli", "kutu", "karton", "ambalaj", "streç", "film", "palet", "bant", "köşebent", "kenar koruyucu", "tabla"]],
  ["fasteners", ["düğme", "fermuar", "çıtçıt", "civata", "cıvata", "somun", "vida", "pul", "rondela", "perçin", "saplama"]],
  ["consumables", ["iplik", "ipliği", "yumuşatıcı"]],
  ["spare-parts", ["rulman", "kayış", "conta", "keçe", "yatak", "dişli", "filtre"]],
  ["coating", ["boyama", "boyahane", "terbiye", "kaplama", "galvaniz", "boya", "eloksal"]],
  ["heat-treatment", ["yıkama", "ısıl işlem", "sertleştirme", "tavlama", "ıslah"]],
];

export function guessCategory(name: string): MaterialCategory {
  const normalized = name.toLocaleLowerCase("tr-TR");
  return rules.find(([, terms]) => terms.some(term => normalized.includes(term)))?.[0] ?? "consumables";
}
