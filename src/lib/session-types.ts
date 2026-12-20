// Shared by the server and the browser: who is signed in and for which company.
import type { IsoDate } from "@/domain/types";

export type OrganizationKind = "buyer" | "supplier";

/** owner and admin manage the company and its members; manager approves; member works; viewer reads. */
export type MemberRole = "owner" | "admin" | "manager" | "member" | "viewer";

export interface SessionOrganization {
  id: string;
  name: string;
  kind: OrganizationKind;
  logo: string | null;
  /** Buyer companies: the company id in the purchasing data. */
  companyId: string | null;
  /** Supplier companies: the supplier id in the purchasing data. */
  supplierId: string | null;
  /** Example company with fixed data and a fixed date. */
  isDemo: boolean;
}

/** GET /api/me. 401 when nobody is signed in. */
export interface MeResponse {
  user: { id: string; name: string; email: string; emailVerified: boolean; image: string | null };
  /** null until the user creates or joins a company (onboarding). */
  organization: SessionOrganization | null;
  role: MemberRole | null;
  /** The date the app treats as today. */
  today: IsoDate;
}

/** POST /api/onboarding: the signed-in, verified user creates a company and becomes its owner. */
export interface OnboardingBody {
  kind: OrganizationKind;
  companyName: string;
  /** VKN (10 digits) or TCKN (11 digits) for sole proprietors. */
  taxNumber: string;
  city: string;
  /** Must be true: the user accepted the terms of use and read the KVKK notice. */
  acceptTerms: boolean;
}

/** POST /api/demo/session: sign in as an example account. 404 when examples are off. */
export interface DemoSessionBody {
  /** "buyer" for the example manufacturer, or a supplier id such as "s-inegol-ambalaj". */
  account: string;
}
