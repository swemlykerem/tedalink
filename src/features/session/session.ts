import { apiJson, ApiRequestError } from "@/lib/client";
import type { MeResponse, OrganizationKind, SessionOrganization } from "@/lib/session-types";

export type MemberSession = MeResponse & { organization: SessionOrganization };
export type Session =
  | { status: "loading" | "error" | "signedOut" }
  | { status: "noCompany"; me: MeResponse }
  | { status: "signedIn"; me: MemberSession };

export async function loadSession(): Promise<Session> {
  try {
    const me = await apiJson<MeResponse>("/api/me");
    if (!me?.user) return { status: "error" };
    if (!me.organization) return { status: "noCompany", me };
    return { status: "signedIn", me: { ...me, organization: me.organization } };
  } catch (error) {
    return { status: error instanceof ApiRequestError && error.status === 401 ? "signedOut" : "error" };
  }
}

export const home = (kind: OrganizationKind) => kind === "supplier" ? "/tedarikci" : "/uretici";

export function destination(session: Session, area: OrganizationKind | "account", path: string) {
  if (path === "/yardim" || path === "/kvkk") return null;
  if (session.status === "signedOut") return "/giris";
  if (session.status === "noCompany") return "/firma-olustur";
  if (session.status !== "signedIn") return null;
  const { kind } = session.me.organization;
  if (area !== "account" && area !== kind) return home(kind);
  if (kind === "supplier" && path === "/hesabim/ayarlar") return "/hesabim";
  return null;
}
