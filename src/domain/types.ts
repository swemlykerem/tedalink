// The data contract every part of the app shares. Changing a type here is the lead's job
// (see AGENTS.md): lanes build against these shapes and must not edit this file.

/** Calendar date 'YYYY-MM-DD' (Europe/Istanbul), no time of day. */
export type IsoDate = string;

export type MaterialCategory =
  | "packaging"
  | "fasteners"
  | "consumables"
  | "spare-parts"
  | "coating"
  | "heat-treatment";

export interface Location {
  city: string;
  lat: number;
  lon: number;
}

/** A buyer company using the platform (one tenant). */
export interface Company {
  id: string;
  name: string;
  sector: string;
  location: Location;
  /** Cost of one day of line stoppage, TRY; the company sets it in Settings. */
  downtimeCostPerDayTry: number;
}

export interface Supplier {
  id: string;
  name: string;
  location: Location;
  categories: MaterialCategory[];
  capabilities?: string[];
  certificates?: SupplierCertificate[];
  groupId?: string;
  zone?: string;
  employeeRange?: string;
  foundedYear?: number;
  companyType?: "manufacturer" | "subcontractor" | "distributor";
  portalStatus?: "joined" | "invited" | "notInvited";
  /** A sole proprietorship's score is personal data under KVKK (Law 6698). */
  isSoleProprietorship: boolean;
}

export type CertificateKind = "ISO 9001" | "GOTS" | "ISO 14001" | "ISO 45001" | "FSC" | "TSE" | "CE" | "other";

export interface SupplierCertificate {
  kind: CertificateKind;
  id?: string;
  otherName?: string;
  number?: string;
  issuer?: string;
  validFrom?: IsoDate;
  documentUrl?: string;
  verifiedBy?: string;
  verifiedOn?: IsoDate;
  expiresOn: IsoDate;
  source: "verified" | "declared";
}

export type MaterialUnit = "adet" | "kg" | "koli" | "rulo" | "palet" | "lt";

export interface Material {
  id: string;
  /** Turkish display name, e.g. "Oluklu koli 40x30x30". */
  name: string;
  category: MaterialCategory;
  unit: MaterialUnit;
  unitWeightKg: number;
  /** Volume of one unit in cubic decimetres (litres), for volumetric weight. */
  unitVolumeDm3: number;
  /** A new supplier for this material or process needs customer approval. */
  requiresApproval: boolean;
  requiredCertificates?: CertificateKind[];
  requiredCapabilities?: string[];
}

export type StockSource = "plan" | "daily" | null;

export interface Product {
  id: string;
  companyId: string;
  name: string;
  unit: string;
  createdAt: IsoDate;
}

export interface ProductMaterial {
  productId: string;
  materialId: string;
  qtyPerUnit: number;
}

export interface ProductionEntry {
  companyId: string;
  productId: string;
  date: IsoDate;
  qty: number;
}

/** Current buyer stock. Zero daily use means the material is not used daily. */
export interface StockLevel {
  materialId: string;
  onHandQty: number;
  dailyUseQty: number;
  updatedAt: IsoDate;
}

export type VehicleType = "truck" | "semi" | "van";

/** Which supplier offers which material. */
export interface SupplierMaterial {
  vehicleType?: VehicleType;
  supplierId: string;
  materialId: string;
  /** Supplier's stated working days from order to dispatch. */
  statedPrepDays: number;
  minOrderQty: number;
}

export type ApprovalStatus = "approved" | "pending" | "not-approved";

/** One entry of a company's approved supplier list. Private to that company. */
export interface Approval {
  companyId: string;
  supplierId: string;
  materialId: string;
  status: ApprovalStatus;
}

export type CapacitySource = "supplier-confirmed" | "supplier-declared";

/** Quantity a supplier can dispatch for a material in one week. */
export interface CapacityEntry {
  supplierId: string;
  materialId: string;
  /** Monday of the week. */
  weekStart: IsoDate;
  availableQty: number;
  source: CapacitySource;
  updatedAt: IsoDate;
}

/** A purchase order. unitPriceTry is private to the ordering company and never leaves it. */
export interface PurchaseOrder {
  id: string;
  /** ERP order number, unique within the buyer company. */
  externalRef?: string;
  companyId: string;
  supplierId: string;
  materialId: string;
  qty: number;
  unitPriceTry: number;
  orderDate: IsoDate;
  promisedDispatchDate: IsoDate;
  promisedDeliveryDate: IsoDate;
}

/**
 * What happened to an order. A missing field has not happened yet.
 * dispatchDate comes from the e-waybill (e-İrsaliye); deliveryDate and the
 * quantities from goods receipt, the invoice and incoming inspection.
 */
export interface Delivery {
  orderId: string;
  dispatchDate?: IsoDate;
  deliveryDate?: IsoDate;
  waybillQty?: number;
  acceptedQty?: number;
  invoicedQty?: number;
  rejectedQty?: number;
}

export type DisputeStatus = "open" | "accepted" | "rejected";

/** A supplier's objection to a delivery record behind its score. */
export interface Dispute {
  id: string;
  supplierId: string;
  orderId: string;
  text: string;
  status: DisputeStatus;
  createdAt: IsoDate;
}

export type AvailabilityStatus = "pending" | "confirmed" | "declined";

/** A buyer asks a supplier: can you dispatch this quantity in time? */
export interface AvailabilityRequest {
  id: string;
  companyId: string;
  supplierId: string;
  materialId: string;
  qty: number;
  neededBy: IsoDate;
  status: AvailabilityStatus;
  createdAt: IsoDate;
  respondedAt?: IsoDate;
  confirmedQty?: number;
  confirmedDispatchDate?: IsoDate;
}

/** Everything the app holds. `today` is the fixed demo date the data is built around. */
export interface Dataset {
  today: IsoDate;
  /** The company the demo user works for. */
  currentCompanyId: string;
  companies: Company[];
  suppliers: Supplier[];
  materials: Material[];
  /** Current company only. Empty for suppliers. */
  stock: StockLevel[];
  products: Product[];
  productMaterials: ProductMaterial[];
  productionPlan: ProductionEntry[];
  supplierMaterials: SupplierMaterial[];
  approvals: Approval[];
  capacity: CapacityEntry[];
  orders: PurchaseOrder[];
  /** Sample lots are tracked separately from production and purchasing history. */
  sampleOrders?: PurchaseOrder[];
  orderStages?: {
    orderId: string;
    stage: "received" | "production" | "inspection" | "packed" | "dispatched" | "delivered";
    at: string;
    note?: string;
  }[];
  deliveries: Delivery[];
  disputes: Dispute[];
  availabilityRequests: AvailabilityRequest[];
}

// ---- Analytics results -------------------------------------------------------------

export type ScoreScope = "company" | "network";

export interface ScoreBreakdown {
  /** Share delivered on or before the promised delivery date, 0..1 (shrunk toward the prior). */
  onTimeRate: number;
  /** Mean of max(0, delivery − promised) in calendar days; early deliveries count as 0. */
  avgLateDays: number;
  /** Share of deliveries whose ordered, waybill, accepted and invoiced quantities all agree, 0..1 (shrunk). */
  quantityAccuracy: number;
  /** 1 − rejected / accepted quantity, 0..1 (shrunk). */
  qualityAcceptRate: number;
}

export interface SupplierScore {
  supplierId: string;
  scope: ScoreScope;
  /** 0..100, or null when it may not be shown. */
  score: number | null;
  breakdown: ScoreBreakdown | null;
  /** Completed deliveries used. */
  deliveries: number;
  distinctBuyers: number;
  confidence: "low" | "medium" | "high";
  /** Why score is null: network scores need deliveries from enough distinct buyers. */
  hiddenReason?: "too-few-buyers" | "no-deliveries";
}

export interface LeadTimeEstimate {
  /** When confirmed, prep includes time until this date plus historical overruns. */
  confirmedDispatchDate?: IsoDate;
  /** Working days from order to dispatch. */
  prepDaysP50: number;
  prepDaysP80: number;
  transitDays: number;
  /** Calendar days from order to delivery at the buyer. */
  totalDaysP50: number;
  totalDaysP80: number;
  /** Historical orders used. */
  samples: number;
  /** "stated": too little history, the supplier's stated prep days were used. */
  basis: "history" | "stated";
  /** Possible calendar-day durations from order to delivery. */
  totalDaysSamples: number[];
  /** Relative frequencies aligned with totalDaysSamples. */
  sampleWeights?: number[];
  /** Completed buyer-route receipts used, zero for a distance estimate. */
  transitSamples?: number;
}

export type FreightMode = "parcel" | "ltl" | "ftl";

export interface FreightQuote {
  vehicleType?: VehicleType;
  returnLoad?: boolean;
  loadShare?: number;
  trips?: number;
  breakdown?: {
    fuel: number;
    tolls: number;
    driver: number;
    fixed: number;
    wear: number;
    handling: number;
    margin: number;
    minimumAdjustment: number;
  };
  mode: FreightMode;
  distanceKm: number;
  chargeableKg: number;
  costTry: number;
  transitDays: number;
}

export interface ParsedRequest {
  materialId: string | null;
  /** The material as the user wrote it. */
  materialText: string;
  qty: number | null;
  neededBy: IsoDate | null;
}

export type CandidateFlag =
  | "needs-approval"
  | "price-unknown"
  | "capacity-unconfirmed"
  | "capacity-insufficient"
  | "misses-date"
  | "low-data";

export interface Candidate {
  supplierId: string;
  supplierName: string;
  city: string;
  /** "own": the company has ordered from this supplier; "network": seen only through other buyers. */
  relation: "own" | "network";
  approval: ApprovalStatus | "none";
  approvalRequired: boolean;
  score: SupplierScore;
  availability: {
    status: "confirmed" | "declared" | "unknown" | "insufficient";
    availableQty: number | null;
    updatedAt: IsoDate | null;
  };
  leadTime: LeadTimeEstimate;
  /** P(delivered by neededBy if ordered today), 0..1. */
  onTimeProbability: number;
  freight: FreightQuote;
  /** The company's own last price from this supplier; null for network suppliers. */
  unitPriceTry: number | null;
  materialCostTry: number | null;
  expectedDelayDays: number;
  expectedDowntimeCostTry: number;
  /** material + freight + expected downtime; null when the material price is unknown. */
  expectedTotalCostTry: number | null;
  flags: CandidateFlag[];
  /** Computed reasons in Turkish, shown in the UI and given to the language model. */
  facts: string[];
  profileWarnings?: ProfileWarning[];
  matchedCapabilities?: string[];
}

export type ProfileWarningKind =
  | "sameGroup"
  | "sameZone"
  | "certExpired"
  | "certExpiresBeforeDelivery"
  | "certExpiresSoon"
  | "certDeclared";

export interface ProfileWarning {
  kind: ProfileWarningKind;
  message: string;
}

export interface RecommendationRequest {
  materialId: string;
  qty: number;
  neededBy: IsoDate;
  /** Supplier the user is replacing (e.g. the late main supplier), left out of the candidates. */
  excludeSupplierId?: string;
  includeNetwork: boolean;
}

export interface Baseline {
  supplierId: string;
  supplierName: string;
  /** Days the current order is expected to arrive after downtimeFrom. */
  expectedDelayDays: number;
  expectedDowntimeCostTry: number;
}

export interface Recommendation {
  request: RecommendationRequest;
  stockSource?: StockSource;
  /** Stock-out day, or neededBy when cover is unknown. */
  downtimeFrom: IsoDate;
  stockCoverDays: number | null;
  /** Ranked best first; the UI shows the first three. */
  candidates: Candidate[];
  /** What waiting for the current supplier costs, when there is one. */
  baseline: Baseline | null;
  /** Explanation in Turkish: written by Claude, or by the template when the model is unavailable. */
  rationale: string;
  aiUsed: boolean;
}
