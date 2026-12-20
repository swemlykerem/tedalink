// What the rest of the server uses: read a sentence, explain a recommendation. Claude when it
// is available, the rules and the template otherwise; the caller learns which through aiUsed.
import { compareWithWaiting } from "@/domain/plan-b";
import type { Candidate, IsoDate, Material, ParsedRequest, Recommendation } from "@/domain/types";
import { parseWithClaude, rationaleWithClaude } from "./claude";
import { maskPersonalData } from "./mask";
import { parseRequestByRules } from "./parse-fallback";
import { formatDateTr, formatPercentTr, formatTryTr } from "./text";

export async function interpretRequest(
  text: string,
  ctx: { materials: Material[]; today: IsoDate; endUser?: string },
): Promise<{ parsed: ParsedRequest; aiUsed: boolean }> {
  const masked = maskPersonalData(text);
  const rules = parseRequestByRules(masked, ctx.materials, ctx.today);
  const ai = await parseWithClaude(masked, ctx.materials, ctx.today, ctx.endUser);
  if (!ai) return { parsed: rules, aiUsed: false };

  // The model's answer is checked like user input; anything invalid falls back to the rules.
  const material = ctx.materials.find((m) => m.id === ai.materialId);
  const qty = ai.qty !== null && Number.isFinite(ai.qty) && ai.qty > 0 ? Math.round(ai.qty) : null;
  const neededBy =
    ai.neededBy && /^\d{4}-\d{2}-\d{2}$/.test(ai.neededBy) && ai.neededBy >= ctx.today ? ai.neededBy : null;
  return {
    parsed: {
      materialId: material?.id ?? rules.materialId,
      materialText: material?.name ?? rules.materialText,
      qty: qty ?? rules.qty,
      neededBy: neededBy ?? rules.neededBy,
    },
    aiUsed: true,
  };
}

type Unexplained = Omit<Recommendation, "rationale" | "aiUsed">;

function codeFor(index: number): string {
  return `T${index + 1}`;
}

function waitingAdvice(rec: Unexplained, supplier: string) {
  const comparison = compareWithWaiting(rec);
  if (!rec.baseline || !comparison?.wait) return null;
  const cost = rec.baseline.expectedDowntimeCostTry;
  const reason = cost === comparison.costTry ? "Alternatifler tasarruf sağlamıyor" : "Beklemek daha ucuz";
  return `${reason}. ${supplier} beklenirse ${formatTryTr(cost)}, en iyi alternatifte duruş ve ek nakliye ` +
    `${formatTryTr(comparison.costTry)}. Mevcut tedarikçiyi bekle ve erken veya kısmi sevkiyat iste.`;
}

/** The facts for the model, with suppliers as codes (brief §7). */
export function factsForModel(rec: Unexplained): string {
  const lines = [
    `İhtiyaç: ${rec.request.qty} birim, en geç ${formatDateTr(rec.request.neededBy)}.`,
  ];
  const advice = waitingAdvice(rec, "MEVCUT");
  if (advice) return [...lines, `Karar: ${advice} Alternatif tedarikçi önerme.`].join("\n");
  if (rec.baseline) {
    lines.push(
      `MEVCUT tedarikçi beklenirse: tahmini ${rec.baseline.expectedDelayDays} gün gecikme, ` +
        `beklenen duruş maliyeti ${formatTryTr(rec.baseline.expectedDowntimeCostTry)}.`,
    );
  }
  rec.candidates.slice(0, 3).forEach((candidate, index) => {
    const named = new RegExp(candidate.supplierName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    const facts = candidate.facts.map((fact) => fact.replace(named, codeFor(index)));
    lines.push(
      `${codeFor(index)} (${index + 1}. sırada): ` +
        [
          `zamanında varma olasılığı ${formatPercentTr(candidate.onTimeProbability)}`,
          candidate.expectedTotalCostTry !== null
            ? `beklenen toplam maliyet ${formatTryTr(candidate.expectedTotalCostTry)}`
            : "fiyat bilinmiyor",
          `bayraklar: ${candidate.flags.join(", ") || "yok"}`,
          ...facts,
        ].join("; "),
    );
  });
  return lines.join("\n");
}

export function templateRationale(rec: Unexplained): string {
  const [best, second] = rec.candidates;
  if (!best) return "Bu malzeme ve miktar için uygun bir tedarikçi bulunamadı.";
  const advice = rec.baseline && waitingAdvice(rec, rec.baseline.supplierName);
  if (advice) return advice;
  const sentences: string[] = [];
  const when = formatDateTr(rec.request.neededBy);
  sentences.push(
    best.expectedTotalCostTry !== null
      ? `Öneri: ${best.supplierName}. ${when} tarihine yetişme olasılığı ${formatPercentTr(best.onTimeProbability)}, ` +
          `beklenen toplam maliyet ${formatTryTr(best.expectedTotalCostTry)}.`
      : `Öneri: ${best.supplierName}. ${when} tarihine yetişme olasılığı ${formatPercentTr(best.onTimeProbability)}; ` +
          `fiyat için teklif gerekli.`,
  );
  if (rec.baseline) {
    sentences.push(
      `${rec.baseline.supplierName} beklenirse yaklaşık ${rec.baseline.expectedDelayDays} gün gecikme ve ` +
        `${formatTryTr(rec.baseline.expectedDowntimeCostTry)} duruş riski var.`,
    );
  }
  if (second) sentences.push(runnerUpRisk(second));
  return sentences.join(" ");
}

function runnerUpRisk(candidate: Candidate): string {
  if (candidate.flags.includes("needs-approval")) return `${candidate.supplierName} için önce müşteri onayı gerekir.`;
  if (candidate.flags.includes("misses-date"))
    return `${candidate.supplierName} tarihe yetişme olasılığı yalnızca ${formatPercentTr(candidate.onTimeProbability)}.`;
  if (candidate.flags.includes("price-unknown")) return `${candidate.supplierName} güçlü bir aday; fiyat için teklif iste.`;
  if (candidate.flags.includes("capacity-unconfirmed"))
    return `${candidate.supplierName} kapasitesi teyitli değil; müsaitlik sor.`;
  return `İkinci seçenek ${candidate.supplierName}.`;
}

export async function explainRecommendation(
  rec: Unexplained,
  endUser?: string,
): Promise<{ rationale: string; aiUsed: boolean }> {
  if (rec.candidates.length === 0) return { rationale: templateRationale(rec), aiUsed: false };
  const text = await rationaleWithClaude(factsForModel(rec), endUser);
  if (!text) return { rationale: templateRationale(rec), aiUsed: false };
  let named = text;
  rec.candidates.slice(0, 3).forEach((candidate, index) => {
    named = named.replace(new RegExp(`\\b${codeFor(index)}\\b`, "g"), candidate.supplierName);
  });
  if (rec.baseline) named = named.replace(/\bMEVCUT\b/g, rec.baseline.supplierName);
  return { rationale: named, aiUsed: true };
}
