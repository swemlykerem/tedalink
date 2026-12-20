import { describe, expect, it } from "vitest";
import type { Candidate } from "@/domain/types";
import { best, item } from "./fixtures";
import { arrivalDate, defaultFilters, extraFacts, filterOffers, groupByMaterial, sortOffers } from "./helpers";

const network: Candidate = {
  ...best, supplierId: "s2", relation: "network", approval: "pending",
  availability: { ...best.availability, status: "declared" },
  flags: ["needs-approval", "capacity-unconfirmed", "misses-date", "price-unknown"],
  unitPriceTry: null, expectedTotalCostTry: null, materialCostTry: null,
  score: { ...best.score, score: null, hiddenReason: "too-few-buyers" },
};
const fast: Candidate = {
  ...best, supplierId: "s3", expectedTotalCostTry: 24000, onTimeProbability: 0.98,
  leadTime: { ...best.leadTime, totalDaysP50: 1, totalDaysP80: 4 },
  score: { ...best.score, score: 91 }, freight: { ...best.freight, distanceKm: 12 },
};

describe("filterOffers", () => {
  const offers = [network, best];
  it("keeps API order and filters by relationship", () => {
    expect(filterOffers(offers, defaultFilters)).toEqual(offers);
    expect(filterOffers(offers, { ...defaultFilters, relation: "network" })).toEqual([network]);
    expect(filterOffers(offers, { ...defaultFilters, relation: "own" })).toEqual([best]);
  });

  it.each(["approved", "confirmed", "onTime", "priced"] as const)("applies %s independently", (key) => {
    expect(filterOffers(offers, { ...defaultFilters, [key]: true })).toEqual([best]);
  });

  it("combines filters and checks the date flag rather than a probability threshold", () => {
    const unflagged = { ...network, flags: [], onTimeProbability: 0.2 };
    const filters = { ...defaultFilters, relation: "network" as const, onTime: true };
    expect(filterOffers([...offers, unflagged], filters)).toEqual([unflagged]);
    expect(filterOffers([...offers, unflagged], { ...filters, confirmed: true })).toEqual([]);
  });
});

describe("sortOffers", () => {
  const offers = Object.freeze([network, best, fast]);
  it("retains original ranks and sorts null totals and scores last", () => {
    expect(sortOffers(offers, "total")).toEqual([best, fast, network]);
    expect(sortOffers(offers, "score")).toEqual([fast, best, network]);
    expect(sortOffers(offers, "recommended")).toEqual([network, best, fast]);
  });
  it.each(["arrival", "distance", "probability"] as const)("sorts by %s with stable ties", (key) => {
    expect(sortOffers(offers, key)).toEqual([fast, network, best]);
  });
});

it("uses calendar days to P50 even across year boundaries", () => {
  expect(arrivalDate("2026-12-31", best.leadTime)).toBe("2027-01-02");
  expect(arrivalDate("2028-02-27", best.leadTime)).toBe("2028-02-29");
});

it("groups by material ID and keeps line order after edits", () => {
  const other = { ...item, materialId: "m2", addedAt: "2026-12-20T12:01:00Z" };
  const second = { ...item, supplierId: "s2", addedAt: "2026-12-20T13:00:00Z" };
  const edited = { ...item, qty: 250 };
  expect(groupByMaterial([other, second, edited])).toEqual([[edited, second], [other]]);
  expect(groupByMaterial([])).toEqual([]);
});

describe("extraFacts", () => {
  it("drops facts the card already shows and keeps the rest", () => {
    const facts = [
      "Tedarikçi 21 Ara 2026 sevkini onayladı",
      "23 Ara 2026 tarihine yetişme olasılığı %47",
      "Tahmini varış 4 gün",
      "Nakliye 1.991 TL (parsiyel, 333 km)",
      "Beklenen duruş maliyeti 264.000 TL",
      "Fiyatı bilinmiyor, teklif iste",
      "Sertifika beyana dayalı",
    ];
    const profileWarnings = [{ kind: "certDeclared" as const, message: "Sertifika beyana dayalı" }];
    expect(extraFacts({ facts, profileWarnings })).toEqual([
      "Tedarikçi 21 Ara 2026 sevkini onayladı",
      "Fiyatı bilinmiyor, teklif iste",
    ]);
  });
});
