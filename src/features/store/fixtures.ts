import type { Candidate, Material, Recommendation } from "@/domain/types";
import type { CartItem } from "@/features/cart/store";

export const material: Material = {
  id: "m1", name: "Oluklu koli", category: "packaging", unit: "koli",
  requiresApproval: true, unitWeightKg: 0.2, unitVolumeDm3: 1,
};

export const best: Candidate = {
  supplierId: "s1", supplierName: "Kutu A", city: "Bursa", relation: "own",
  approval: "approved", approvalRequired: true,
  score: {
    supplierId: "s1", scope: "company", score: 86, breakdown: null,
    deliveries: 12, distinctBuyers: 1, confidence: "medium",
  },
  availability: { status: "confirmed", availableQty: 2500, updatedAt: "2026-12-20" },
  leadTime: {
    prepDaysP50: 1, prepDaysP80: 2, transitDays: 1, totalDaysP50: 2, totalDaysP80: 3,
    samples: 3, basis: "history", totalDaysSamples: [2, 2, 3],
  },
  onTimeProbability: 0.86,
  freight: { mode: "ltl", distanceKm: 100, chargeableKg: 400, costTry: 2500, transitDays: 1 },
  unitPriceTry: 5, materialCostTry: 10000, expectedDelayDays: 0.1,
  expectedDowntimeCostTry: 1000, expectedTotalCostTry: 13500, flags: [], facts: ["Yerel tedarikçi"],
};

export const recommendation: Recommendation = {
  request: { materialId: "m1", qty: 2000, neededBy: "2026-12-23", includeNetwork: true, excludeSupplierId: "s0" },
  downtimeFrom: "2026-12-23", stockCoverDays: null,
  candidates: [best],
  baseline: { supplierId: "s0", supplierName: "Kutu B", expectedDelayDays: 2, expectedDowntimeCostTry: 20000 },
  rationale: "İlk aday zamanında teslim edebilir.", aiUsed: false,
};


export const item: CartItem = {
  supplierId: best.supplierId, supplierName: best.supplierName, city: best.city, relation: best.relation,
  materialId: material.id, materialName: material.name, unit: material.unit, qty: 2000, neededBy: "2026-12-23",
  expectedTotalTry: best.expectedTotalCostTry, onTimeProbability: best.onTimeProbability,
  addedAt: "2026-12-20T12:00:00Z",
};
