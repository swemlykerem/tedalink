// Company names leave for the model only as codes (brief §7): suppliers become TDR-01, buyer
// companies FRM-01, in the order of the dataset, so a code means the same thing on every turn.
// Ids are replaced too, since they spell the name ("s-marmara-koli"). The reply is mapped back.
import type { Dataset } from "@/domain/types";

interface Entity {
  id: string;
  name: string;
  code: string;
  /** The name's first word when it alone points to this company ("Marmara"), for user text. */
  shortName: string | null;
}

export interface Aliases {
  /** Tool results and history: names and ids become codes. */
  toCodes(text: string): string;
  /** The user's own words: also short names ("marmara'dan"), any letter case. */
  userTextToCodes(text: string): string;
  /** The model's reply: codes in links become ids, other codes become names. */
  toNames(text: string): string;
  /** The id behind a supplier or company code the model passes to a tool. */
  idFor(code: string): string | undefined;
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Letters only, so a word followed by a Turkish suffix ("Marmara'dan") still matches. */
function wordPattern(word: string, flags: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}-])${escape(word)}(?![\\p{L}\\p{N}])`, flags);
}

function firstWord(name: string): string {
  return name.split(/\s+/)[0] ?? "";
}

export function buildAliases(data: Dataset): Aliases {
  const pad = (n: number) => String(n).padStart(2, "0");
  const cities = new Set(
    [...data.suppliers.map((s) => s.location.city), ...data.companies.map((c) => c.location.city)].map((city) =>
      city.toLocaleLowerCase("tr-TR"),
    ),
  );
  const raw = [
    ...data.suppliers.map((s, i) => ({ id: s.id, name: s.name, code: `TDR-${pad(i + 1)}` })),
    ...data.companies.map((c, i) => ({ id: c.id, name: c.name, code: `FRM-${pad(i + 1)}` })),
  ];
  const firstWords = raw.map((e) => firstWord(e.name).toLocaleLowerCase("tr-TR"));
  const entities: Entity[] = raw.map((e, i) => {
    const word = firstWord(e.name);
    const lower = firstWords[i];
    const unique = firstWords.filter((w) => w === lower).length === 1;
    return { ...e, shortName: word.length >= 4 && unique && !cities.has(lower) ? word : null };
  });

  // Longest first, so "Marmara Koli A.Ş." is replaced before "Marmara Koli".
  const byName = [...entities].sort((a, b) => b.name.length - a.name.length);
  const byId = [...entities].sort((a, b) => b.id.length - a.id.length);
  const byCode = new Map(entities.map((e) => [e.code, e]));

  const toCodes = (text: string) => {
    let out = text;
    for (const e of byName) out = out.replaceAll(e.name, e.code);
    // Ids like "c1" are short; only replace them as whole tokens.
    for (const e of byId) out = out.replace(wordPattern(e.id, "gu"), e.code);
    return out;
  };

  return {
    toCodes,
    userTextToCodes(text) {
      let out = text;
      for (const e of byName) out = out.replace(wordPattern(e.name, "giu"), e.code);
      out = toCodes(out);
      for (const e of entities) {
        if (e.shortName) out = out.replace(wordPattern(e.shortName, "giu"), e.code);
      }
      return out;
    },
    toNames(text) {
      const withIds = text.replace(
        /(\/suppliers\/|supplierId=|excludeSupplierId=)((?:TDR|FRM)-\d{2})/g,
        (match, prefix: string, code: string) => {
          const entity = byCode.get(code);
          return entity ? prefix + entity.id : match;
        },
      );
      return withIds.replace(/\b(?:TDR|FRM)-\d{2}\b/g, (code) => byCode.get(code)?.name ?? code);
    },
    idFor(code) {
      return byCode.get(code.trim().toUpperCase())?.id;
    },
  };
}
