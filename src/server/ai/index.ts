// What the rest of the server uses: read a sentence, explain a recommendation. Claude when it
// is available, the rules and the template otherwise; the caller learns which through aiUsed.
import { eq } from "drizzle-orm";
import { compareWithWaiting } from "@/domain/plan-b";
import { matchingPlans } from "@/features/assistant/helpers";
import { messages } from "@/features/assistant/messages";
import type { IsoDate, Material, ParsedRequest, Recommendation } from "@/domain/types";
import { formatQty } from "@/lib/format";
import catalogue from "../../../data/dataset.json";
import { database } from "../db/client";
import { materials } from "../db/schema";
import { claudeAvailable, parseWithClaude, rationaleWithClaude } from "./claude";
import { logAiFailure } from "./log";
import { maskPersonalData } from "./mask";
import { parseRequestByRules } from "./parse-fallback";
import { formatDateTr, formatPercentTr, formatTryTr, retiredPlanName } from "./text";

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
  return `${supplier} firmasını bekle ve erken veya kısmi sevkiyat iste. ` +
    `${reason} (duruş ${formatTryTr(cost)}, en iyi alternatifte duruş ve ek nakliye ${formatTryTr(comparison.costTry)}).`;
}

// Recommendations carry only the validated material ID. Imported materials are outside the demo catalogue.
function catalogueUnit(materialId: string) {
  return catalogue.materials.find(material => material.id === materialId)?.unit;
}

async function importedUnit(materialId: string, endUser?: string) {
  if (!(await claudeAvailable(endUser))) return;
  try {
    const [material] = await (await database()).select({ unit: materials.unit }).from(materials)
      .where(eq(materials.id, materialId));
    return material?.unit;
  } catch (error) {
    logAiFailure("rationale", error);
  }
}

/** The facts for the model, with suppliers as codes (brief §7). */
export function factsForModel(rec: Unexplained, today: IsoDate, unit = catalogueUnit(rec.request.materialId)): string {
  const plans = matchingPlans(rec, today);
  const quantity = unit ? `${formatQty(rec.request.qty, unit)}, ` : "";
  const lines = [
    `İhtiyaç: ${quantity}en geç ${formatDateTr(rec.request.neededBy)}.`,
    messages.planCount(rec.candidates.length, plans.length),
  ];
  if (!plans.length) lines.push(messages.noPlan, "Tedarikçi önerme. Teslim sözü verme.");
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
          plans.includes(candidate) ? "tarih ve miktar uygun görünüyor" : "tam teslim belirsiz, önerme",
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

// The caller appends one sentence about estimates, leaving two for the recommendation.
export function templateRationale(rec: Unexplained, today: IsoDate): string {
  const [best] = rec.candidates;
  if (!best) return "Bu malzeme ve miktar için uygun bir tedarikçi bulunamadı.";
  const advice = rec.baseline && waitingAdvice(rec, rec.baseline.supplierName);
  if (advice) return advice;
  const plans = matchingPlans(rec, today);
  if (!plans.includes(best)) {
    const status = plans.length ? "İlk sıradaki firmanın teslimi belirsiz." : "Hiçbir firma tarih ve miktarı birlikte karşılamıyor.";
    return `${status} ${best.supplierName} için tarihe yetişme olasılığı ${formatPercentTr(best.onTimeProbability)}.`;
  }
  const cost = best.expectedTotalCostTry === null
    ? "fiyat için teklif iste"
    : `beklenen toplam maliyet ${formatTryTr(best.expectedTotalCostTry)}`;
  const choice = `Öneri: ${best.supplierName} ile zamanında teslim olasılığı ${formatPercentTr(best.onTimeProbability)}, ${cost}.`;
  if (!rec.baseline) return choice;
  return `${choice} ${rec.baseline.supplierName} firmasını beklersen tahmini duruş maliyeti ` +
    `${formatTryTr(rec.baseline.expectedDowntimeCostTry)}.`;
}

// Match the start of a word so "seçmenizi" is caught but "belirsiz" is safe.
const rejectedTone = /(?<!\p{L})(?:siz|seçmeniz|öneririz|birim)/u;
const sentences = new Intl.Segmenter("tr", { granularity: "sentence" });

export async function explainRecommendation(
  rec: Unexplained,
  today: IsoDate,
  endUser?: string,
): Promise<{ rationale: string; aiUsed: boolean }> {
  // The model normally has to choose a supplier. Never ask it to endorse an uncertain first choice.
  if (!matchingPlans(rec, today).includes(rec.candidates[0])) {
    return { rationale: templateRationale(rec, today), aiUsed: false };
  }
  const unit = catalogueUnit(rec.request.materialId) ?? await importedUnit(rec.request.materialId, endUser);
  if (!unit) return { rationale: templateRationale(rec, today), aiUsed: false };
  const text = await rationaleWithClaude(factsForModel(rec, today, unit), endUser);
  if (!text) return { rationale: templateRationale(rec, today), aiUsed: false };
  if (retiredPlanName.test(text) || rejectedTone.test(text.toLocaleLowerCase("tr-TR"))) {
    console.warn("[ai] rationale rejected: tone");
    return { rationale: templateRationale(rec, today), aiUsed: false };
  }
  let named = text;
  const third = Array.from(sentences.segment(text))[2];
  if (third) {
    console.warn("[ai] rationale trimmed");
    named = text.slice(0, third.index).trimEnd();
  }
  rec.candidates.slice(0, 3).forEach((candidate, index) => {
    named = named.replace(new RegExp(`\\b${codeFor(index)}\\b`, "g"), candidate.supplierName);
  });
  if (rec.baseline) named = named.replace(/\bMEVCUT\b/g, rec.baseline.supplierName);
  return { rationale: named, aiUsed: true };
}
