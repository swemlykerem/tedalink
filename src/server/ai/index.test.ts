import { beforeEach, describe, expect, it } from "vitest";
import type { Candidate, LeadTimeEstimate, Material, Recommendation } from "@/domain/types";
import { explainRecommendation, factsForModel, interpretRequest, templateRationale } from "./index";

const leadTime: LeadTimeEstimate = {
  prepDaysP50: 1,
  prepDaysP80: 2,
  transitDays: 1,
  totalDaysP50: 2,
  totalDaysP80: 3,
  samples: 20,
  basis: "history",
  totalDaysSamples: [2, 2, 3],
};

function candidate(over: Partial<Candidate>): Candidate {
  return {
    supplierId: "s-x",
    supplierName: "X Ambalaj",
    city: "Bursa",
    relation: "own",
    approval: "approved",
    approvalRequired: false,
    score: { supplierId: "s-x", scope: "company", score: 92, breakdown: null, deliveries: 25, distinctBuyers: 1, confidence: "high" },
    availability: { status: "confirmed", availableQty: 3000, updatedAt: "2026-12-20" },
    leadTime,
    onTimeProbability: 0.86,
    freight: { mode: "ltl", distanceKm: 60, chargeableKg: 900, costTry: 1500, transitDays: 2 },
    unitPriceTry: 18.4,
    materialCostTry: 36800,
    expectedDelayDays: 0.2,
    expectedDowntimeCostTry: 48000,
    expectedTotalCostTry: 86300,
    flags: [],
    facts: ["X Ambalaj onaylı tedarikçi listende"],
    ...over,
  };
}

const rec: Omit<Recommendation, "rationale" | "aiUsed"> = {
  request: { materialId: "m-koli", qty: 2000, neededBy: "2026-12-23", includeNetwork: true, excludeSupplierId: "s-m" },
  downtimeFrom: "2026-12-23",
  stockCoverDays: null,
  candidates: [
    candidate({}),
    candidate({
      supplierId: "s-g",
      supplierName: "G Oluklu",
      onTimeProbability: 0.38,
      flags: ["misses-date", "capacity-unconfirmed"],
      facts: ["G Oluklu sık gecikiyor"],
    }),
  ],
  baseline: { supplierId: "s-m", supplierName: "M Koli", expectedDelayDays: 6, expectedDowntimeCostTry: 1440000 },
};

describe("ai facade without a key", () => {
  beforeEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.EACHLABS_API_KEY;
  });

  it("reads the sentence with the rules", async () => {
    const materials: Material[] = [
      { id: "m-koli", name: "Oluklu koli 40x30x30 (5 kat)", category: "packaging", unit: "koli", unitWeightKg: 0.45, unitVolumeDm3: 2.4, requiresApproval: false },
    ];
    const result = await interpretRequest("23 Aralık'a 2 bin koli, ali@firma.com", { materials, today: "2026-12-20" });
    expect(result.aiUsed).toBe(false);
    expect(result.parsed).toMatchObject({ materialId: "m-koli", qty: 2000, neededBy: "2026-12-23" });
  });

  it("explains with the template", async () => {
    const result = await explainRecommendation(rec, "2026-12-20");
    expect(result.aiUsed).toBe(false);
    expect(result.rationale).toBe(templateRationale(rec, "2026-12-20"));
    expect(result.rationale).toBe(
      "Öneri: X Ambalaj ile zamanında teslim olasılığı %86, beklenen toplam maliyet 86.300 TL. " +
      "M Koli firmasını beklersen tahmini duruş maliyeti 1.440.000 TL.",
    );
  });

  it("asks for a quote when the price is unknown and omits absent waiting costs", () => {
    const plan = { ...rec, candidates: [candidate({ expectedTotalCostTry: null })], baseline: null };
    expect(templateRationale(plan, "2026-12-20")).toBe(
      "Öneri: X Ambalaj ile zamanında teslim olasılığı %86, fiyat için teklif iste.",
    );
  });

  it("leads with the current supplier when switching costs the same", () => {
    const baseline = { ...rec.baseline!, expectedDowntimeCostTry: 49500 };
    expect(templateRationale({ ...rec, baseline }, "2026-12-20")).toBe(
      "M Koli firmasını bekle ve erken veya kısmi sevkiyat iste. " +
      "Alternatifler tasarruf sağlamıyor (duruş 49.500 TL, en iyi alternatifte duruş ve ek nakliye 49.500 TL).",
    );
  });

  it("uses the material's own unit for quantities", () => {
    const request = { ...rec.request, materialId: "m-kaplama", qty: 800 };
    expect(factsForModel({ ...rec, request }, "2026-12-20")).toContain("800 kg");
  });

  it("gives the model codes instead of supplier names", () => {
    const facts = factsForModel(rec, "2026-12-20");
    expect(facts).toContain("T1 (1. sırada)");
    expect(facts).toContain("T1 onaylı tedarikçi listende");
    expect(facts).not.toContain("X Ambalaj");
    expect(facts).not.toContain("G Oluklu");
    expect(facts).toContain("MEVCUT");
  });
});
