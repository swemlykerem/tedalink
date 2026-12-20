import { describe, expect, it } from "vitest";
import json from "../data/dataset.json";
import { accounts } from "../data/demo-accounts.json";
import { leadTimeConfig } from "../src/domain/config";
import { addDays, addWorkingDays, daysBetween, mondayOf } from "../src/domain/dates";
import { stockCoverDays } from "../src/domain/stock";
import { materialUse } from "../src/domain/production";
import type { Dataset, Location, PurchaseOrder } from "../src/domain/types";
import { capabilityLabels } from "../src/features/suppliers/messages";
import { messages as risk } from "../src/features/risk/messages";
import { formatDate, formatDays, formatTry } from "../src/lib/format";
import { getOverview, getStock, getSuppliers } from "../src/server/queries";
import { buildRecommendation } from "../src/server/recommend";

const data = json as Dataset;
const demoBuyer = {
  ...data,
  stock: json.stock.filter(s => s.companyId === data.currentCompanyId),
  availabilityRequests: data.availabilityRequests.filter(r => r.companyId === data.currentCompanyId),
};

describe("Nilüfer buyer home", () => {
  it("preserves the ordered risk centre, including dates, reasons and visible stock cover", () => {
    const { risks, kpis } = getOverview(demoBuyer);
    expect(kpis).toMatchObject({ openOrders: 5, lateOpenOrders: 3, atRiskValueTry: 151403, onTimeRate90d: 61 / 72 });
    expect(risk.headline(risks.length)).toBe("Bugün 5 sipariş seni bekliyor");
    expect(formatTry(risks.reduce((sum, row) => sum + row.expectedDowntimeCostTry, 0))).toBe("1.920.000 TL");
    expect(risks.map(row => [
      row.orderId, row.supplierName, row.materialId, row.qty, row.promisedDeliveryDate,
      row.prefill.neededBy, row.expectedArrival, row.downtimeFrom, row.stockCoverDays,
      row.expectedDelayDays, row.expectedDowntimeCostTry, row.reason,
    ])).toEqual([
      ["po-41", "Marmara Koli", "m-koli", 2000, "2026-12-22", "2026-12-23", "2026-12-29",
        "2026-12-23", null, 6, 1440000, "Marmara Koli müsaitlik talebini reddetti."],
      ["po-238", "Yivkent Aksesuar", "m-civata", 30000, "2026-12-18", "2026-12-23", "2026-12-23",
        "2026-12-21", 1, 2, 480000, "Stok 1 gün yeter, teslimat stok bittikten 2 gün sonra bekleniyor."],
      ["po-288", "Kıvrılım Tekstil Malzemeleri", "m-yag", 350, "2026-12-18", "2026-12-23", "2026-12-23",
        "2026-12-26", 6, 0, 0, "Teslimat 2 gün gecikti."],
      ["po-361", "Bursa Boyahane", "m-kaplama", 500, "2026-12-19", "2026-12-23", "2026-12-22",
        "2026-12-23", null, 0, 0, "Teslimat 1 gün gecikti."],
      ["po-259", "Yivkent Aksesuar", "m-somun", 25000, "2026-12-22", "2026-12-23", "2026-12-23",
        "2026-12-23", null, 0, 0, "Teslimatın 1 gün gecikmesi bekleniyor."],
    ]);
    expect(formatDays(risks[0].expectedDelayDays)).toBe("6 gün");
    expect(risk.lineStops(formatDate(risks[1].downtimeFrom))).toBe("Hat durur: 21 Ara 2026");
    expect(risk.covered(formatDate(risks[2].downtimeFrom))).toBe("Stok 26 Ara 2026 tarihine kadar yetiyor.");
  });

  it("keeps İnegöl's buyer score and the December 23 box plan", () => {
    const { items } = getSuppliers(demoBuyer);
    expect(items.find(s => s.id === "s-inegol-ambalaj")).toMatchObject({
      companyScore: { score: 95, deliveries: 25 },
      networkScore: { score: 96, distinctBuyers: 3, deliveries: 41 },
    });
    const { candidates } = buildRecommendation(demoBuyer, {
      materialId: "m-koli", qty: 2000, neededBy: "2026-12-23", includeNetwork: true,
      excludeSupplierId: "s-marmara-koli",
    });
    expect(candidates[0]).toMatchObject({ supplierId: "s-inegol-ambalaj", expectedTotalCostTry: 38200 });
    expect(Math.round(candidates[0].onTimeProbability * 100)).toBe(95);
  });
});

it("keeps fourteen days of round-the-clock material consumption for the demo buyer", () => {
  expect(data.products.every(p => p.companyId === "c1")).toBe(true);
  expect(data.productionPlan.every(p => p.companyId === "c1")).toBe(true);
  const uses = materialUse(data);
  for (const [id, qty] of [["m-civata", 500], ["m-strec", 3], ["m-yag", 25]] as const) {
    expect(uses.get(id)?.daily).toEqual(Array(14).fill(qty));
  }
});
const { companies, materials, suppliers, supplierMaterials, approvals, capacity,
  orders, deliveries, disputes, availabilityRequests, today } = data;
const company = new Map(companies.map(c => [c.id, c]));
const supplier = new Map(suppliers.map(s => [s.id, s]));
const material = new Map(materials.map(m => [m.id, m]));
const order = new Map(orders.map(o => [o.id, o]));
const delivery = new Map(deliveries.map(d => [d.orderId, d]));

function pair(row: { supplierId: string; materialId: string }) {
  return `${row.supplierId}/${row.materialId}`;
}

const offers = new Map(supplierMaterials.map(item => [pair(item), item]));
const approval = new Map(approvals.map(a => [`${a.companyId}/${pair(a)}`, a.status]));

function transit(from: Location, to: Location) {
  const rad = Math.PI / 180;
  const cosine = Math.sin(from.lat * rad) * Math.sin(to.lat * rad)
    + Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * Math.cos((from.lon - to.lon) * rad);
  const roadKm = 6371 * Math.acos(Math.min(1, cosine)) * leadTimeConfig.roadFactor;
  return Math.max(1, Math.ceil(roadKm / (leadTimeConfig.roadSpeedKmh * leadTimeConfig.maxDrivingHours)));
}

function lateDays(o: PurchaseOrder) {
  return daysBetween(o.promisedDeliveryDate, delivery.get(o.id)!.deliveryDate!);
}

function completed(supplierId: string, companyId?: string) {
  return orders.filter(o => o.supplierId === supplierId && (!companyId || o.companyId === companyId)
    && delivery.get(o.id)?.deliveryDate);
}

function expectOnTime(rows: PurchaseOrder[], rate: number) {
  const actual = rows.filter(o => lateDays(o) <= 0).length / rows.length;
  expect(Math.abs(actual - rate)).toBeLessThan(0.03);
}

describe("seed integrity", () => {
  it("keeps legacy buyer and material names out of all dataset strings", () => {
    expect(JSON.stringify(json).match(/Metal Parça|Civata|Çinko|Otomotiv yan sanayi/g)).toBeNull();
  });

  it("uses the demo buyer, calendar and catalog", () => {
    expect(today).toBe("2026-12-20");
    expect(data.currentCompanyId).toBe("c1");
    expect([...company.keys()].sort()).toEqual(["c1", "c2", "c3", "c4"]);
    expect(company.get("c1")).toEqual({
      id: "c1", name: "Nilüfer Tekstil A.Ş.", sector: "Tekstil",
      location: { city: "Bursa", lat: 40.1885, lon: 29.061 }, downtimeCostPerDayTry: 240000,
    });
    expect(["c2", "c3", "c4"].map(id => company.get(id)?.location.city))
      .toEqual(["Gebze", "Adapazarı", "Manisa"]);
    expect(companies.every(c => c.downtimeCostPerDayTry >= 150000 && c.downtimeCostPerDayTry <= 300000)).toBe(true);
    expect(suppliers).toHaveLength(18);
    expect(suppliers.filter(s => s.isSoleProprietorship)).toHaveLength(2);
    expect([...material.keys()].sort()).toEqual([
      "m-civata", "m-isil", "m-kaplama", "m-koli", "m-palet",
      "m-rulman", "m-somun", "m-strec", "m-tel", "m-yag",
    ]);
    expect(materials.filter(m => m.requiresApproval).map(m => m.id).sort())
      .toEqual(["m-civata", "m-isil", "m-kaplama", "m-somun"]);
    for (const m of materials) {
      const count = supplierMaterials.filter(s => s.materialId === m.id).length;
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(6);
    }
  });

  it("has unique identifiers and valid references across all collections", () => {
    const ids = [...companies, ...suppliers, ...materials, ...orders, ...disputes, ...availabilityRequests]
      .map(record => record.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(offers.size).toBe(supplierMaterials.length);
    expect(approval.size).toBe(approvals.length);
    expect(delivery.size).toBe(deliveries.length);
    expect([...delivery.keys()].sort()).toEqual([...order.keys()].sort());
    for (const item of supplierMaterials) {
      expect(material.has(item.materialId)).toBe(true);
      expect(supplier.get(item.supplierId)?.categories).toContain(material.get(item.materialId)?.category);
    }
    for (const row of [...orders, ...approvals, ...availabilityRequests]) {
      expect(company.has(row.companyId) && offers.has(pair(row))).toBe(true);
    }
    for (const o of orders) {
      expect(approval.has(`${o.companyId}/${pair(o)}`)).toBe(true);
      expect(o.qty).toBeGreaterThanOrEqual(offers.get(pair(o))!.minOrderQty);
      expect(o.unitPriceTry).toBeGreaterThan(0);
    }
    for (const d of disputes) {
      expect(order.get(d.orderId)?.supplierId).toBe(d.supplierId);
      expect(delivery.get(d.orderId)!.deliveryDate! <= d.createdAt && d.createdAt <= today).toBe(true);
    }
    for (const r of availabilityRequests) {
      expect(r.createdAt <= today).toBe(true);
      if (r.respondedAt) expect(r.createdAt <= r.respondedAt && r.respondedAt <= today).toBe(true);
    }
  });

  it("seeds a vehicle per offer and a usable receipt history on every existing buyer route", () => {
    for (const offer of supplierMaterials) {
      expect(offer.vehicleType).toBe(offer.materialId === "m-kaplama" ? "van"
        : offer.materialId === "m-palet" ? "semi" : "truck");
    }
    for (const id of new Set(orders.filter(row => row.companyId === "c1").map(row => row.supplierId))) {
      const rows = completed(id, "c1");
      expect(rows.length, id).toBeGreaterThanOrEqual(3);
      expect(rows.every(row => !!delivery.get(row.id)?.dispatchDate), id).toBe(true);
    }
  });

  it("covers both Mondays exactly once per offered pair", () => {
    expect(capacity).toHaveLength(offers.size * 2);
    for (const key of offers.keys()) {
      const weeks = capacity.filter(c => pair(c) === key).map(c => c.weekStart);
      expect(weeks.sort()).toEqual(["2026-12-21", "2026-12-28"]);
    }
    for (const entry of capacity) {
      expect(entry.updatedAt <= today && entry.availableQty >= 0).toBe(true);
      expect(mondayOf(entry.weekStart)).toBe(entry.weekStart);
    }
  });

  it("covers a year with working-day promises, plausible transit and no future events", () => {
    expect(orders.map(o => o.orderDate).sort()[0]).toBe("2025-12-22");
    for (const o of orders) {
      const d = delivery.get(o.id)!;
      const days = transit(supplier.get(o.supplierId)!.location, company.get(o.companyId)!.location);
      expect(o.orderDate <= today).toBe(true);
      expect(o.promisedDispatchDate).toBe(addWorkingDays(o.orderDate, offers.get(pair(o))!.statedPrepDays));
      expect(o.promisedDeliveryDate).toBe(addDays(o.promisedDispatchDate, days));
      if (daysBetween(o.orderDate, today) > 14) expect(d.deliveryDate).toBeDefined();
      if (d.dispatchDate) {
        expect(o.orderDate <= d.dispatchDate && d.dispatchDate <= today).toBe(true);
        expect(daysBetween(o.promisedDispatchDate, d.dispatchDate)).toBeGreaterThanOrEqual(-1);
      }
      if (d.deliveryDate) {
        expect(d.deliveryDate <= today).toBe(true);
        expect([days, days + 1]).toContain(daysBetween(d.dispatchDate!, d.deliveryDate));
        expect(d.waybillQty! > 0 && d.invoicedQty! > 0 && d.acceptedQty! > 0).toBe(true);
        expect(d.rejectedQty! >= 0 && d.rejectedQty! <= d.acceptedQty!).toBe(true);
      } else {
        expect(d).toEqual(d.dispatchDate ? { orderId: o.id, dispatchDate: d.dispatchDate } : { orderId: o.id });
      }
    }
  });

  it("reorders each material within three weeks throughout the year", () => {
    for (const buyer of companies) {
      for (const item of materials) {
        const rows = orders.filter(o => o.companyId === buyer.id && o.materialId === item.id);
        const sources = new Set(rows.map(o => o.supplierId));
        if (buyer.id === "c1" && item.id === "m-koli") {
          expect(sources.size).toBe(4); // Three regular suppliers plus the trial lots.
        } else {
          expect(sources.size).toBeLessThanOrEqual(3);
        }
        const weeks = [...new Set(rows.map(o => mondayOf(o.orderDate)))].sort();
        expect(weeks.length).toBeGreaterThan(0);
        expect(daysBetween("2025-12-22", weeks[0])).toBeLessThan(21);
        expect(daysBetween(weeks.at(-1)!, today)).toBeLessThan(21);
        for (let i = 1; i < weeks.length; i++) {
          expect(daysBetween(weeks[i - 1], weeks[i])).toBeLessThanOrEqual(21);
        }
      }
    }
  });

  it("varies each offer's prices within a ±3% band", () => {
    for (const key of offers.keys()) {
      const prices = orders.filter(o => pair(o) === key).map(o => o.unitPriceTry);
      const low = Math.min(...prices);
      const high = Math.max(...prices);
      expect(high).toBeGreaterThan(low);
      expect(high / low).toBeLessThanOrEqual(1.03 / 0.97);
    }
  });

  it("includes recent receipts, in-transit shipments and at least three overdue c1 orders", () => {
    const recent = orders.filter(o => daysBetween(o.orderDate, today) <= 14);
    const open = recent.filter(o => !delivery.get(o.id)?.deliveryDate);
    expect(recent.length).toBeGreaterThan(open.length);
    expect(open.some(o => delivery.get(o.id)?.dispatchDate)).toBe(true);
    expect(open.some(o => !delivery.get(o.id)?.dispatchDate)).toBe(true);
    expect(open.filter(o => o.companyId === "c1" && o.promisedDeliveryDate < today
      && o.supplierId !== "s-marmara-koli").length).toBeGreaterThanOrEqual(3);
  });

  it("links the open objection to an actual late receipt and includes a rejected one", () => {
    const disputes = data.disputes.filter(d => order.get(d.orderId)?.companyId === "c1");
    expect(disputes).toHaveLength(2);
    const open = disputes.find(d => d.status === "open")!;
    expect(open.supplierId).toBe("s-gebze-oluklu");
    expect(lateDays(order.get(open.orderId)!)).toBeGreaterThan(0);
    expect(disputes.some(d => d.status === "rejected")).toBe(true);
  });
});

describe("demo account coverage", () => {
  it("gives each supplier a distinct profile, location and relevant line of business", () => {
    const profiles = suppliers.map(s => [s.employeeRange, s.foundedYear, s.companyType].join("/"));
    expect(new Set(profiles).size).toBe(suppliers.length);
    const locations = [...companies, ...suppliers].map(s => s.location.lat + "/" + s.location.lon);
    expect(new Set(locations).size).toBe(locations.length);
    for (const s of suppliers) {
      expect(s.employeeRange).toMatch(/^\d+-\d+$/);
      expect(s.foundedYear).toBeGreaterThanOrEqual(1975);
      expect(s.foundedYear).toBeLessThanOrEqual(2020);
      const listings = supplierMaterials.filter(item => item.supplierId === s.id);
      expect(listings.length, s.id).toBeGreaterThan(0);
      const processor = s.categories.some(c => c === "coating" || c === "heat-treatment");
      const maker = s.categories.includes("fasteners") || listings.some(item => item.materialId === "m-koli");
      expect(s.companyType, s.id).toBe(processor ? "subcontractor" : maker ? "manufacturer" : "distributor");
    }
  });

  it("shows network scores for the main packaging and dyeing alternatives", () => {
    const { items } = getSuppliers(demoBuyer);
    for (const id of ["s-inegol-ambalaj", "s-sakarya-karton", "s-izmit-yuzey", "s-erginova-yuzey"]) {
      const { networkScore } = items.find(item => item.id === id)!;
      expect(networkScore.distinctBuyers, id).toBeGreaterThanOrEqual(3);
      expect(networkScore.score, id).toEqual(expect.any(Number));
    }
  });

  it("gives every supplier login a complete profile and leaves İnegöl ready for the live request", () => {
    for (const { id } of accounts) {
      if (company.has(id)) continue;
      const { capabilities = [], certificates = [], portalStatus } = supplier.get(id)!;
      expect(portalStatus, id).toBe("joined");
      expect(capabilities.length, id).toBeGreaterThanOrEqual(2);
      expect(capabilities.length, id).toBeLessThanOrEqual(4);
      for (const key of capabilities) expect(capabilityLabels[key], key).toBeTruthy();
      expect(certificates.length, id).toBeGreaterThanOrEqual(1);
      expect(certificates.length, id).toBeLessThanOrEqual(3);
      if (!offers.has(id + "/m-koli")) {
        for (const certificate of certificates) expect(certificate.expiresOn).toMatch(/^202[78]-/);
      }
      const inbox = availabilityRequests.filter(r => r.supplierId === id);
      if (id === "s-inegol-ambalaj") {
        expect(inbox).toEqual([]);
        continue;
      }
      expect([1, 2], id).toContain(inbox.length);
      const answeredOnly = id === "s-sakarya-karton" || id === "s-marmara-koli";
      expect(inbox.filter(r => r.status === "pending"), id).toHaveLength(answeredOnly ? 0 : 1);
      for (const request of inbox) {
        expect(request.neededBy >= today).toBe(true);
        expect(!!request.respondedAt).toBe(request.status !== "pending");
        if (request.status === "confirmed") {
          expect(request.confirmedQty).toBeGreaterThan(0);
          expect(request.confirmedDispatchDate! >= today && request.confirmedDispatchDate! <= request.neededBy).toBe(true);
        }
      }
    }
  });

  it("matches the required capabilities of each listing and keeps certificates specific to boxes", () => {
    for (const item of supplierMaterials) {
      const spec = material.get(item.materialId)!;
      if (spec.id !== "m-koli") expect(spec.requiredCertificates).toBeUndefined();
      for (const key of spec.requiredCapabilities ?? []) {
        expect(supplier.get(item.supplierId)?.capabilities, pair(item)).toContain(key);
      }
    }
  });

  it("shows all ten materials and dates every stock level except the deadline-based box order", () => {
    const { rows } = getStock(demoBuyer);
    expect(rows).toHaveLength(10);
    for (const row of rows) {
      if (row.materialId === "m-koli") {
        expect(row.onHandQty).toBeNull();
        continue;
      }
      expect(row.updatedAt).toBe(today);
      expect(row.onHandQty).toBeGreaterThan(0);
      if (["m-kaplama", "m-somun"].includes(row.materialId)) expect(row.dailyUseQty).toBe(0);
      else expect(row.dailyUseQty).toBeGreaterThan(0);
    }
  });

  it("gives each buyer distinct ordered materials with one running out within two days", () => {
    for (const { id } of companies) {
      const rows = json.stock.filter(s => s.companyId === id);
      expect(rows, id).toHaveLength(id === data.currentCompanyId ? 9 : 3);
      expect(new Set(rows.map(s => s.materialId)).size).toBe(rows.length);
      expect(rows.filter(s => (stockCoverDays(s) ?? Infinity) <= 2), id).toHaveLength(1);
      for (const row of rows) {
        expect(orders.some(o => o.companyId === id && o.materialId === row.materialId)).toBe(true);
      }
    }
  });

  it("keeps every receipt in scores and adds only late or short industrial deliveries outside c1", () => {
    expect(disputes.every(d => d.status === "open" || d.status === "rejected")).toBe(true);
    const added = disputes.map(d => order.get(d.orderId)!).filter(o => o.companyId !== "c1");
    expect(added.length).toBeGreaterThanOrEqual(4);
    expect(added.length).toBeLessThanOrEqual(6);
    for (const o of added) {
      expect(supplier.get(o.supplierId)?.categories).not.toContain("packaging");
      expect(lateDays(o) > 0 || delivery.get(o.id)!.acceptedQty! < o.qty).toBe(true);
    }
  });
});

describe("2,000 boxes by December 23", () => {
  it.each([
    ["s-marmara-koli", "Bursa", 0, "supplier-declared"],
    ["s-inegol-ambalaj", "İnegöl", 3000, "supplier-confirmed"],
    ["s-gebze-oluklu", "Gebze", 4000, "supplier-declared"],
    ["s-sakarya-karton", "Adapazarı", 6000, "supplier-declared"],
    ["s-izmir-paket", "İzmir", 2500, "supplier-declared"],
    ["s-eskisehir-ambalaj", "Eskişehir", 1000, "supplier-declared"],
  ] as const)("sets the location and current box capacity of %s", (supplierId, city, availableQty, source) => {
    expect(supplier.get(supplierId)?.location.city).toBe(city);
    expect(capacity).toContainEqual({
      supplierId, materialId: "m-koli", weekStart: "2026-12-21", availableQty, source, updatedAt: today,
    });
  });

  it.each([
    ["s-marmara-koli", 40, 0.88, 16.90, 1, 3],
    ["s-inegol-ambalaj", 25, 0.95, 18.40, 1, 1],
    ["s-gebze-oluklu", 15, 0.65, 15.60, 2, 5],
  ] as const)("preserves c1's price, approval and reliability for %s",
    (id, count, rate, price, minLate, maxLate) => {
      const rows = completed(id, "c1");
      expect(rows).toHaveLength(count);
      expect(rows.every(o => o.materialId === "m-koli")).toBe(true);
      expect(approval.get(`c1/${id}/m-koli`)).toBe("approved");
      expectOnTime(rows, rate);
      const delays = rows.map(lateDays).filter(days => days > 0);
      expect(delays.every(days => days >= minLate && days <= maxLate)).toBe(true);
      expect(rows.every(o => Math.abs(o.unitPriceTry / price - 1) <= 0.03)).toBe(true);
    });

  it("leaves the main order undispatched with capacity returning the following week", () => {
    const main = orders.filter(o => o.companyId === "c1" && o.supplierId === "s-marmara-koli");
    expect(main).toHaveLength(41);
    const hero = main.find(o => o.orderDate === "2026-12-15")!;
    expect(hero).toMatchObject({
      materialId: "m-koli", qty: 2000, promisedDispatchDate: "2026-12-21", promisedDeliveryDate: "2026-12-22",
    });
    expect(delivery.get(hero.id)).toEqual({ orderId: hero.id });
    expect(capacity).toContainEqual({
      supplierId: "s-marmara-koli", materialId: "m-koli", weekStart: "2026-12-28",
      availableQty: 5000, source: "supplier-declared", updatedAt: today,
    });
  });

  it("starts the buyer with just Marmara's decline and no pending requests", () => {
    const availabilityRequests = data.availabilityRequests.filter(r => r.companyId === "c1");
    expect(availabilityRequests).toHaveLength(1);
    expect(availabilityRequests).toContainEqual(expect.objectContaining({
      companyId: "c1", supplierId: "s-marmara-koli", materialId: "m-koli", qty: 2000,
      neededBy: "2026-12-23", status: "declined", respondedAt: today,
    }));
  });

  it("exposes three distinct buyers for Sakarya, one for İzmir and three c1 trials for Eskişehir", () => {
    const sakarya = completed("s-sakarya-karton");
    expect(new Set(sakarya.map(o => o.companyId))).toEqual(new Set(["c2", "c3", "c4"]));
    for (const id of ["c2", "c3", "c4"]) {
      expect(sakarya.filter(o => o.companyId === id).length).toBeGreaterThanOrEqual(8);
    }
    expectOnTime(sakarya, 0.92);
    expect(new Set(completed("s-izmir-paket").map(o => o.companyId))).toEqual(new Set(["c4"]));
    expect(orders.some(o => o.companyId === "c1"
      && ["s-sakarya-karton", "s-izmir-paket"].includes(o.supplierId))).toBe(false);
    expect(completed("s-eskisehir-ambalaj", "c1")).toHaveLength(3);
  });
});

describe("fabric dyeing approval", () => {
  it("has an approved primary and backup, a c4-only dyehouse and another network option", () => {
    const coating = orders.filter(o => o.materialId === "m-kaplama");
    const own = coating.filter(o => o.companyId === "c1");
    expect(new Set(own.map(o => o.supplierId))).toEqual(new Set(["s-bursa-kaplama", "s-izmit-yuzey"]));
    const primary = completed("s-bursa-kaplama", "c1");
    const backup = completed("s-izmit-yuzey", "c1");
    expect(primary.length).toBeGreaterThan(backup.length);
    expect(backup.length).toBeGreaterThan(0);
    expect(approval.get("c1/s-bursa-kaplama/m-kaplama")).toBe("approved");
    expect(approval.get("c1/s-izmit-yuzey/m-kaplama")).toBe("approved");
    expect(approval.get("c1/s-manisa-galvaniz/m-kaplama")).toBe("not-approved");
    const manisa = coating.filter(o => o.supplierId === "s-manisa-galvaniz");
    expect(new Set(manisa.map(o => o.companyId))).toEqual(new Set(["c4"]));
    expect(completed("s-manisa-galvaniz", "c4").length).toBeGreaterThan(0);
    expect(coating.some(o => !["s-bursa-kaplama", "s-izmit-yuzey", "s-manisa-galvaniz"].includes(o.supplierId)
      && delivery.get(o.id)?.deliveryDate)).toBe(true);
  });
});
