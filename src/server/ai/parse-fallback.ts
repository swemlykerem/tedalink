// Rule-based reading of the buyer's sentence, used when Claude is unavailable (no key, no
// network, spend cap reached) and as a cross-check. Turkish input, deterministic.
import { addDays, weekday } from "@/domain/dates";
import type { IsoDate, Material, ParsedRequest } from "@/domain/types";

const MONTHS: Record<string, number> = {
  ocak: 1, şubat: 2, mart: 3, nisan: 4, mayıs: 5, haziran: 6,
  temmuz: 7, ağustos: 8, eylül: 9, ekim: 10, kasım: 11, aralık: 12,
};
const MONTH_PATTERN = Object.keys(MONTHS).join("|");
const WEEKDAYS = ["pazartesi", "salı", "çarşamba", "perşembe", "cuma", "cumartesi", "pazar"];
const WEEKDAY_PATTERN = new RegExp(
  "(?<!\\p{L})(?:(gelecek hafta|haftaya|bu) )?(" + WEEKDAYS.join("|") +
    ")(?:['’]?(?:y?[ae]|[dt][ae]| günü))?(?!\\p{L})", "u",
);
const MONTH_NAME_PATTERN = new RegExp(`(?:${MONTH_PATTERN})\\w*`, "u");
const NAMED_DATE_PATTERN = new RegExp(
  `(?<!\\d)(\\d{1,2})\\s+(${MONTH_PATTERN})\\w*` +
    String.raw`(?:\s+(\d{4})(?!\s*\p{L}))?`,
  "u",
);
const NAMED_DATE_PREFIX_PATTERN = new RegExp(`\\d{1,2}\\s+(?:${MONTH_PATTERN})\\w*`, "u");
const NUMERIC_DATE_PATTERN =
  /(?<!\d)(\d{1,2})[./](\d{1,2})(?:[./](\d{4})(?!\s*\p{L}))?(?!\d)/gu;
const DATE_BEFORE_PATTERN = new RegExp(
  `(?:${NAMED_DATE_PREFIX_PATTERN.source}|${NUMERIC_DATE_PATTERN.source})\\s*$`,
  "u",
);

/** Lower-case with Turkish rules and plain spaces. */
export function normalizeTr(text: string): string {
  return text.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
}

/** Words that name each material, besides the words of its own name. */
const MATERIAL_HINTS: Record<string, string[]> = {
  "m-koli": ["koli", "karton", "kutu", "oluklu"],
  "m-strec": ["streç", "strec", "stretch", "film"],
  "m-palet": ["palet"],
  "m-civata": ["düğme", "civata", "cıvata", "m8x25", "933"],
  "m-somun": ["fermuar", "somun", "934"],
  "m-yag": ["yumuşatıcı", "bor yağı", "kesme yağı", "kesme sıvısı", "bor yagi"],
  "m-tel": ["iplik", "kaynak teli", "kaynak tel", "sg2"],
  "m-rulman": ["rulman", "6205"],
  "m-kaplama": ["boyama", "boya", "kaplama", "çinko", "nikel", "galvaniz"],
  "m-isil": ["yıkama", "denim", "ısıl", "isil", "ıslah", "islah", "sertleştirme"],
};

export function matchMaterial(text: string, materials: Material[]): Material | null {
  const normalized = normalizeTr(text);
  let best: { material: Material; hits: number } | null = null;
  for (const material of materials) {
    const words = [
      ...(MATERIAL_HINTS[material.id] ?? []),
      ...normalizeTr(material.name).split(/[\s()]+/).filter((w) => w.length >= 4),
    ];
    const hits = words.filter((w) => normalized.includes(w)).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { material, hits };
  }
  return best?.material ?? null;
}

export function parseQuantity(text: string): number | null {
  const normalized = normalizeTr(text);
  // "2 bin", "2,5 bin", "1,5 ton"
  const thousand = /(\d+(?:[.,]\d+)?)\s*bin\b/.exec(normalized);
  if (thousand) return Math.round(Number(thousand[1].replace(",", ".")) * 1000);
  const ton = /(\d+(?:[.,]\d+)?)\s*ton\b/.exec(normalized);
  if (ton) return Math.round(Number(ton[1].replace(",", ".")) * 1000);
  // A number followed by a unit word; "2.000" uses a dot for thousands in Turkish.
  const quantityPattern =
    String.raw`(\d{1,3}(?:\.\d{3})+|\d+)\s*((?:\p{L}+(?:['’]\p{L}*)?\s+){0,2})` +
    String.raw`(adet|koli|kg|kilo|rulo|palet|lt|litre|tane|parça)\b`;
  const withUnit = new RegExp(quantityPattern, "gu");
  for (const match of normalized.matchAll(withUnit)) {
    const number = match[1];
    const start = match.index ?? 0;
    const before = normalized.slice(0, start);
    const gap = match[2];
    // A day followed by a month is a date, even if the month is before the unit.
    if (/^\d{1,2}$/u.test(number) && MONTH_NAME_PATTERN.test(gap)) {
      continue;
    }
    const dateBefore = DATE_BEFORE_PATTERN.test(before);
    const yearAfterDate = Number(number) >= 1900 && Number(number) <= 2100;
    if (dateBefore && yearAfterDate && number !== "2000") continue;
    return Number(number.replace(/\./g, ""));
  }
  return null;
}

export function parseNeededBy(text: string, today: IsoDate): IsoDate | null {
  const normalized = normalizeTr(text);
  const year = Number(today.slice(0, 4));
  const pad = (n: number) => String(n).padStart(2, "0");
  const fromDayMonth = (day: number, month: number, y?: number): IsoDate | null => {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    let candidate = `${y ?? year}-${pad(month)}-${pad(day)}`;
    if (!y && candidate < today) candidate = `${year + 1}-${pad(month)}-${pad(day)}`;
    return candidate;
  };

  const named = NAMED_DATE_PATTERN.exec(normalized);
  if (named) return fromDayMonth(Number(named[1]), MONTHS[named[2]], named[3] ? Number(named[3]) : undefined);

  NUMERIC_DATE_PATTERN.lastIndex = 0;
  for (const numeric of normalized.matchAll(NUMERIC_DATE_PATTERN)) {
    const date = fromDayMonth(Number(numeric[1]), Number(numeric[2]), numeric[3] ? Number(numeric[3]) : undefined);
    if (date) return date;
  }

  // \b does not see Turkish letters as word characters, so whole words are matched with \p{L}.
  const hasWord = (word: string) => new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, "u").test(normalized);
  if (hasWord("öbür gün(?:['’]?e)?")) return addDays(today, 2);
  if (hasWord("yarın(?:['’]?a)?")) return addDays(today, 1);
  if (hasWord("bugün(?:['’]?e)?")) return today;
  const inDays = /(\d+)\s*gün\s*(içinde|içerisinde|sonra)/u.exec(normalized);
  if (inDays) return addDays(today, Number(inDays[1]));
  const day = WEEKDAY_PATTERN.exec(normalized);
  if (day) {
    const offset = WEEKDAYS.indexOf(day[2]) - weekday(today);
    const nextWeek = day[1] === "gelecek hafta" || day[1] === "haftaya";
    return addDays(today, nextWeek ? 7 + offset : (offset + 7) % 7);
  }
  if (/hafta(ya| sonuna kadar)/u.test(normalized)) return addDays(today, 7);
  return null;
}

export function parseRequestByRules(text: string, materials: Material[], today: IsoDate): ParsedRequest {
  const material = matchMaterial(text, materials);
  return {
    materialId: material?.id ?? null,
    materialText: material?.name ?? text.trim().slice(0, 80),
    qty: parseQuantity(text),
    neededBy: parseNeededBy(text, today),
  };
}
