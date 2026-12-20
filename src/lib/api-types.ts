// The HTTP contract between route handlers (src/app/api) and pages. Owned by the lead.
// Every error response is { error: string } with a Turkish message and status 400 or 404.
import type { MaterialUse, StockForecast } from "@/domain/production";
import type {
  ApprovalStatus,
  AvailabilityRequest,
  CapacityEntry,
  Company,
  Dispute,
  DisputeStatus,
  IsoDate,
  Material,
  MaterialCategory,
  MaterialUnit,
  ParsedRequest,
  Product,
  ProductMaterial,
  ProductionEntry,
  Recommendation,
  Supplier,
  SupplierScore,
} from "@/domain/types";

export interface ApiError {
  error: string;
}

/**
 * delivered: arrived on time; delivered-late: arrived after the promised date;
 * in-transit: dispatched, not arrived, not yet late; preparing: not dispatched, not yet late;
 * late: not arrived and past the promised delivery date.
 */
export type DeliveryStatus = "delivered" | "delivered-late" | "in-transit" | "preparing" | "late";

export interface DeliveryRow {
  orderId: string;
  companyName: string;
  supplierId: string;
  supplierName: string;
  materialId: string;
  materialName: string;
  unit: MaterialUnit;
  qty: number;
  orderDate: IsoDate;
  promisedDeliveryDate: IsoDate;
  dispatchDate: IsoDate | null;
  deliveryDate: IsoDate | null;
  status: DeliveryStatus;
  /** Buyer-facing label only. Delivery filters still use status. */
  supplyStatus?: "declined" | "covered";
  /** Days past the promised delivery date (arrived late, or still open and late); 0 otherwise. */
  lateDays: number;
  /** Ordered, waybill, accepted and invoiced quantities disagree. */
  quantityIssue: boolean;
  rejectedQty: number;
  /** The latest dispute on this record; an accepted one takes the record out of the score. */
  dispute: { id: string; status: DisputeStatus } | null;
}

/** GET /api/overview — the current company's dashboard. */
export interface OverviewResponse {
  today: IsoDate;
  company: Company;
  risks: OrderRisk[];
  kpis: {
    /** Share of the last 90 days' completed deliveries that arrived on time; null without any. */
    onTimeRate90d: number | null;
    openOrders: number;
    lateOpenOrders: number;
    /** Open orders that are late or whose supplier declared too little capacity, valued at their price. */
    atRiskValueTry: number;
    suppliersTracked: number;
  };
  /** Orders needing attention, most urgent first. */
  alerts: Array<{
    orderId: string;
    supplierId: string;
    supplierName: string;
    materialId: string;
    materialName: string;
    unit: MaterialUnit;
    qty: number;
    promisedDeliveryDate: IsoDate;
    status: DeliveryStatus;
    /** Turkish, e.g. "Tedarikçi bu hafta kapasitesinin olmadığını bildirdi". */
    reason: string;
    /** What the assistant should be opened with for this alert. */
    prefill: { materialId: string; qty: number; neededBy: IsoDate; excludeSupplierId: string };
  }>;
  /** Last 12 months, oldest first; month as "2026-01". */
  onTimeTrend: Array<{ month: string; onTimeRate: number | null; deliveries: number }>;
  aiAvailable: boolean;
}

export interface PlanOrder {
  orderId: string;
  supplierName: string;
  qty: number;
  expectedArrival: IsoDate;
  deliveryDate?: IsoDate;
}

export type OrderRisk = OverviewResponse["alerts"][number] & {
  planOrders?: PlanOrder[];
  covered?: boolean;
  source?: StockForecast["source"];
  expectedArrival: IsoDate;
  stockCoverDays: number | null;
  downtimeFrom: IsoDate;
  expectedDelayDays: number;
  expectedDowntimeCostTry: number;
};

export interface ProductionResponse {
  today: IsoDate;
  products: Product[];
  productMaterials: ProductMaterial[];
  productionPlan: ProductionEntry[];
  materials: Pick<Material, "id" | "name" | "unit">[];
  requirements: Array<{
    materialId: string;
    total: number;
    onHandQty: number | null;
    forecast: StockForecast | null;
  }>;
}

export interface ProductInput {
  id?: string;
  name: string;
  unit: string;
  materials: Omit<ProductMaterial, "productId">[];
}

export interface StockRow {
  use?: MaterialUse;
  forecast?: StockForecast;
  materialId: string;
  name: string;
  unit: MaterialUnit;
  onHandQty: number | null;
  dailyUseQty: number | null;
  updatedAt: IsoDate | null;
  coverDays: number | null;
  stockOutDate: IsoDate | null;
  nextArrival: IsoDate | null;
}

export interface StockResponse {
  today: IsoDate;
  rows: StockRow[];
  plannedOnly?: StockRow[];
}

/** GET /api/deliveries — the current company's orders, newest order first. */
export interface DeliveriesResponse {
  today: IsoDate;
  rows: DeliveryRow[];
}

export interface SupplierListItem {
  id: string;
  name: string;
  city: string;
  categories: MaterialCategory[];
  isSoleProprietorship: boolean;
  employeeRange?: string;
  foundedYear?: number;
  companyType?: Supplier["companyType"];
  portalStatus?: Supplier["portalStatus"];
  capabilities?: string[];
  certificates?: Supplier["certificates"];
  /** own: the current company has ordered from it. */
  relation: "own" | "network";
  /** From the current company's deliveries; null for network suppliers. */
  companyScore: SupplierScore | null;
  /** From all buyers' deliveries; score null below the buyer threshold. */
  networkScore: SupplierScore;
  materials: Array<{ id: string; name: string }>;
  openDisputes: number;
}

/** GET /api/suppliers — own suppliers first, then network, by name. */
export interface SuppliersResponse {
  items: SupplierListItem[];
}

/** GET /api/suppliers/[id] */
export interface SupplierDetailResponse {
  supplier: Supplier;
  relation: "own" | "network";
  companyScore: SupplierScore | null;
  networkScore: SupplierScore;
  materials: Array<{
    material: Material;
    statedPrepDays: number;
    approval: ApprovalStatus | "none";
    capacity: CapacityEntry[];
    /** The current company's last price; null when it never ordered it. */
    lastUnitPriceTry: number | null;
  }>;
  /** Current company's deliveries per month, last 12 months, oldest first. */
  monthly: Array<{ month: string; onTimeRate: number | null; deliveries: number; avgLateDays: number | null }>;
  /** Current company's latest 20 orders with this supplier. */
  recentDeliveries: DeliveryRow[];
  disputes: Dispute[];
}

/** Storefront facts about one material, for the current company. */
export interface MaterialSummary {
  materialId: string;
  /** Suppliers offering it: the company's own and the network's. */
  suppliers: number;
  ownSuppliers: number;
  /** The company's latest unit price for it from any supplier; null if never bought. */
  lastUnitPriceTry: number | null;
  /** Median quantity of the company's orders for it, a sensible default; null if never bought. */
  typicalQty: number | null;
  /** The company's orders for it not yet delivered. */
  openOrders: number;
}

/** GET /api/materials */
export interface MaterialsResponse {
  today: IsoDate;
  materials: Material[];
  summaries: MaterialSummary[];
}

/**
 * POST /api/recommend. Either `text` (read by Claude or the rules), or the explicit fields,
 * or both: explicit fields win over what the text says.
 */
export interface RecommendRequestBody {
  text?: string;
  materialId?: string;
  qty?: number;
  neededBy?: IsoDate;
  excludeSupplierId?: string;
  /** Default true. */
  includeNetwork?: boolean;
  /** Default true. false: template explanation, no Claude call (for summaries such as the home page). */
  explain?: boolean;
}

export interface RecommendResponse {
  parsed: ParsedRequest;
  /** Claude read the sentence (false: the rules did, or there was no text). */
  parseAiUsed: boolean;
  /** Fields still unknown; when not empty, recommendation is null and the page asks for them. */
  missing: Array<"material" | "qty" | "neededBy">;
  material: Material | null;
  recommendation: (Recommendation & { planOrders?: PlanOrder[] }) | null;
}

/** GET /api/availability-requests — the current company's requests, newest first. */
export interface BuyerRequestsResponse {
  today: IsoDate;
  requests: Array<AvailabilityRequest & {
    supplierName: string;
    city: string;
    materialName: string;
    unit: MaterialUnit;
  }>;
}

/** POST /api/availability-requests (the current company asks a supplier). */
export interface CreateAvailabilityRequestBody {
  supplierId: string;
  materialId: string;
  qty: number;
  neededBy: IsoDate;
}

/** POST /api/availability-requests/[id]/respond */
export interface RespondAvailabilityBody {
  status: "confirmed" | "declined";
  confirmedQty?: number;
  confirmedDispatchDate?: IsoDate;
}

/** GET /api/portal?supplierId=… — what one supplier sees. Default supplier: s-inegol-ambalaj. */
export interface PortalResponse {
  today: IsoDate;
  supplier: Supplier;
  /** Every supplier, for the demo switcher. */
  options: Array<{ id: string; name: string }>;
  requests: Array<AvailabilityRequest & { companyName: string; materialName: string; unit: MaterialUnit }>;
  /** The score buyers on the network see. */
  networkScore: SupplierScore;
  /** Its deliveries behind that score, newest first (max 50). */
  scoreBasis: DeliveryRow[];
  disputes: Dispute[];
  /** Weekly capacity per material it offers, for the next four dispatch weeks (Mondays). */
  capacity: Array<{
    material: { id: string; name: string; unit: MaterialUnit };
    weeks: Array<{
      weekStart: IsoDate;
      /** null: nothing declared for that week. */
      availableQty: number | null;
      source: CapacityEntry["source"] | null;
      updatedAt: IsoDate | null;
    }>;
  }>;
}

/** PUT /api/capacity: a supplier declares what it can dispatch in one week. */
export interface DeclareCapacityBody {
  supplierId: string;
  materialId: string;
  /** Monday of the week; from the next dispatch week on. */
  weekStart: IsoDate;
  availableQty: number;
}

/** POST /api/disputes */
export interface CreateDisputeBody {
  supplierId: string;
  orderId: string;
  text: string;
}

/** POST /api/disputes/improve: the supplier's draft, rewritten clearly from the record's facts. */
export type ImproveDisputeBody = CreateDisputeBody;

export interface ImproveDisputeResponse {
  text: string;
  aiUsed: boolean;
}

/** PATCH /api/disputes/[id] */
export interface UpdateDisputeBody {
  status: DisputeStatus;
}

/** GET /api/settings and PUT /api/settings ({ downtimeCostPerDayTry }). */
export interface SettingsResponse {
  company: Company;
  aiAvailable: boolean;
  aiSpentUsd: number;
  aiCapUsd: number;
  networkMinBuyers: number;
}

export interface UpdateSettingsBody {
  downtimeCostPerDayTry: number;
}

/** POST /api/reset puts the demo data back. */
export interface ResetResponse {
  ok: true;
}

/** The sidebar assistant: who is asking decides which data it may look up. */
export type ChatRole = "buyer" | "supplier";

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

/** POST /api/chat. The whole conversation so far, the user's new question last. */
export interface ChatRequestBody {
  role: ChatRole;
  /** The signed-in supplier when role is "supplier". */
  supplierId?: string;
  turns: ChatTurn[];
}

export interface ChatResponse {
  /** Turkish; links are written as [label](/path). */
  reply: string;
  /** false: the rule-based answers replied (no key, no connection or spend cap reached). */
  aiUsed: boolean;
}
