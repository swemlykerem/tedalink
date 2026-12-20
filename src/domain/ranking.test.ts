import { describe, expect, it } from "vitest";
import { rankCandidates, type CandidateInput } from "./ranking";
import type { Company, LeadTimeEstimate, Material, RecommendationRequest } from "./types";

const today = "2026-12-20";
const material: Material = {
  id: "m1",
  name: "Metal düğme 17 mm",
  category: "fasteners",
  unit: "adet",
  unitWeightKg: 0.05,
  unitVolumeDm3: 0.01,
  requiresApproval: true,
};
const request: RecommendationRequest = {
  materialId: material.id,
  qty: 100,
  neededBy: "2026-12-23",
  includeNetwork: true,
};
const buyer: Company = {
  id: "buyer",
  name: "Alıcı A",
  sector: "Sanayi",
  location: { city: "Bursa", lat: 40.1885, lon: 29.061 },
  downtimeCostPerDayTry: 1000,
};
const leadTime: LeadTimeEstimate = {
  basis: "history",
  samples: 5,
  totalDaysSamples: [2, 2, 2, 3, 3],
  prepDaysP50: 1,
  prepDaysP80: 2,
  totalDaysP50: 2,
  totalDaysP80: 3,
  transitDays: 1,
};
const freight = {
  mode: "ftl",
  distanceKm: 160,
  costTry: 6540,
  chargeableKg: 15000,
  transitDays: 1,
} as const;

function input(id: string, overrides: Partial<CandidateInput> = {}): CandidateInput {
  return {
    supplier: {
      id,
      name: `Tedarikçi ${id}`,
      location: { city: "İstanbul", lat: 41.0082, lon: 28.9784 },
      categories: [material.category],
      isSoleProprietorship: false,
    },
    relation: "own",
    approval: "approved",
    approvalRequired: material.requiresApproval,
    score: {
      supplierId: id,
      scope: "company",
      score: 92,
      breakdown: { onTimeRate: 0.94, avgLateDays: 0.4, quantityAccuracy: 1, qualityAcceptRate: 1 },
      deliveries: 52,
      distinctBuyers: 1,
      confidence: "high",
    },
    capacity: capacity(id),
    leadTime,
    freight,
    unitPriceTry: 10,
    ...overrides,
  };
}

function capacity(supplierId: string, availableQty = 100) {
  return {
    supplierId,
    materialId: material.id,
    weekStart: "2026-12-21",
    availableQty,
    updatedAt: "2026-12-19",
    source: "supplier-confirmed" as const,
  };
}

function rank(inputs: CandidateInput[], downtimeCostPerDayTry = 1000) {
  return rankCandidates({
    inputs, request, material, today, buyer: { ...buyer, downtimeCostPerDayTry },
  });
}

describe("candidate delivery and cost", () => {
  it("weights deadline and downtime together while shrinking by real orders, not combinations", () => {
    const [candidate] = rank([input("A", {
      leadTime: { ...leadTime, samples: 5, totalDaysSamples: [2, 5], sampleWeights: [9, 3] },
    })]);
    expect(candidate.onTimeProbability).toBeCloseTo((5 * 0.75 + 1) / 7);
    expect(candidate.expectedDelayDays).toBe(0.5);
    expect(candidate.expectedDowntimeCostTry).toBe(500);
  });

  it("charges downtime before the deadline even for on-time historical deliveries", () => {
    const args = { inputs: [input("A")], request, material, buyer, today };
    const stock = { materialId: material.id, onHandQty: 3, dailyUseQty: 2, updatedAt: today };
    const [original] = rankCandidates(args);
    expect(original).toMatchObject({
      onTimeProbability: 6 / 7, flags: [], expectedDelayDays: 0, expectedDowntimeCostTry: 0,
    });
    expect(rankCandidates({ ...args, stock: { ...stock, dailyUseQty: 0 } })).toEqual([original]);
    expect(rankCandidates({ ...args, stock })[0]).toMatchObject({
      onTimeProbability: 6 / 7, flags: [], expectedDelayDays: 1.4, expectedDowntimeCostTry: 1400,
    });
  });

  it("keeps a missed deadline when stock covers a late stated delivery", () => {
    const inputs = [input("A", {
      leadTime: { ...leadTime, basis: "stated", totalDaysP50: 5, totalDaysP80: 6, totalDaysSamples: [] },
    })];
    const stock = { materialId: material.id, onHandQty: 6, dailyUseQty: 1, updatedAt: today };
    expect(rank(inputs)[0]).toMatchObject({
      onTimeProbability: 0.1, flags: ["misses-date"], expectedDelayDays: 2, expectedDowntimeCostTry: 2000,
    });
    expect(rankCandidates({ inputs, request, material, buyer, today, stock })[0]).toMatchObject({
      onTimeProbability: 0.1, flags: ["misses-date"], expectedDelayDays: 0, expectedDowntimeCostTry: 0,
    });
  });

  it("switches from cheap to reliable when a day of downtime becomes expensive", () => {
    const cheap = input("cheap", {
      unitPriceTry: 8,
      leadTime: { ...leadTime, totalDaysSamples: [2, 2, 3, 3, 8] },
    });
    const reliable = input("reliable");
    const inputs = [cheap, reliable];
    expect(rank(inputs, 50).map(c => c.supplierId)).toEqual(["cheap", "reliable"]);
    const high = rank(inputs, 1000);
    expect(high.map(c => c.supplierId)).toEqual(["reliable", "cheap"]);
    expect(high.map(c => c.expectedTotalCostTry)).toEqual([7540, 8340]);
    expect(inputs).toEqual([cheap, reliable]);
  });

  it("counts arrivals on the deadline, smooths probability and averages only positive delays over all orders", () => {
    const [candidate] = rank([input("A", {
      leadTime: { ...leadTime, samples: 6, totalDaysSamples: [1, 2, 3, 3, 4, 4], totalDaysP80: 4 },
      unitPriceTry: 10.126,
    })], 41001);
    expect(candidate).toMatchObject({
      onTimeProbability: 5 / 8,
      expectedDelayDays: 0.3,
      expectedDowntimeCostTry: 12300,
      materialCostTry: 1013,
      expectedTotalCostTry: 19853,
    });
    expect(candidate.facts).toContain("Beklenen duruş maliyeti 12.300 TL");
  });

  it.each([
    [2, 3, 0.9, 0],
    [3, 3, 0.9, 0],
    [3, 4, 0.5, 0],
    [5, 6, 0.1, 2],
  ])("uses stated P50 of %i and P80 of %i for a three-day deadline", (p50, p80, probability, delay) => {
    const [candidate] = rank([input("A", {
      leadTime: {
        ...leadTime, basis: "stated", samples: 0, totalDaysSamples: [],
        prepDaysP50: p50 - 1, prepDaysP80: p80 - 1, totalDaysP50: p50, totalDaysP80: p80,
      },
    })]);
    expect(candidate.onTimeProbability).toBe(probability);
    expect(candidate.expectedDelayDays).toBe(delay);
    expect(candidate.flags).toEqual(delay > 0 ? ["misses-date"] : []);
  });
});

describe("candidate priority and flags", () => {
  it("puts capacity shortages last even when approval is also missing", () => {
    const result = rank([
      input("short", { unitPriceTry: 1, approval: "none", capacity: capacity("short", 99) }),
      input("pending", { unitPriceTry: 2, approval: "pending" }),
      input("ready"),
      input("optional", { approvalRequired: false, approval: "not-approved", unitPriceTry: 9 }),
    ]);
    expect(result.map(c => c.supplierId)).toEqual(["optional", "ready", "pending", "short"]);
    expect(result[0].flags).toEqual([]);
    expect(result[1].availability).toEqual({ status: "confirmed", availableQty: 100, updatedAt: "2026-12-19" });
    expect(result[2].flags).toEqual(["needs-approval"]);
    expect(result[3].flags).toEqual(["needs-approval", "capacity-insufficient"]);
    expect(result[3].availability).toEqual({ status: "insufficient", availableQty: 99, updatedAt: "2026-12-19" });
  });

  it("marks declared and missing capacity as unconfirmed and flags low confidence", () => {
    const [declared, unknown] = rank([
      input("A", { capacity: { ...capacity("A"), source: "supplier-declared" } }),
      input("B", { capacity: null, score: { ...input("B").score, confidence: "low" } }),
    ]);
    expect(declared.availability).toEqual({ status: "declared", availableQty: 100, updatedAt: "2026-12-19" });
    expect(declared.flags).toEqual(["capacity-unconfirmed"]);
    expect(unknown.availability).toEqual({ status: "unknown", availableQty: null, updatedAt: null });
    expect(unknown.flags).toEqual(["capacity-unconfirmed", "low-data"]);
  });

  it("orders unknown prices as if they cost the highest known material cost", () => {
    const result = rank([
      input("slow", {
        unitPriceTry: null, freight: { ...freight, costTry: 300 },
        leadTime: { ...leadTime, totalDaysSamples: [2, 2, 3, 3, 8] },
      }),
      input("fast", { unitPriceTry: null, freight: { ...freight, costTry: 500 } }),
      input("priced"),
      input("pending", { approval: "pending", unitPriceTry: 0 }),
    ]);
    // Reference 1,000 TL (the priced one's 10 × 100): fast 1,500, slow 2,300, priced 7,540.
    expect(result.map(c => c.supplierId)).toEqual(["fast", "slow", "priced", "pending"]);
    expect(result[0]).toMatchObject({
      unitPriceTry: null, materialCostTry: null, expectedTotalCostTry: null, flags: ["price-unknown"],
    });
    expect(result[3].expectedTotalCostTry).toBe(6540);
  });

  it("breaks cost ties by higher probability then locale-independent supplier ID", () => {
    const result = rank([
      input("A", { leadTime: { ...leadTime, totalDaysSamples: [2, 2, 3, 3, 4] } }),
      input("a"),
      input("Z"),
    ], 0);
    expect(result.map(c => c.supplierId)).toEqual(["Z", "a", "A"]);
  });
});

describe("candidate facts", () => {
  it("preserves supplier details and distinguishes the historical rate from deadline probability", () => {
    const source = input("A");
    const [candidate] = rank([source]);
    expect(candidate).toMatchObject({
      supplierId: "A", supplierName: "Tedarikçi A", city: "İstanbul", relation: "own",
      approval: "approved", approvalRequired: true, score: source.score, leadTime, freight,
      onTimeProbability: 6 / 7,
    });
    expect(candidate.facts).toHaveLength(6);
    expect(candidate.facts).toEqual(expect.arrayContaining([
      "Zamanında teslim oranı %94 (52 teslimat)",
      "23 Ara 2026 tarihine yetişme olasılığı %86",
      "Tahmini varış 2–3 gün",
      "Nakliye 6.540 TL (komple araç, 160 km)",
      "Beklenen duruş maliyeti 0 TL",
      "Onaylı tedarikçi listende",
    ]));
  });

  it("explains a network quote without disclosing a hidden score", () => {
    const network = input("N", {
      relation: "network", approval: "none", unitPriceTry: null,
      freight: { ...freight, mode: "ltl" },
      score: { ...input("N").score, scope: "network", distinctBuyers: 4 },
    });
    const [visible] = rank([network]);
    expect(visible.facts).toContain("Ağ puanı 4 alıcının teslimatlarından");
    expect(visible.facts).toContain("Fiyatı bilinmiyor, teklif iste");
    expect(visible.facts).toContain("Nakliye 6.540 TL (parsiyel, 160 km)");

    const [hidden] = rank([{
      ...network, freight: { ...freight, mode: "parcel" },
      score: { ...network.score, score: null, breakdown: null, distinctBuyers: 2, hiddenReason: "too-few-buyers" },
    }]);
    expect(hidden.flags).toEqual(["needs-approval", "price-unknown", "low-data"]);
    expect(hidden.facts.join(" ")).not.toMatch(/Ağ puanı|teslim oranı/);
    expect(hidden.facts).toContain("Nakliye 6.540 TL (kargo, 160 km)");
  });
});
