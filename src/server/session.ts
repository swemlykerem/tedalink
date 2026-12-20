import { and, eq } from "drizzle-orm";
import type { MeResponse, MemberRole, OrganizationKind } from "@/lib/session-types";
import { getAuth } from "./auth";
import { database } from "./db/client";
import { todayInIstanbul, type Scope } from "./db/dataset";
import { companies, member, organization, suppliers } from "./db/schema";
import { examplesEnabled } from "./db/seed";
import { error } from "./http";

export const unauthorized = () => error(401, "Oturum açmanız gerekiyor.");
export const forbidden = () => error(403, "Bu işlem için yetkiniz yok.");

export async function signedIn(request: Request) {
  return (await getAuth()).api.getSession({ headers: request.headers });
}

export async function me(identity: NonNullable<Awaited<ReturnType<typeof signedIn>>>): Promise<MeResponse> {
  const { user, session } = identity;
  const db = await database();
  // Check current membership on every request. A session may outlive a role change or removal.
  const [row] = await db.select({
    id: organization.id, name: organization.name, logo: organization.logo, kind: organization.kind,
    companyId: companies.id, supplierId: suppliers.id, isDemo: organization.isDemo,
    role: member.role, demoToday: organization.demoToday,
  }).from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .leftJoin(companies, eq(companies.organizationId, organization.id))
    .leftJoin(suppliers, eq(suppliers.organizationId, organization.id))
    .where(and(eq(member.userId, user.id), session.activeOrganizationId
      ? eq(member.organizationId, session.activeOrganizationId) : undefined))
    .orderBy(member.createdAt).limit(1);

  const { id, name, email, emailVerified, image } = user;
  const account = { id, name, email, emailVerified, image: image ?? null };
  if (!row || (row.isDemo && !examplesEnabled())) {
    return { user: account, organization: null, role: null, today: todayInIstanbul() };
  }
  const { role, demoToday, ...company } = row;
  return { user: account, organization: company, role, today: demoToday ?? todayInIstanbul() };
}

const level: Record<MemberRole, number> = { viewer: 0, member: 1, manager: 2, admin: 3, owner: 4 };

export async function requireMember(request: Request, options: {
  kind?: OrganizationKind;
  minRole?: MemberRole;
  demoOnly?: boolean;
} = {}): Promise<Scope | Response> {
  const identity = await signedIn(request);
  if (!identity) return unauthorized();
  const { organization: org, role, today, user } = await me(identity);
  if (options.demoOnly && !org?.isDemo) return error(404, "Sayfa bulunamadı.");
  if (!user.emailVerified || !org || !role || !Object.hasOwn(level, role) ||
    level[role] < level[options.minRole ?? "viewer"] || (options.kind && options.kind !== org.kind) ||
    !(org.kind === "buyer" ? org.companyId : org.supplierId)) return forbidden();
  return {
    organizationId: org.id, userId: user.id, companyId: org.companyId, supplierId: org.supplierId,
    isDemo: org.isDemo, today,
  };
}
