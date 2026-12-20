import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/recommend/route";
import { addDays } from "@/domain/dates";
import { getOverview } from "./queries";
import { createAvailabilityRequest, resetDataset, respondToAvailabilityRequest } from "./store";
import { api, buyer, login, scopeFor, snapshot, setupTestDatabase } from "./test-db";
import { buildRecommendation, recommend, ValidationError } from "./recommend";
import { isTruePlan } from "@/features/assistant/helpers";
import { messages as assistantMessages } from "@/features/assistant/messages";

vi.mock("next/server", () => ({ connection: async () => {} }));

const hero = {
  materialId: "m-koli", qty: 2000, neededBy: "2026-12-23",
  excludeSupplierId: "s-marmara-koli", includeNetwork: true,
};
const text = "23 Aralık'a kadar 2.000 koli lazım";

setupTestDatabase();

beforeEach(() => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.EACHLABS_API_KEY;
});

describe("recommendations", () => {
  it("ranks the full hero list and estimates the cost of waiting", async () => {
    const result = await recommend(await snapshot(), hero);
    expect(result.missing).toEqual([]);
    expect(result.recommendation?.aiUsed).toBe(false);
    expect(result.recommendation?.rationale).toContain("İnegöl Ambalaj");
    const { candidates, baseline } = result.recommendation!;
    expect(result.recommendation).toMatchObject({ downtimeFrom: hero.neededBy, stockCoverDays: null });
    expect(Math.round(candidates[0].onTimeProbability * 100)).toBe(95);
    expect(candidates.map(c => c.supplierId)).toEqual([
      "s-inegol-ambalaj", "s-sakarya-karton", "s-izmir-paket", "s-gebze-oluklu", "s-eskisehir-ambalaj",
    ]);
    expect(candidates[0]).toMatchObject({
      relation: "own", score: { scope: "company" }, expectedTotalCostTry: 38200,
      freight: { costTry: 1800, vehicleType: "truck", transitDays: 1 },
      leadTime: { transitDays: 1, transitSamples: 25, totalDaysP50: 2, totalDaysP80: 3 },
    });
    expect(candidates[1]).toMatchObject({
      flags: expect.arrayContaining(["price-unknown"]), relation: "network",
      unitPriceTry: null, score: { scope: "network", score: expect.any(Number) },
    });
    expect(candidates[1].leadTime).toMatchObject({ transitSamples: 0, transitDays: 2, totalDaysSamples: [] });
    expect(candidates[1].leadTime.sampleWeights).toBeUndefined();
    expect(candidates[2].score).toMatchObject({ score: null, hiddenReason: "too-few-buyers" });
    expect(candidates.at(-1)?.flags).toContain("capacity-insufficient");
    expect(baseline).toMatchObject({
      supplierId: hero.excludeSupplierId, expectedDelayDays: 6, expectedDowntimeCostTry: 1440000,
    });
  });

  it("uses the buyer's measured transit in both the waiting cost and risk centre", async () => {
    const data = await snapshot();
    const orders = new Set(data.orders.filter(order =>
      order.companyId === data.currentCompanyId && order.supplierId === hero.excludeSupplierId,
    ).map(order => order.id));
    for (const receipt of data.deliveries) {
      if (orders.has(receipt.orderId) && receipt.dispatchDate && receipt.deliveryDate) {
        receipt.deliveryDate = addDays(receipt.dispatchDate, 3);
      }
    }
    const risk = getOverview(data).risks.find(row => row.supplierId === hero.excludeSupplierId)!;
    expect(risk).toMatchObject({ expectedArrival: "2026-12-31", expectedDelayDays: 8 });
    expect(buildRecommendation(data, hero).baseline?.expectedDowntimeCostTry).toBe(1920000);
    expect(risk.expectedDowntimeCostTry).toBe(1920000);
  });

  it("uses the vehicle on the offer before applying a material default", async () => {
    const data = await snapshot();
    const offer = data.supplierMaterials.find(row => row.supplierId === "s-inegol-ambalaj")!;
    offer.vehicleType = "semi";
    expect(buildRecommendation(data, hero).candidates[0].freight).toMatchObject({
      vehicleType: "semi", loadShare: 1600 / 24000, transitDays: 1,
    });
  });

  it("keeps the hero recommendation and moves shared group and expired certificates down", async () => {
    const data = await snapshot();
    const marmara = data.suppliers.find(supplier => supplier.id === "s-marmara-koli")!;
    const gebze = data.suppliers.find(supplier => supplier.id === "s-gebze-oluklu")!;
    const eskisehir = data.suppliers.find(supplier => supplier.id === "s-eskisehir-ambalaj")!;
    gebze.groupId = marmara.groupId;
    eskisehir.certificates = [{ kind: "ISO 9001", expiresOn: "2026-12-22", source: "verified" }];
    const result = buildRecommendation(data, hero);
    expect(result.candidates[0]).toMatchObject({
      supplierId: "s-inegol-ambalaj", expectedTotalCostTry: 38200,
    });
    expect(Math.round(result.candidates[0].onTimeProbability * 100)).toBe(95);
    expect(result.candidates.findIndex(candidate => candidate.supplierId === "s-gebze-oluklu"))
      .toBeGreaterThan(result.candidates.findIndex(candidate => candidate.supplierId === "s-sakarya-karton"));
    expect(result.candidates.at(-1)).toMatchObject({
      supplierId: "s-eskisehir-ambalaj",
      profileWarnings: expect.arrayContaining([
        expect.objectContaining({ kind: "certExpiresBeforeDelivery" }),
      ]),
    });
  });

  it("uses seeded risks and counts only deliverable, on-time true plans", async () => {
    const data = await snapshot();
    const result = buildRecommendation(data, hero);
    const candidates = result.candidates;
    expect(candidates[0]).toMatchObject({
      supplierId: "s-inegol-ambalaj", expectedTotalCostTry: 38200,
    });
    expect(Math.round(candidates[0].onTimeProbability * 100)).toBe(95);
    const group = candidates.find(candidate => candidate.supplierId === "s-gebze-oluklu")!;
    const expired = candidates.find(candidate => candidate.supplierId === "s-eskisehir-ambalaj")!;
    const sakarya = candidates.find(candidate => candidate.supplierId === "s-sakarya-karton")!;
    expect(group.profileWarnings?.map(warning => warning.kind)).toContain("sameGroup");
    const clean = candidates.filter(candidate => !(candidate.profileWarnings ?? []).some(warning =>
      warning.kind === "sameGroup" || warning.kind === "certExpired" ||
      warning.kind === "certExpiresBeforeDelivery",
    ));
    const lastCleanIndex = Math.max(...clean.map(candidate => candidates.indexOf(candidate)));
    expect(candidates.indexOf(group)).toBeGreaterThan(lastCleanIndex);
    expect(expired.profileWarnings?.map(warning => warning.kind)).toContain("certExpired");
    expect(candidates.at(-1)?.supplierId).toBe(expired.supplierId);
    expect(sakarya.profileWarnings?.map(warning => warning.kind)).toContain("certExpiresSoon");
    const truePlans = candidates.filter(candidate =>
      isTruePlan(candidate, hero.qty, hero.neededBy, data.today),
    );
    expect(assistantMessages.planCount(candidates.length, truePlans.length))
      .toBe(`${candidates.length} firma listelendi. 1 firma tarihe ve miktara yetişiyor.`);
    expect(truePlans.map(candidate => candidate.supplierId)).toEqual(["s-inegol-ambalaj"]);
  });

  it("uses the requested material's cover for both alternatives and waiting", async () => {
    const data = await snapshot();
    data.stock.push({ materialId: hero.materialId, onHandQty: 50, dailyUseQty: 10, updatedAt: data.today });
    const result = buildRecommendation(data, hero);
    expect(result).toMatchObject({
      downtimeFrom: "2026-12-25", stockCoverDays: 5,
      baseline: { expectedDelayDays: 4, expectedDowntimeCostTry: 960000 },
    });
    const sakarya = result.candidates.find(c => c.supplierId === "s-sakarya-karton")!;
    expect(sakarya.expectedDowntimeCostTry).toBeLessThan(96000);
    expect(Math.round(sakarya.onTimeProbability * 100)).toBe(65);
  });

  it("reads Turkish text without Claude and lets explicit fields override it", async () => {
    const data = await snapshot();
    const response = await recommend(data, { text, excludeSupplierId: hero.excludeSupplierId });
    expect(response.parseAiUsed).toBe(false);
    expect(response.recommendation?.request).toEqual(hero);
    const other = { materialId: "m-palet", qty: 10, neededBy: "2026-12-25", includeNetwork: false };
    const changed = await recommend(data, { text, ...other });
    expect(changed.parsed).toMatchObject({ materialId: other.materialId, qty: other.qty, neededBy: other.neededBy });
    expect(changed.recommendation?.request).toEqual(other);
    expect(changed.recommendation?.baseline).toBeNull();
  });

  it("replaces the own supplier the sentence says cannot deliver", async () => {
    const response = await recommend(await snapshot(), {
      text: "23 Aralık'a kadar 2.000 koli lazım, Marmara bu hafta gönderemiyor",
    });
    expect(response.recommendation?.request.excludeSupplierId).toBe("s-marmara-koli");
    expect(response.recommendation?.baseline?.expectedDelayDays).toBe(6);
    const plain = await recommend(await snapshot(), { text: "Marmara'dan 23 Aralık'a 2.000 koli" });
    expect(plain.recommendation?.request.excludeSupplierId).toBeUndefined();
  });

  it("asks only for fields still missing", async () => {
    expect(await recommend(await snapshot(), { text: "koli lazım" })).toMatchObject({
      material: { id: "m-koli" }, missing: ["qty", "neededBy"], recommendation: null,
    });
    expect(await recommend(await snapshot(), {})).toMatchObject({
      material: null, missing: ["material", "qty", "neededBy"], recommendation: null,
    });
  });

  it.each([{ qty: 0 }, { qty: -1 }, { neededBy: "2026-12-19" }, { neededBy: "2027-02-30" },
    { materialId: "missing" }])("rejects invalid input %o even with missing fields", async fields => {
    await expect(recommend(await snapshot(), fields)).rejects.toThrow(ValidationError);
    const data = await snapshot();
    expect(() => buildRecommendation(data, { ...hero, ...fields })).toThrow(ValidationError);
  });

  it("returns a Turkish 400 for an unknown material", async () => {
    const response = await POST(api("/api/recommend", await login("buyer"), { ...hero, materialId: "missing" }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Malzeme bulunamadı." });
  });

  it("uses only the buyer's history and latest price for own suppliers", async () => {
    const data = await snapshot();
    const request = { ...hero, includeNetwork: false };
    const before = buildRecommendation(data, request);
    expect(before.candidates.map(c => c.supplierId)).toEqual([
      "s-inegol-ambalaj", "s-gebze-oluklu", "s-eskisehir-ambalaj",
    ]);
    const supplierId = before.candidates[0].supplierId;
    const companyId = "c2";
    const order = data.orders.find(o => o.supplierId === supplierId && o.materialId === hero.materialId)!;
    data.orders.push({ ...order, id: "other", companyId, orderDate: data.today, unitPriceTry: 9999 });
    data.deliveries.push({ orderId: "other", dispatchDate: data.today, deliveryDate: data.today });
    expect(buildRecommendation(data, request)).toEqual(before);
  });

  it("uses the confirmed dispatch day and falls back to P50 without sufficient weeks", async () => {
    const request = await createAvailabilityRequest(buyer, {
      supplierId: hero.excludeSupplierId, materialId: hero.materialId,
      qty: hero.qty, neededBy: hero.neededBy,
    });
    await respondToAvailabilityRequest(scopeFor(request.supplierId), request.id, {
      status: "confirmed", confirmedQty: hero.qty, confirmedDispatchDate: "2026-12-25", unitPriceTry: 17.4,
    });
    const confirmed = await snapshot();
    expect(buildRecommendation(confirmed, hero).baseline?.expectedDelayDays).toBe(3);
    confirmed.capacity = [];
    expect(buildRecommendation(confirmed, hero).baseline?.expectedDelayDays).toBe(3);

    await resetDataset(buyer);
    const fresh = await snapshot();
    fresh.capacity = [];
    const all = buildRecommendation(fresh, { ...hero, excludeSupplierId: undefined });
    const original = all.candidates.find(c => c.supplierId === hero.excludeSupplierId)!;
    expect(buildRecommendation(fresh, hero).baseline?.expectedDelayDays)
      .toBe(Math.max(0, original.leadTime.totalDaysP50 - 3));
  });

  it("judges a candidate by the dispatch date it confirmed", async () => {
    const data = await snapshot();
    const sakarya = (rec: ReturnType<typeof buildRecommendation>) =>
      rec.candidates.find(c => c.supplierId === "s-sakarya-karton")!;
    const before = sakarya(buildRecommendation(data, hero));
    const request = await createAvailabilityRequest(buyer, {
      supplierId: "s-sakarya-karton", materialId: hero.materialId,
      qty: hero.qty, neededBy: hero.neededBy,
    });
    await respondToAvailabilityRequest(scopeFor(request.supplierId), request.id, {
      status: "confirmed", confirmedQty: hero.qty, confirmedDispatchDate: "2026-12-21", unitPriceTry: 17.4,
    });
    const after = sakarya(buildRecommendation(await snapshot(), hero));
    expect(after.availability.status).toBe("confirmed");
    expect([before, after].map(c => Math.round(c.onTimeProbability * 100))).toEqual([65, 89]);
    expect([before, after].map(c => c.expectedDowntimeCostTry)).toEqual([96000, 24000]);
    expect(after.facts[0]).toBe("Tedarikçi 21 Ara 2026 sevkini onayladı");
  });
});
