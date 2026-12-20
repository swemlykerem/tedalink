import { z } from "zod";
import { addDays, compareDates, daysBetween } from "@/domain/dates";
import { quoteFreight } from "@/domain/freight";
import { estimateLeadTime } from "@/domain/leadtime";
import { compareWithWaiting } from "@/domain/plan-b";
import { rankCandidates, type CandidateInput } from "@/domain/ranking";
import { computeSupplierScore } from "@/domain/scoring";
import { percentile } from "@/domain/stats";
import { profileRisks } from "@/domain/profile";
import { materialUse, stockForecast } from "@/domain/production";
import { messages as risk } from "@/features/risk/messages";
import type {
  Baseline, Dataset, IsoDate, LeadTimeEstimate, ParsedRequest, PurchaseOrder, Recommendation,
  RecommendationRequest, Supplier,
} from "@/domain/types";
import { formatDateTr } from "./ai/text";
import type { RecommendRequestBody, RecommendResponse } from "@/lib/api-types";
import { explainRecommendation, interpretRequest, templateRationale } from "./ai";
import { normalizeTr } from "./ai/parse-fallback";
import { buyerTerms, currentCompany, dispatchWeek, scoredDeliveries } from "./queries";

export class ValidationError extends Error {}

function validate(data: Dataset, fields: Pick<ParsedRequest, "materialId" | "qty" | "neededBy">) {
  const { materialId, qty, neededBy } = fields;
  const material = data.materials.find(m => m.id === materialId) ?? null;
  if (materialId !== null && !material) throw new ValidationError("Malzeme bulunamadı.");
  if (qty !== null && (!Number.isFinite(qty) || qty <= 0)) {
    throw new ValidationError("Miktar sıfırdan büyük olmalı.");
  }
  if (neededBy !== null && (!z.iso.date().safeParse(neededBy).success || neededBy < data.today)) {
    throw new ValidationError("Bugünü veya daha sonraki geçerli bir tarihi seçin.");
  }
  return material;
}

/**
 * A supplier that confirmed a dispatch date for this need is judged by that date: arrival =
 * confirmed dispatch + how late it dispatched against its own promises before + transit.
 * Without dispatch history the confirmed date counts as a stated promise.
 */
export function confirmedLeadTime(
  data: Dataset, request: RecommendationRequest, supplierId: string, orders: PurchaseOrder[], base: LeadTimeEstimate,
): { leadTime: LeadTimeEstimate; dispatchDate: IsoDate } | null {
  const confirmed = data.availabilityRequests.findLast(r =>
    r.companyId === data.currentCompanyId && r.supplierId === supplierId && r.materialId === request.materialId &&
    r.status === "confirmed" && r.confirmedDispatchDate !== undefined && (r.confirmedQty ?? 0) >= request.qty);
  if (!confirmed?.confirmedDispatchDate) return null;
  const dispatchDate = confirmed.confirmedDispatchDate;
  const prep = Math.max(0, daysBetween(data.today, dispatchDate));
  const dispatched = new Map(data.deliveries.flatMap(d => (d.dispatchDate ? [[d.orderId, d.dispatchDate] as const] : [])));
  const slips = orders.flatMap(o => {
    const actual = dispatched.get(o.id);
    return actual ? [Math.max(0, daysBetween(o.promisedDispatchDate, actual))] : [];
  });
  const history = slips.length >= 5;
  const prepDaysP50 = prep + (history ? percentile(slips, 50) : 0);
  const prepDaysP80 = prep + (history ? percentile(slips, 80) : 0);
  return {
    dispatchDate,
    leadTime: {
      basis: history ? "history" : "stated",
      samples: slips.length,
      prepDaysP50,
      prepDaysP80,
      transitDays: base.transitDays,
      totalDaysP50: prepDaysP50 + base.transitDays,
      totalDaysP80: prepDaysP80 + base.transitDays,
      totalDaysSamples: history ? slips.map(s => prep + s + base.transitDays) : [],
    },
  };
}

function waitingCost(
  data: Dataset, request: RecommendationRequest, supplier: Supplier, leadTime: LeadTimeEstimate,
  downtimeStart: IsoDate,
): Baseline {
  const { materialId, qty, neededBy } = request;
  const week = dispatchWeek(data.today);
  const first = data.capacity.filter(c => c.supplierId === supplier.id && c.materialId === materialId &&
    c.weekStart >= week && c.availableQty >= qty)
    .sort((a, b) => compareDates(a.weekStart, b.weekStart))[0];
  const confirmed = data.availabilityRequests.findLast(r =>
    r.companyId === data.currentCompanyId && r.supplierId === supplier.id && r.materialId === materialId &&
    r.qty === qty && r.neededBy === neededBy && r.status === "confirmed" && (r.confirmedQty ?? 0) >= qty);
  const arrival = first
    ? addDays(confirmed?.confirmedDispatchDate ?? first.weekStart, leadTime.transitDays)
    : addDays(data.today, leadTime.totalDaysP50);
  const expectedDelayDays = Math.max(0, daysBetween(downtimeStart, arrival));
  return {
    supplierId: supplier.id, supplierName: supplier.name, expectedDelayDays,
    expectedDowntimeCostTry: expectedDelayDays * currentCompany(data).downtimeCostPerDayTry,
  };
}

export function buildRecommendation(
  data: Dataset, request: RecommendationRequest,
): Omit<Recommendation, "rationale" | "aiUsed"> {
  const material = validate(data, request)!;
  const buyer = currentCompany(data);
  const { today, deliveries } = data;
  const stock = data.stock.find(row => row.materialId === material.id);
  const { stopDate: downtimeStart, coverDays, source } = stockForecast({
    stock, today, neededBy: request.neededBy, use: materialUse(data).get(material.id),
  });
  const scored = scoredDeliveries(data);
  const week = dispatchWeek(today);
  const inputs: CandidateInput[] = [];
  const confirmedDispatch = new Map<string, IsoDate>();
  let baseline: Baseline | null = null;
  for (const { supplierId, materialId, statedPrepDays } of data.supplierMaterials) {
    if (materialId !== material.id) continue;
    const excluded = supplierId === request.excludeSupplierId;
    const orders = data.orders.filter(o => o.supplierId === supplierId);
    const buyerOrders = orders.filter(o => o.companyId === buyer.id);
    const own = buyerOrders.length > 0;
    if (!own && !request.includeNetwork && !excluded) continue;

    const supplier = data.suppliers.find(s => s.id === supplierId)!;
    const freight = quoteFreight({ from: supplier.location, to: buyer.location, material, qty: request.qty });
    const historyOrders = own ? buyerOrders : orders;
    const estimated = estimateLeadTime({
      supplierId, materialId, statedPrepDays, transitDays: freight.transitDays,
      orders: historyOrders, deliveries,
    });
    const confirmed = excluded ? null : confirmedLeadTime(data, request, supplierId, historyOrders, estimated);
    if (confirmed) confirmedDispatch.set(supplierId, confirmed.dispatchDate);
    const leadTime = confirmed?.leadTime ?? estimated;
    if (excluded) {
      baseline = waitingCost(data, request, supplier, leadTime, downtimeStart);
      continue;
    }
    const { approval, lastUnitPriceTry } = buyerTerms(data, supplierId, materialId);
    inputs.push({
      supplier, relation: own ? "own" : "network", approval, approvalRequired: material.requiresApproval,
      score: computeSupplierScore({
        supplierId, scope: own ? "company" : "network", companyId: own ? buyer.id : undefined,
        orders, deliveries: scored,
      }),
      capacity: data.capacity.find(c =>
        c.supplierId === supplierId && c.materialId === materialId && c.weekStart === week) ?? null,
      leadTime, freight, unitPriceTry: lastUnitPriceTry,
    });
  }
  if (request.excludeSupplierId && !baseline) {
    throw new ValidationError("Mevcut tedarikçi bu malzeme için bulunamadı.");
  }
  const failedSupplier = data.suppliers.find(supplier => supplier.id === request.excludeSupplierId);
  const candidates = rankCandidates({ inputs, request, material, buyer, today, stopDate: downtimeStart }).map(candidate => {
    const dispatchDate = confirmedDispatch.get(candidate.supplierId);
    const supplier = data.suppliers.find(item => item.id === candidate.supplierId)!;
    const profileWarnings = profileRisks(supplier, failedSupplier, material, request.neededBy, today);
    const facts = [
      ...(dispatchDate ? [`Tedarikçi ${formatDateTr(dispatchDate)} sevkini onayladı`] : []),
      ...candidate.facts,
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
    if (candidate.relation === "network") candidate.leadTime.totalDaysSamples = [];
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
    ? { rationale: templateRationale(built), aiUsed: false }
    : await explainRecommendation(built, userId);
  const note = built.stockCoverDays !== null && built.stockSource
    ? risk.estimateWithSource(risk[built.stockSource]) : risk.estimateNote;
  const rationale = built.candidates.length ? `${explained.rationale} ${note}` : explained.rationale;
  return { ...response, recommendation: { ...built, ...explained, rationale } };
}
