import { z } from "zod";
import { daysBetween, mondayOf } from "@/domain/dates";
import { compareWithWaiting } from "@/domain/plan-b";
import { rankCandidates, type CandidateInput } from "@/domain/ranking";
import { computeSupplierScore } from "@/domain/scoring";
import { profileRisks } from "@/domain/profile";
import { materialUse, stockForecast } from "@/domain/production";
import { messages as risk } from "@/features/risk/messages";
import { messages as offers } from "@/features/store/messages";
import type { Baseline, Dataset, ParsedRequest, Recommendation, RecommendationRequest } from "@/domain/types";
import { formatDateTr } from "./ai/text";
import type { RecommendRequestBody, RecommendResponse } from "@/lib/api-types";
import { explainRecommendation, interpretRequest, templateRationale } from "./ai";
import { normalizeTr } from "./ai/parse-fallback";
import {
  answersForNeed, answerText, buyerTerms, currentCompany, dispatchWeek, estimateShipment, plansForRequest,
  scoredDeliveries, waitingForecast,
} from "./queries";

export class ValidationError extends Error {}

function validate(data: Dataset, fields: Pick<ParsedRequest, "materialId" | "qty" | "neededBy">) {
  const { materialId, qty, neededBy } = fields;
  const material = data.materials.find(m => m.id === materialId) ?? null;
  if (materialId !== null && !material) throw new ValidationError("Malzeme bulunamadı.");
  if (qty !== null && (!Number.isFinite(qty) || qty <= 0)) {
    throw new ValidationError("Miktar sıfırdan büyük olmalı.");
  }
  if (neededBy !== null && (!z.iso.date().safeParse(neededBy).success || neededBy < data.today)) {
    throw new ValidationError("Bugünü veya daha sonraki geçerli bir tarihi seç.");
  }
  return material;
}

export function buildRecommendation(
  data: Dataset, request: RecommendationRequest,
): Omit<Recommendation, "rationale" | "aiUsed"> {
  const material = validate(data, request)!;
  const buyer = currentCompany(data);
  const { today } = data;
  const stock = data.stock.find(row => row.materialId === material.id);
  const { stopDate: downtimeStart, coverDays, source } = stockForecast({
    stock, today, neededBy: request.neededBy, use: materialUse(data).get(material.id),
  });
  const scored = scoredDeliveries(data);
  const week = dispatchWeek(today);
  const inputs: CandidateInput[] = [];
  const replies = answersForNeed(data, request);
  let baseline: Baseline | null = null;
  for (const { supplierId, materialId } of data.supplierMaterials) {
    if (materialId !== material.id) continue;
    const excluded = supplierId === request.excludeSupplierId;
    const orders = data.orders.filter(o => o.supplierId === supplierId);
    const buyerOrders = orders.filter(o => o.companyId === buyer.id);
    const own = buyerOrders.length > 0;
    if (!own && !request.includeNetwork && !excluded) continue;

    const supplier = data.suppliers.find(s => s.id === supplierId)!;
    const reply = replies.get(supplierId);
    const confirmed = (reply?.confirmedQty ?? 0) >= request.qty ? reply?.confirmedDispatchDate : undefined;
    const { freight, leadTime } = estimateShipment(
      data, supplier, material, request.qty, own ? buyerOrders : orders, confirmed,
    );
    if (excluded) {
      const { expectedArrival } = waitingForecast(data, supplierId, materialId, request.qty, leadTime);
      const expectedDelayDays = Math.max(0, daysBetween(downtimeStart, expectedArrival));
      baseline = {
        supplierId, supplierName: supplier.name, expectedDelayDays,
        expectedDowntimeCostTry: expectedDelayDays * buyer.downtimeCostPerDayTry,
      };
      continue;
    }
    const { approval, lastUnitPriceTry } = buyerTerms(data, supplierId, materialId);
    inputs.push({
      supplier, relation: own ? "own" : "network", approval, approvalRequired: material.requiresApproval,
      score: computeSupplierScore({
        supplierId, scope: own ? "company" : "network", companyId: own ? buyer.id : undefined,
        orders, deliveries: scored,
      }),
      capacity: reply ? {
        supplierId, materialId, weekStart: reply.confirmedDispatchDate ? mondayOf(reply.confirmedDispatchDate) : week,
        availableQty: reply.confirmedQty ?? 0, source: "supplier-confirmed", updatedAt: reply.respondedAt ?? today,
      } : data.capacity.find(c =>
        c.supplierId === supplierId && c.materialId === materialId && c.weekStart === week) ?? null,
      leadTime, freight, unitPriceTry: lastUnitPriceTry,
    });
  }
  if (request.excludeSupplierId && !baseline) {
    throw new ValidationError("Mevcut tedarikçi bu malzeme için bulunamadı.");
  }
  const failedSupplier = data.suppliers.find(supplier => supplier.id === request.excludeSupplierId);
  const candidates = rankCandidates({ inputs, request, material, buyer, today, stopDate: downtimeStart }).map(candidate => {
    const reply = replies.get(candidate.supplierId);
    const supplier = data.suppliers.find(item => item.id === candidate.supplierId)!;
    const profileWarnings = profileRisks(supplier, failedSupplier, material, request.neededBy, today);
    const facts = [
      ...(reply?.confirmedDispatchDate && (reply.confirmedQty ?? 0) >= request.qty
        ? [`Tedarikçi ${formatDateTr(reply.confirmedDispatchDate)} sevkini onayladı`]
        : reply ? [`Tedarikçi ${answerText(reply, material.unit)}`] : []),
      ...candidate.facts.map(fact => fact.startsWith("Nakliye ") ? offers.freight(candidate.freight) : fact),
      ...profileWarnings.map(warning => warning.message),
    ];
    const matchedCapabilities = (material.requiredCapabilities ?? [])
      .filter(capability => supplier.capabilities?.includes(capability));
    return { ...candidate, facts, profileWarnings, matchedCapabilities };
  }).sort((a, b) => {
    const groupRank = (candidate: typeof a) => candidate.profileWarnings.some(warning =>
      warning.kind === "certExpired" || warning.kind === "certExpiresBeforeDelivery",
    )
      ? 2
      : candidate.profileWarnings.some(warning => warning.kind === "sameGroup") ? 1 : 0;
    return groupRank(a) - groupRank(b);
  });
  // Historical samples are needed for ranking, but individual dispatch times
  // from other buyers must never be returned to the browser.
  for (const candidate of candidates) {
    if (candidate.relation === "network") {
      candidate.leadTime.totalDaysSamples = [];
      delete candidate.leadTime.sampleWeights;
    }
  }
  const comparison = compareWithWaiting({ baseline, candidates });
  if (comparison && !comparison.wait && comparison.alternative !== candidates[0]) {
    candidates.splice(candidates.indexOf(comparison.alternative), 1);
    candidates.unshift(comparison.alternative);
  }
  return { request, candidates, baseline, downtimeFrom: downtimeStart, stockCoverDays: coverDays, stockSource: source };
}

const TROUBLE = /yetiş|gönderemi|gönderemey|gecik|veremi|veremey|yapamı|yapamay|kapasite|sorun|olmuyor|yok/u;

/**
 * "Marmara bu hafta gönderemiyor": the buyer's own supplier for the material, named in a sentence
 * that says it cannot deliver, is the one to replace. Names are matched on their first word.
 */
export function mentionedTroubleSupplier(data: Dataset, text: string, materialId: string): string | undefined {
  const normalized = normalizeTr(text);
  if (!TROUBLE.test(normalized)) return undefined;
  return data.supplierMaterials
    .filter(sm => sm.materialId === materialId)
    .map(sm => data.suppliers.find(s => s.id === sm.supplierId)!)
    .filter(s => data.orders.some(o => o.companyId === data.currentCompanyId && o.supplierId === s.id))
    .find(s => {
      const word = normalizeTr(s.name).split(/\s+/)[0];
      return word.length >= 4 && new RegExp(`(?<!\\p{L})${word}`, "u").test(normalized);
    })?.id;
}

export async function recommend(data: Dataset, body: RecommendRequestBody, userId?: string): Promise<RecommendResponse> {
  const interpretation = body.text
    ? await interpretRequest(body.text, { materials: data.materials, today: data.today, endUser: userId }) : null;
  if (body.text && body.excludeSupplierId === undefined) {
    const materialId = body.materialId ?? interpretation?.parsed.materialId;
    const named = materialId ? mentionedTroubleSupplier(data, body.text, materialId) : undefined;
    if (named) body = { ...body, excludeSupplierId: named };
  }
  const fields = interpretation?.parsed;
  const materialId = body.materialId ?? fields?.materialId ?? null;
  const qty = body.qty ?? fields?.qty ?? null;
  const neededBy = body.neededBy ?? fields?.neededBy ?? null;
  const material = validate(data, { materialId, qty, neededBy });
  const parsed = { materialId, qty, neededBy, materialText: material?.name ?? fields?.materialText ?? "" };
  const missing: RecommendResponse["missing"] = [];
  if (!material) missing.push("material");
  if (qty === null) missing.push("qty");
  if (neededBy === null) missing.push("neededBy");
  const response = { parsed, parseAiUsed: interpretation?.aiUsed ?? false, missing, material };
  if (!material || qty === null || neededBy === null) return { ...response, recommendation: null };

  const built = buildRecommendation(data, {
    materialId: material.id, qty, neededBy, excludeSupplierId: body.excludeSupplierId,
    includeNetwork: body.includeNetwork ?? true,
  });
  const explained = body.explain === false
    ? { rationale: templateRationale(built, data.today), aiUsed: false }
    : await explainRecommendation(built, data.today, userId);
  const note = built.stockCoverDays !== null && built.stockSource
    ? risk.estimateWithSource(risk[built.stockSource]) : risk.estimateNote;
  const rationale = built.candidates.length ? `${explained.rationale} ${note}` : explained.rationale;
  const planOrders = body.excludeSupplierId ? plansForRequest(data, {
    materialId: material.id, qty, neededBy, excludeSupplierId: body.excludeSupplierId,
  }) : [];
  return { ...response, recommendation: { ...built, ...explained, rationale, ...(planOrders.length && { planOrders }) } };
}
