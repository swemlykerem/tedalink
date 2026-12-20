import { mkdirSync, writeFileSync } from "node:fs";
import { defaultVehicle, quoteFreight, roadTransitDays } from "../src/domain/freight";
import { roadKm } from "../src/domain/geo";
import { addDays, addWorkingDays, daysBetween } from "../src/domain/dates";
import { platformVerifier, type FactoryLocation } from "../src/domain/trust";
import type {
  AvailabilityRequest, Company, Dataset, Delivery, Dispute, IsoDate, Location, Material, PurchaseOrder,
  StockLevel, Supplier, SupplierMaterial,
} from "../src/domain/types";

const today = "2026-12-20";
const start = "2025-12-22";

// Mulberry32. Keep all random choices on the same reproducible stream.
let seed = 20261220;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function integer(min: number, max: number) {
  return min + Math.floor(random() * (max - min + 1));
}

function shuffled<T>(values: T[]) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = integer(0, i);
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

function city(city: string, lat: number, lon: number): Location {
  return { city, lat, lon };
}

const bursa = city("Bursa", 40.1885, 29.0610);
const gebze = city("Gebze", 40.8027, 29.4307);
const adapazari = city("Adapazarı", 40.7569, 30.3781);
const manisa = city("Manisa", 38.6191, 27.4289);
const companies: Company[] = [
  { id: "c1", name: "Nilüfer Tekstil A.Ş.", sector: "Tekstil", location: bursa, downtimeCostPerDayTry: 240000 },
  { id: "c2", name: "Dişliyaka Konfeksiyon A.Ş.", sector: "Hazır giyim", location: gebze, downtimeCostPerDayTry: 285000 },
  { id: "c3", name: "Yaykıran Örme A.Ş.", sector: "Tekstil", location: adapazari, downtimeCostPerDayTry: 195000 },
  { id: "c4", name: "Spilova Denim A.Ş.", sector: "Hazır giyim", location: manisa, downtimeCostPerDayTry: 165000 },
];

function material(
  id: string, name: string, category: Material["category"], unit: Material["unit"],
  unitWeightKg: number, unitVolumeDm3: number, requiresApproval = false,
  requiredCertificates?: Material["requiredCertificates"],
  requiredCapabilities?: Material["requiredCapabilities"],
): Material {
  return { id, name, category, unit, unitWeightKg, unitVolumeDm3, requiresApproval,
    ...(requiredCertificates ? { requiredCertificates } : {}),
    ...(requiredCapabilities ? { requiredCapabilities } : {}) };
}

const materials = [
  material("m-koli", "Oluklu koli 40x30x30 (5 kat)", "packaging", "koli", 0.45, 2.4,
    false, ["ISO 9001"], ["oluklu-kesim", "baski"]),
  material("m-strec", "Streç film 50 cm", "packaging", "rulo", 2.5, 6),
  material("m-palet", "Ahşap palet 80x120", "packaging", "palet", 20, 150),
  material("m-civata", "Metal düğme 17 mm", "fasteners", "adet", 0.015, 0.002,
    true, undefined, ["soguk-dovme", "dis-haddeleme"]),
  material("m-somun", "Fermuar 18 cm", "fasteners", "adet", 0.005, 0.0008,
    true, undefined, ["kilavuz-cekme"]),
  material("m-yag", "Yumuşatıcı (silikon bazlı)", "consumables", "lt", 1, 1),
  material("m-tel", "Dikiş ipliği (polyester)", "consumables", "kg", 1, 0.15),
  material("m-rulman", "Rulman 6205-2RS", "spare-parts", "adet", 0.13, 0.05),
  material("m-kaplama", "Kumaş boyama (fason)", "coating", "kg", 1, 0.2, true, undefined, ["cinko-nikel"]),
  material("m-isil", "Denim yıkama (fason)", "heat-treatment", "kg", 1, 0.2, true, undefined, ["islah"]),
];

type Profile = [onTime: number, minLate: number, maxLate: number, mismatchRate: number, rejectRate: number];
type Offer = [materialId: string, prepDays: number, lot: number, price: number, firstWeek: number, secondWeek: number];
interface Vendor extends Required<Pick<Supplier,
  "id" | "name" | "location" | "employeeRange" | "foundedYear" | "companyType" | "zone" | "capabilities" | "certificates"
>> {
  groupId?: string;
  profile: Profile;
  offers: Offer[];
  sole?: boolean;
}

// The two Bursa workshops are on the buyer's estate. Both routes must round
// to local freight (under 0.5 km) to avoid an extra consolidation day.
const vendors: Vendor[] = [
  {
    id: "s-marmara-koli", name: "Marmara Koli", location: city("Bursa", 40.1904, 29.0582),
    employeeRange: "100-249", foundedYear: 1989, companyType: "manufacturer",
    zone: "Nilüfer Sanayi Bölgesi", groupId: "marmara-ambalaj",
    capabilities: ["oluklu-kesim", "baski"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2027-05-28", source: "verified" },
      { kind: "FSC", expiresOn: "2028-04-19", source: "verified" },
    ],
    profile: [0.88, 1, 3, 0.05, 0.012], offers: [["m-koli", 4, 500, 16.90, 0, 5000]],
  },
  {
    id: "s-inegol-ambalaj", name: "İnegöl Ambalaj", location: city("İnegöl", 40.0806, 29.5097),
    employeeRange: "50-99", foundedYear: 1998, companyType: "manufacturer",
    zone: "İnegöl OSB",
    capabilities: ["oluklu-kesim", "baski"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2028-02-17", source: "verified" },
      { kind: "FSC", expiresOn: "2027-09-08", source: "verified" },
      { kind: "ISO 14001", expiresOn: "2028-11-26", source: "declared" },
    ],
    profile: [0.95, 1, 1, 0.03, 0.004], offers: [["m-koli", 1, 500, 18.40, 3000, 4500]],
  },
  {
    id: "s-gebze-oluklu", name: "Gebze Oluklu", location: city("Gebze", 40.8155, 29.3892),
    employeeRange: "50-99", foundedYear: 1982, companyType: "manufacturer",
    zone: "Gebze OSB", groupId: "marmara-ambalaj",
    capabilities: ["oluklu-kesim", "baski"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2027-08-23", source: "declared" },
      { kind: "FSC", expiresOn: "2027-04-14", source: "verified" },
    ],
    profile: [0.65, 2, 5, 0.14, 0.025], offers: [["m-koli", 2, 500, 15.60, 4000, 5500]],
  },
  {
    id: "s-sakarya-karton", name: "Sakarya Karton", location: city("Adapazarı", 40.7337, 30.4),
    employeeRange: "20-49", foundedYear: 2004, companyType: "manufacturer",
    zone: "Sakarya 1. OSB",
    capabilities: ["oluklu-kesim", "baski"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2026-12-31", source: "verified" },
      { kind: "FSC", expiresOn: "2028-06-07", source: "verified" },
    ],
    profile: [0.92, 1, 2, 0.04, 0.008], offers: [["m-koli", 1, 500, 17.50, 6000, 7000]],
  },
  {
    id: "s-izmir-paket", name: "İzmir Paket", location: city("İzmir", 38.4237, 27.1428),
    employeeRange: "100-249", foundedYear: 1993, companyType: "manufacturer",
    zone: "İzmir Atatürk OSB",
    capabilities: ["oluklu-kesim", "baski"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2028-07-13", source: "verified" },
      { kind: "FSC", expiresOn: "2027-11-04", source: "verified" },
    ],
    profile: [0.84, 1, 4, 0.07, 0.018], offers: [["m-koli", 2, 500, 16.20, 2500, 3500]],
  },
  {
    id: "s-eskisehir-ambalaj", name: "Eskişehir Ambalaj", location: city("Eskişehir", 39.7767, 30.5206),
    employeeRange: "10-19", foundedYear: 2016, companyType: "manufacturer",
    zone: "Eskişehir OSB",
    capabilities: ["oluklu-kesim", "baski"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2026-11-30", source: "verified" },
      { kind: "FSC", expiresOn: "2027-10-04", source: "verified" },
    ],
    profile: [0.80, 1, 3, 0.06, 0.01], offers: [["m-koli", 2, 500, 17.10, 1000, 2000]],
  },
  {
    id: "s-bursa-kaplama", name: "Bursa Boyahane", location: city("Bursa", 40.1861, 29.0634),
    employeeRange: "20-49", foundedYear: 1996, companyType: "subcontractor",
    zone: "Nilüfer Sanayi Bölgesi",
    capabilities: ["cinko-nikel", "pasivasyon", "kalinlik-olcumu"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2028-03-14", source: "verified" },
      { kind: "GOTS", expiresOn: "2027-09-30", source: "declared" },
      { kind: "ISO 14001", expiresOn: "2027-01-31", source: "verified" },
    ],
    profile: [0.90, 1, 4, 0.04, 0.015], offers: [["m-kaplama", 3, 100, 38, 1500, 1800]],
  },
  {
    id: "s-izmit-yuzey", name: "İzmit Boya Terbiye", location: city("İzmit", 40.7654, 29.9408),
    employeeRange: "50-99", foundedYear: 1987, companyType: "subcontractor",
    zone: "Alikahya OSB",
    capabilities: ["cinko-nikel", "tuz-puskurtme", "pasivasyon"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2027-11-16", source: "verified" },
      { kind: "GOTS", expiresOn: "2028-05-05", source: "verified" },
      { kind: "ISO 14001", expiresOn: "2028-05-22", source: "verified" },
    ],
    profile: [0.94, 1, 2, 0.03, 0.009], offers: [["m-kaplama", 2, 100, 41, 1200, 1600]],
  },
  {
    id: "s-manisa-galvaniz", name: "Manisa Boyahane", location: city("Manisa", 38.648, 27.3772),
    employeeRange: "20-49", foundedYear: 2008, companyType: "subcontractor",
    zone: "Manisa OSB",
    capabilities: ["cinko-nikel", "kalinlik-olcumu"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2027-06-08", source: "declared" },
      { kind: "GOTS", expiresOn: "2027-08-30", source: "verified" },
      { kind: "ISO 14001", expiresOn: "2027-12-18", source: "verified" },
    ],
    profile: [0.85, 2, 4, 0.08, 0.022], offers: [["m-kaplama", 3, 100, 36, 2200, 2400]],
  },
  {
    id: "s-erginova-yuzey", name: "Erginova Terbiye", location: city("Bilecik", 40.1451, 29.9799),
    employeeRange: "100-249", foundedYear: 2001, companyType: "subcontractor",
    zone: "Bilecik 1. OSB",
    capabilities: ["cinko-nikel", "pasivasyon", "tuz-puskurtme"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2028-01-26", source: "verified" },
      { kind: "GOTS", expiresOn: "2027-07-12", source: "verified" },
      { kind: "ISO 14001", expiresOn: "2028-08-15", source: "declared" },
    ],
    profile: [0.91, 1, 2, 0.04, 0.012], offers: [["m-kaplama", 2, 100, 39, 1400, 2000]],
  },
  {
    id: "s-yivkent", name: "Yivkent Aksesuar", location: city("Çorlu", 41.1592, 27.8000),
    employeeRange: "100-249", foundedYear: 1980, companyType: "manufacturer",
    zone: "Çorlu 1. OSB",
    capabilities: ["soguk-dovme", "dis-haddeleme", "kilavuz-cekme"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2027-05-17", source: "verified" },
      { kind: "GOTS", expiresOn: "2028-02-09", source: "declared" },
    ],
    profile: [0.81, 2, 5, 0.1, 0.018],
    offers: [["m-civata", 3, 5000, 1.85, 80000, 90000], ["m-somun", 2, 5000, 0.72, 90000, 100000]],
  },
  {
    id: "s-sikiyiv", name: "Sıkıyiv Düğme", location: city("Konya", 37.8746, 32.4932),
    employeeRange: "250-499", foundedYear: 1976, companyType: "manufacturer",
    zone: "Konya OSB",
    capabilities: ["soguk-dovme", "dis-haddeleme", "kilavuz-cekme", "sertlik-olcumu"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2028-09-20", source: "verified" },
      { kind: "GOTS", expiresOn: "2027-10-03", source: "verified" },
    ],
    profile: [0.93, 1, 3, 0.03, 0.007],
    offers: [["m-civata", 2, 5000, 2.05, 60000, 65000], ["m-somun", 2, 5000, 0.81, 65000, 70000]],
  },
  {
    id: "s-kivrilim", name: "Kıvrılım Tekstil Malzemeleri", location: city("Düzce", 40.8438, 31.1565),
    employeeRange: "10-19", foundedYear: 2011, companyType: "distributor",
    zone: "Düzce 1. OSB",
    capabilities: ["kesme-sivisi", "kaynak-teli", "strec-film", "ahsap-palet"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2027-04-25", source: "declared" },
    ],
    profile: [0.83, 1, 4, 0.09, 0.014],
    offers: [["m-yag", 2, 50, 124, 800, 900], ["m-tel", 2, 60, 92, 1500, 1800],
      ["m-strec", 1, 10, 232, 250, 300], ["m-palet", 3, 10, 305, 240, 300]],
  },
  {
    id: "s-demiryel", name: "Demiryel Endüstriyel Tedarik", location: city("İstanbul", 41.0082, 28.9784),
    employeeRange: "50-99", foundedYear: 1991, companyType: "distributor",
    zone: "İstanbul Tuzla OSB",
    capabilities: ["kesme-sivisi", "kaynak-teli", "strec-film", "ahsap-palet"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2028-07-06", source: "verified" },
      { kind: "ISO 14001", expiresOn: "2027-08-14", source: "declared" },
    ],
    profile: [0.96, 1, 2, 0.02, 0.006],
    offers: [["m-yag", 1, 50, 132, 950, 1100], ["m-tel", 2, 60, 98, 1200, 1500],
      ["m-strec", 2, 10, 227, 200, 350], ["m-palet", 2, 10, 318, 250, 280]],
  },
  {
    id: "s-doneriz", name: "Döneriz Rulman", location: city("Ankara", 39.9334, 32.8597), sole: true,
    employeeRange: "1-9", foundedYear: 2007, companyType: "distributor",
    zone: "Ankara Sanayi Odası 1. OSB",
    capabilities: ["bilyali-rulman", "rulman-secimi"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2027-03-19", source: "declared" },
    ],
    profile: [0.87, 1, 4, 0.06, 0.01], offers: [["m-rulman", 2, 10, 115, 320, 400]],
  },
  {
    id: "s-yatakova", name: "Yatakova Makine", location: city("Gebze", 40.785, 29.4835), sole: true,
    employeeRange: "1-9", foundedYear: 2018, companyType: "distributor",
    zone: "Gebze OSB",
    capabilities: ["bilyali-rulman", "rulman-montaji", "rulman-secimi"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2028-06-30", source: "verified" },
    ],
    profile: [0.92, 1, 2, 0.05, 0.008], offers: [["m-rulman", 1, 10, 121, 200, 260]],
  },
  {
    id: "s-tavyaka", name: "Tavyaka Yıkama", location: city("Balıkesir", 39.6484, 27.8826),
    employeeRange: "50-99", foundedYear: 1985, companyType: "subcontractor",
    zone: "Balıkesir OSB",
    capabilities: ["islah", "menevisleme", "sertlik-olcumu"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2028-04-11", source: "verified" },
      { kind: "GOTS", expiresOn: "2027-08-02", source: "declared" },
      { kind: "ISO 14001", expiresOn: "2028-09-20", source: "verified" },
    ],
    profile: [0.89, 1, 3, 0.04, 0.012], offers: [["m-isil", 4, 100, 28, 2100, 2500]],
  },
  {
    id: "s-korvadi", name: "Korvadi Yıkama", location: city("Adapazarı", 40.7014, 30.4257),
    employeeRange: "20-49", foundedYear: 2013, companyType: "subcontractor",
    zone: "Sakarya 1. OSB",
    capabilities: ["islah", "gerilim-giderme", "sertlik-olcumu"],
    certificates: [
      { kind: "ISO 9001", expiresOn: "2027-12-05", source: "declared" },
      { kind: "GOTS", expiresOn: "2027-02-08", source: "verified" },
      { kind: "ISO 14001", expiresOn: "2028-10-16", source: "verified" },
    ],
    profile: [0.78, 2, 5, 0.11, 0.025], offers: [["m-isil", 3, 100, 25, 2400, 2600]],
  },
];

// Every demo supplier has a portal login. Keep the existing public demo identities stable.
const accounts = [
  { id: "c1", email: "alici@nilufer.example" },
  { id: "c2", email: "alici@disliyaka.example" },
  { id: "c3", email: "alici@yaykiran.example" },
  { id: "c4", email: "alici@spilova.example" },
  ...vendors.map(({ id }) => ({ id, email: `${id.split("-")[1]}@tedarikci.example` })),
];

// Stable by vendor position, independent of the order and delivery random stream.
const contacts = [
  "Duru Akpınarlı", "İpek Çınarlı", "Kuzey Ardıçlı", "Berrin Maviova", "Cem Işıktepe", "Nil Yazgülü",
  "Ege Tunçdal", "Buse Sazaklı", "Baran Akgölge", "Ece Dökümen", "Deniz Uralca", "Aylin Gürçelik",
  "Özge Erikdal", "Efe Kırlangıçlı", "Seda Yayçın", "Umut Karasöğüt", "Ekin Baharova", "Onur Özdemirli",
];
const trades: Record<string, [string, string, string]> = {
  "m-koli": ["Tekstil, gıda ve e-ticaret", "koli", "Giyim ürünlerinin sevkiyatı için baskılı ve baskısız oluklu koli üretiyoruz."],
  "m-kaplama": ["Hazır giyim ve ev tekstili", "kg", "Hazır giyim ve ev tekstili için pamuklu kumaşlara reaktif boyama yapıyoruz."],
  "m-isil": ["Denim ve hazır giyim", "kg", "Kot ceket ve pantolonlara taş yıkama uyguluyoruz."],
  "m-civata": ["Hazır giyim ve denim", "adet", "Kot ceket ve pantolonlar için metal düğme ve fermuar üretiyoruz."],
  "m-yag": ["Tekstil ve ambalaj", "lt yumuşatıcı", "Tekstil fabrikalarına yumuşatıcı, dikiş ipliği, streç film ve palet sağlıyoruz."],
  "m-rulman": ["Tekstil makineleri ve bakım", "rulman", "Dokuma ve örme makineleri için rulman seçimi ve tedarikinde bakım ekiplerine destek veriyoruz."],
};

function factory(vendor: Vendor, index: number): FactoryLocation {
  const [materialId, , , , , weekly] = vendor.offers[0];
  const [sectors, unit, about] = trades[materialId];
  return { ...vendor.location, trustProfile: {
    sectors, about, contactName: contacts[index], contactRole: index % 2 ? "Kalite müdürü" : "Kalite sorumlusu",
    capacity: `Haftada ${(weekly * 3).toLocaleString("tr-TR")} ${unit}`,
    openToVisits: vendor.companyType !== "distributor" && index % 3 !== 2,
  } };
}

function documents(vendor: Vendor, index: number): Vendor["certificates"] {
  return vendor.certificates.map((certificate, position) => {
    const [code, issuer] = (index + position) % 2
      ? ["AB", "Anadolu Belgelendirme"] : ["MS", "Marmara Sertifikasyon"];
    const validFrom = String(Number(certificate.expiresOn.slice(0, 4)) - 3) + certificate.expiresOn.slice(4);
    const number = `${code}-${certificate.kind.replace(" ", "")}-${validFrom.slice(0, 4)}-${31000 + index * 10 + position}`;
    return {
      ...certificate, id: `${vendor.id}-${position}`, issuer, validFrom, number,
      ...(certificate.source === "verified" && { verifiedOn: addDays(validFrom, 7), verifiedBy: platformVerifier }),
    };
  });
}

const suppliers: Supplier[] = vendors.map((vendor, index) => ({
  id: vendor.id, name: vendor.name, location: factory(vendor, index),
  categories: [...new Set(vendor.offers.map(([key]) => materials.find(m => m.id === key)!.category))],
  capabilities: vendor.capabilities, certificates: documents(vendor, index),
  groupId: vendor.groupId, zone: vendor.zone,
  employeeRange: vendor.employeeRange, foundedYear: vendor.foundedYear, companyType: vendor.companyType,
  portalStatus: "joined", isSoleProprietorship: vendor.sole ?? false,
}));
const supplierMaterials: SupplierMaterial[] = [];
const capacity: Dataset["capacity"] = [];
for (const { id: supplierId, offers } of vendors) {
  for (const [materialId, statedPrepDays, minOrderQty, , first, second] of offers) {
    const vehicleType = defaultVehicle(materials.find(item => item.id === materialId)!);
    supplierMaterials.push({ supplierId, materialId, statedPrepDays, minOrderQty, vehicleType });
    for (const [index, availableQty] of [first, second].entries()) {
      capacity.push({
        supplierId, materialId, weekStart: index === 0 ? "2026-12-21" : "2026-12-28",
        availableQty, updatedAt: today,
        source: supplierId === "s-inegol-ambalaj" && index === 0 ? "supplier-confirmed" : "supplier-declared",
      });
    }
  }
}

const orders: PurchaseOrder[] = [];
const deliveries: Delivery[] = [];
const approvals: Dataset["approvals"] = [];

interface PlannedOrder {
  date: IsoDate;
  qty?: number;
  dispatchDelay?: number;
}

// Allocate a rounded late count per buyer and offer so small samples still reflect the profile.
function history(company: Company, supplierId: string, materialId: string, plan: PlannedOrder[]) {
  const companyId = company.id;
  const vendor = vendors.find(v => v.id === supplierId)!;
  const [, prep, lot, price] = vendor.offers.find(([key]) => key === materialId)!;
  const [onTime, minLate, maxLate, mismatchRate, rejectRate] = vendor.profile;
  const item = materials.find(row => row.id === materialId)!;
  const distance = roadKm(vendor.location, company.location);
  const transit = roadTransitDays(distance, "ftl");
  approvals.push({ companyId, supplierId, materialId, status: "approved" });

  const regular = plan.filter(p => p.dispatchDelay === undefined);
  const late = new Set(shuffled(regular).slice(0, Math.round(regular.length * (1 - onTime))));
  for (const entry of plan) {
    const orderDate = entry.date;
    const qty = entry.qty ?? lot * integer(3, 9);
    const promisedDispatchDate = addWorkingDays(orderDate, prep);
    const promisedDeliveryDate = addDays(promisedDispatchDate, transit);
    const drift = 0.025 * Math.sin(2 * Math.PI * daysBetween(start, orderDate) / 364);
    const unitPriceTry = Number((price * (1 + drift + (random() - 0.5) * 0.008)).toFixed(2));
    const id = `po-${orders.length + 1}`;
    orders.push({
      id, companyId, supplierId, materialId, qty, unitPriceTry,
      orderDate, promisedDispatchDate, promisedDeliveryDate,
    });

    const delivery: Delivery = { orderId: id };
    deliveries.push(delivery);
    const delay = entry.dispatchDelay ?? (late.has(entry) ? integer(minLate, maxLate) : 0);
    // Occasionally a day in transit offsets an early dispatch or contributes to a delay.
    const extraTransit = entry.dispatchDelay === undefined && random() < 0.12 ? 1 : 0;
    const early = delay === 0 && !extraTransit && random() < 0.08 ? 1 : 0;
    // On longer shared lanes the carrier collects a day ahead of the
    // direct-service cutoff to consolidate. A pickup already made early
    // counts towards that day. Rush jobs (one day prep or an explicit
    // dispatch exception) keep the direct service.
    const shared = prep >= 2 && distance >= 100 && entry.dispatchDelay === undefined &&
      quoteFreight({ from: vendor.location, to: company.location, material: item, qty }).mode === "ltl";
    const collection = shared && !early ? 1 : extraTransit;
    const dispatch = addDays(promisedDispatchDate, delay - collection - early);
    const receipt = addDays(dispatch, transit + collection);
    if (dispatch > today) continue;
    delivery.dispatchDate = dispatch;
    if (receipt > today) continue;
    delivery.deliveryDate = receipt;
    delivery.waybillQty = qty;
    delivery.invoicedQty = qty;
    delivery.acceptedQty = random() < mismatchRate ? qty - Math.max(1, Math.round(qty * 0.02)) : qty;
    delivery.rejectedQty = Math.floor(delivery.acceptedQty * rejectRate * random() * 2 + random());
  }
}

// The high-volume buyer places overlapping box orders, including three trial lots.
function recurringPlan(count: number, weekday: number, weeks = 50, firstWeek = 0): PlannedOrder[] {
  return Array.from({ length: count }, (_, i) => ({
    date: addDays(start, 7 * (firstWeek + Math.floor(i * weeks / count)) + weekday),
  }));
}

const [c1, c2, c3, c4] = companies;
history(c1, "s-marmara-koli", "m-koli", [
  ...recurringPlan(40, 0), { date: "2026-12-15", qty: 2000, dispatchDelay: 0 },
]);
history(c1, "s-inegol-ambalaj", "m-koli", recurringPlan(25, 1, 52));
history(c1, "s-gebze-oluklu", "m-koli", recurringPlan(15, 2, 52));
history(c1, "s-eskisehir-ambalaj", "m-koli", recurringPlan(3, 3));
for (const buyer of [c2, c3, c4]) {
  // Alternate two suppliers every other week through the end of the year.
  history(buyer, "s-sakarya-karton", "m-koli", recurringPlan(13, integer(0, 4), 52));
  const other = buyer === c4 ? "s-izmir-paket" : buyer === c3 ? "s-gebze-oluklu" : "s-marmara-koli";
  history(buyer, other, "m-koli", recurringPlan(13, integer(0, 4), 52, 2));
}

// Reserve final-week slots for two overdue dispatches and one overdue shipment in transit.
const overdue: Record<string, PlannedOrder> = {
  "m-civata": { date: "2026-12-14", dispatchDelay: 4 },
  "m-yag": { date: "2026-12-15", dispatchDelay: 4 },
  "m-kaplama": { date: "2026-12-15", dispatchDelay: 2 },
};
const coaters: Record<string, string[]> = {
  c1: ["s-bursa-kaplama", "s-izmit-yuzey"],
  c2: ["s-erginova-yuzey", "s-izmit-yuzey"],
  c3: ["s-erginova-yuzey", "s-bursa-kaplama"],
  c4: ["s-manisa-galvaniz", "s-erginova-yuzey"],
};
for (const buyer of companies) {
  for (const { id } of materials) {
    if (id === "m-koli") continue;
    const [main, backup] = id === "m-kaplama"
      ? coaters[buyer.id]
      : supplierMaterials.filter(s => s.materialId === id).map(s => s.supplierId);
    const primary: PlannedOrder[] = [];
    const secondary: PlannedOrder[] = [];
    const last = buyer === c1 ? overdue[id] : undefined;
    for (let week = integer(0, 1); week < (last ? 51 : 52); week += integer(1, 3)) {
      const plan = random() < 0.7 ? primary : secondary;
      plan.push({ date: addDays(start, week * 7 + integer(0, 4)) });
    }
    if (last) primary.push(last);
    history(buyer, main, id, primary);
    history(buyer, backup, id, secondary);
  }
}
// Append secondary sourcing after the regular orders to keep their IDs, prices
// and delivery history stable on the seeded random stream.
history(c2, "s-inegol-ambalaj", "m-koli", recurringPlan(10, 3, 48, 1));
history(c3, "s-inegol-ambalaj", "m-koli", recurringPlan(6, 1, 39, 8));
history(c3, "s-izmit-yuzey", "m-kaplama", recurringPlan(9, 2, 44, 4));
approvals.push(
  { companyId: "c1", supplierId: "s-manisa-galvaniz", materialId: "m-kaplama", status: "not-approved" },
  { companyId: "c1", supplierId: "s-erginova-yuzey", materialId: "m-kaplama", status: "pending" },
);

const byOrder = new Map(deliveries.map(d => [d.orderId, d]));
orders.sort((a, b) => a.orderDate < b.orderDate ? -1 : a.orderDate > b.orderDate ? 1 : 0);
const lateOrder = orders.findLast(o => o.supplierId === "s-gebze-oluklu" && o.companyId === "c1"
  && (byOrder.get(o.id)?.deliveryDate ?? "") > o.promisedDeliveryDate)!;
const shortOrder = orders.find(o => o.companyId === "c1" && (byOrder.get(o.id)?.acceptedQty ?? o.qty) < o.qty)!;

function dispute(id: string, orderId: string, status: "open" | "rejected", text: string): Dispute {
  const { supplierId } = orders.find(o => o.id === orderId)!;
  const createdAt = byOrder.get(orderId)!.deliveryDate!;
  return { id, supplierId, orderId, text, status, createdAt };
}

function pending(
  id: string, buyer: Company, supplierId: string, materialId: string, qty: number, neededBy: IsoDate,
): AvailabilityRequest {
  return { id, companyId: buyer.id, supplierId, materialId, qty, neededBy, status: "pending", createdAt: today };
}

// Rows follow the database's material ID order. The box order uses its requested
// deadline. Zippers and dyed fabrics are issued in batches, with no fixed daily draw.
const stock: (StockLevel & { companyId: string })[] = [
  { companyId: c1.id, materialId: "m-civata", onHandQty: 750, dailyUseQty: 500, updatedAt: today },
  { companyId: c1.id, materialId: "m-isil", onHandQty: 460, dailyUseQty: 42, updatedAt: today },
  { companyId: c1.id, materialId: "m-kaplama", onHandQty: 325, dailyUseQty: 0, updatedAt: today },
  { companyId: c1.id, materialId: "m-palet", onHandQty: 38, dailyUseQty: 5, updatedAt: today },
  { companyId: c1.id, materialId: "m-rulman", onHandQty: 67, dailyUseQty: 4, updatedAt: today },
  { companyId: c1.id, materialId: "m-somun", onHandQty: 8250, dailyUseQty: 0, updatedAt: today },
  { companyId: c1.id, materialId: "m-strec", onHandQty: 24, dailyUseQty: 3, updatedAt: today },
  { companyId: c1.id, materialId: "m-tel", onHandQty: 285, dailyUseQty: 32, updatedAt: today },
  { companyId: c1.id, materialId: "m-yag", onHandQty: 150, dailyUseQty: 25, updatedAt: today },
  { companyId: c2.id, materialId: "m-palet", onHandQty: 8, dailyUseQty: 6, updatedAt: today },
  { companyId: c2.id, materialId: "m-rulman", onHandQty: 24, dailyUseQty: 3, updatedAt: today },
  { companyId: c2.id, materialId: "m-tel", onHandQty: 280, dailyUseQty: 40, updatedAt: today },
  { companyId: c3.id, materialId: "m-rulman", onHandQty: 36, dailyUseQty: 4, updatedAt: today },
  { companyId: c3.id, materialId: "m-strec", onHandQty: 28, dailyUseQty: 4, updatedAt: today },
  { companyId: c3.id, materialId: "m-tel", onHandQty: 45, dailyUseQty: 30, updatedAt: today },
  { companyId: c4.id, materialId: "m-palet", onHandQty: 32, dailyUseQty: 5, updatedAt: today },
  { companyId: c4.id, materialId: "m-rulman", onHandQty: 7, dailyUseQty: 4, updatedAt: today },
  { companyId: c4.id, materialId: "m-strec", onHandQty: 40, dailyUseQty: 5, updatedAt: today },
];

// Three shifts every day, including weekends.
const products = [
  { id: "p-ayak", companyId: c1.id, name: "Kot ceket", unit: "adet", createdAt: today },
  { id: "p-plaka", companyId: c1.id, name: "Kot pantolon", unit: "adet", createdAt: today },
];
const productMaterials = [
  { productId: "p-ayak", materialId: "m-civata", qtyPerUnit: 4 },
  { productId: "p-ayak", materialId: "m-strec", qtyPerUnit: 0.03 },
  { productId: "p-plaka", materialId: "m-civata", qtyPerUnit: 2 },
  { productId: "p-plaka", materialId: "m-yag", qtyPerUnit: 0.5 },
];
const productionPlan = products.flatMap(({ id, companyId }) =>
  Array.from({ length: 14 }, (_, day) => ({
    companyId, productId: id, date: addDays(today, day), qty: id === "p-ayak" ? 100 : 50,
  })));

// A small packaging sample travels independently of the production orders.
const sampleOrders: PurchaseOrder[] = [{
  id: "po-inegol-1", companyId: c1.id, supplierId: "s-inegol-ambalaj", materialId: "m-koli",
  qty: 20, unitPriceTry: 0, orderDate: "2026-12-19",
  promisedDispatchDate: "2026-12-22", promisedDeliveryDate: "2026-12-23",
}];

const orderStages: NonNullable<Dataset["orderStages"]> = [];
const steps = ["received", "production", "inspection", "packed", "dispatched"] as const;
const stagePlans: Record<string, { received: string; progress?: string[]; dispatch?: string; note?: string }> = {
  "po-238": { received: "09:00", progress: ["16 08:30"], note: "Son parti üretimde." },
  "po-41": { received: "10:20" },
  "po-288": { received: "08:45", progress: ["16 11:20", "19 14:10"], note: "Viskozite ölçümü sürüyor." },
  "po-361": { received: "10:15", progress: ["16 08:10", "18 15:30", "19 14:10"], dispatch: "07:40", note: "Plaka 16 ABC 123" },
  "po-441": { received: "09:40", progress: ["17 08:00", "19 14:30", "19 16:50"] },
  "po-921": { received: "11:20", progress: ["18 13:15"] },
  "po-1068": { received: "09:35", progress: ["17 09:40", "19 10:20"] },
  "po-259": { received: "09:00", progress: ["18 08:35", "19 12:00", "19 15:45"] },
  "po-416": { received: "11:00", progress: ["19 10:40"] },
  "po-531": { received: "08:30", progress: ["18 11:00", "19 09:45", "19 14:20"], dispatch: "08:10" },
  "po-1017": { received: "15:25" },
  "po-1047": { received: "09:25", progress: ["18 13:40", "19 10:10", "19 15:00"], dispatch: "07:50" },
  "po-inegol-1": { received: "14:10", note: "Numune ölçüleri alındı." },
};

for (const { id: orderId, orderDate } of [...orders, ...sampleOrders]) {
  const delivery = byOrder.get(orderId);
  if (delivery?.deliveryDate) continue;
  const { received, progress = [], dispatch = "08:00", note } = stagePlans[orderId] ?? { received: "09:00" };
  const times = [Date.parse(`${orderDate}T${received}:00+03:00`)];
  const dispatchDate = delivery?.dispatchDate;
  const pickup = dispatchDate === orderDate ? "18:00" : dispatch;
  const end = dispatchDate && Date.parse(`${dispatchDate}T${pickup}:00+03:00`);

  // Keep the planned milestones that still fit, then share the remaining time up to dispatch.
  for (const time of progress) {
    const at = Date.parse(`2026-12-${time.replace(" ", "T")}:00+03:00`);
    if (at <= times.at(-1)! || (end && at >= end)) break;
    times.push(at);
  }
  if (end) {
    const last = times.at(-1)!;
    const remaining = steps.length - times.length;
    for (let i = 1; i <= remaining; i++) {
      times.push(last + Math.round((end - last) * i / remaining));
    }
  }
  times.forEach((time, index) => orderStages.push({
    orderId, stage: steps[index], at: new Date(time).toISOString(),
    ...(index === times.length - 1 && note ? { note } : {}),
  }));
}

const dataset: Dataset = {
  today, currentCompanyId: c1.id, companies, suppliers, materials, supplierMaterials,
  stock, products, productMaterials, productionPlan, approvals, capacity, orders, deliveries,
  sampleOrders, orderStages,
  disputes: [
    {
      id: "d-1", supplierId: lateOrder.supplierId, orderId: lateOrder.id,
      text: "Teslimat zamanında yapıldı. Mal kabul tarihini kontrol eder misiniz?",
      status: "open", createdAt: today,
    },
    {
      id: "d-2", supplierId: shortOrder.supplierId, orderId: shortOrder.id,
      text: "Sevk miktarı doğru. Eksik görünen miktarın tekrar sayılmasını istiyoruz.",
      status: "rejected", createdAt: byOrder.get(shortOrder.id)!.deliveryDate!,
    },
    dispute("d-3", "po-1066", "rejected", "Boyanan kumaşları zamanında teslim ettik. Giriş kaydını kontrol eder misiniz?"),
    dispute("d-4", "po-498", "rejected", "Fermuarlar cuma günü depoya ulaştı. Teslim tutanağındaki tarihi esas alır mısınız?"),
    dispute("d-5", "po-1102", "rejected", "Denim yıkama sonrası tartımda palet darası iki kez düşülmüş olabilir."),
    dispute("d-6", "po-841", "open", "Son boyalı kumaş topu ayrı tartıldı. İkinci tartım fişini de kontrol eder misiniz?"),
    dispute("d-7", "po-710", "open", "Düğme sayısı irsaliyeyle uyuşmuyor. Son kutuyu tekrar sayar mısınız?"),
  ],
  availabilityRequests: [
    {
      id: "ar-1", companyId: "c1", supplierId: "s-marmara-koli", materialId: "m-koli",
      qty: 2000, neededBy: "2026-12-23", status: "declined", createdAt: "2026-12-19", respondedAt: today,
    },
    {
      id: "ar-3", companyId: c2.id, supplierId: "s-sakarya-karton", materialId: "m-koli",
      qty: 2500, neededBy: "2026-12-23", status: "confirmed", createdAt: "2026-12-17",
      respondedAt: "2026-12-18", confirmedQty: 2500, confirmedDispatchDate: "2026-12-22",
    },
    {
      id: "ar-4", companyId: c4.id, supplierId: "s-sakarya-karton", materialId: "m-koli",
      qty: 4000, neededBy: "2026-12-21", status: "declined", createdAt: "2026-12-18", respondedAt: "2026-12-19",
    },
    {
      id: "ar-5", companyId: c3.id, supplierId: "s-erginova-yuzey", materialId: "m-kaplama",
      qty: 600, neededBy: "2026-12-24", status: "confirmed", createdAt: "2026-12-18",
      respondedAt: "2026-12-19", confirmedQty: 600, confirmedDispatchDate: "2026-12-22",
    },
    {
      id: "ar-6", companyId: c2.id, supplierId: "s-yivkent", materialId: "m-civata",
      qty: 30000, neededBy: "2026-12-22", status: "declined", createdAt: "2026-12-18", respondedAt: "2026-12-19",
    },
    {
      id: "ar-7", companyId: c4.id, supplierId: "s-demiryel", materialId: "m-strec",
      qty: 80, neededBy: "2026-12-25", status: "confirmed", createdAt: "2026-12-19",
      respondedAt: today, confirmedQty: 80, confirmedDispatchDate: "2026-12-23",
    },
    {
      id: "ar-8", companyId: c3.id, supplierId: "s-tavyaka", materialId: "m-isil",
      qty: 900, neededBy: "2026-12-22", status: "declined", createdAt: "2026-12-19", respondedAt: today,
    },
    pending("ar-9", c3, "s-gebze-oluklu", "m-koli", 2000, "2026-12-24"),
    pending("ar-10", c4, "s-izmir-paket", "m-koli", 1500, "2026-12-23"),
    pending("ar-11", c2, "s-eskisehir-ambalaj", "m-koli", 1000, "2026-12-25"),
    pending("ar-12", c3, "s-bursa-kaplama", "m-kaplama", 500, "2026-12-25"),
    pending("ar-13", c2, "s-izmit-yuzey", "m-kaplama", 700, "2026-12-23"),
    pending("ar-14", c4, "s-manisa-galvaniz", "m-kaplama", 300, "2026-12-24"),
    pending("ar-15", c2, "s-erginova-yuzey", "m-kaplama", 400, "2026-12-24"),
    pending("ar-16", c3, "s-yivkent", "m-somun", 20000, "2026-12-23"),
    pending("ar-17", c3, "s-sikiyiv", "m-somun", 20000, "2026-12-23"),
    pending("ar-18", c2, "s-kivrilim", "m-palet", 80, "2026-12-23"),
    pending("ar-19", c2, "s-demiryel", "m-palet", 80, "2026-12-23"),
    pending("ar-20", c4, "s-doneriz", "m-rulman", 60, "2026-12-23"),
    pending("ar-21", c4, "s-yatakova", "m-rulman", 60, "2026-12-23"),
    pending("ar-22", c4, "s-tavyaka", "m-isil", 800, "2026-12-28"),
    pending("ar-23", c3, "s-korvadi", "m-isil", 900, "2026-12-25"),
  ],
};

mkdirSync("data", { recursive: true });
writeFileSync("data/dataset.json", JSON.stringify(dataset, null, 2) + "\n", "utf8");
const demoAccounts = { password: `DemoPortal-${today.slice(0, 4)}`, accounts };
writeFileSync("data/demo-accounts.json", JSON.stringify(demoAccounts, null, 2) + "\n", "utf8");
