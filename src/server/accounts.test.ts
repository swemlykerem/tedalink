import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { GET as verify, POST as auth } from "@/app/api/auth/[...all]/route";
import { GET as accounts } from "@/app/api/demo/accounts/route";
import { POST as demo } from "@/app/api/demo/session/route";
import { GET as outbox } from "@/app/api/dev/outbox/route";
import { GET as getMe } from "@/app/api/me/route";
import { POST as onboard } from "@/app/api/onboarding/route";
import { GET as requests } from "@/app/api/availability-requests/route";
import { POST as respond } from "@/app/api/availability-requests/[id]/respond/route";
import { POST as chat } from "@/app/api/chat/route";
import { GET as portal } from "@/app/api/portal/route";
import { POST as improve } from "@/app/api/disputes/improve/route";
import { GET as deliveries } from "@/app/api/deliveries/route";
import { GET as materials } from "@/app/api/materials/route";
import { GET as settings, PUT as change } from "@/app/api/settings/route";
import { POST as reset } from "@/app/api/reset/route";
import type { MeResponse } from "@/lib/session-types";
import { authOrigins, DEV_BASE_URL } from "./auth";
import { database } from "./db/client";
import { loadDataset } from "./db/dataset";
import * as t from "./db/schema";
import { api, cookies, login, setupTestDatabase } from "./test-db";

vi.mock("next/server", () => ({ connection: async () => {} }));
setupTestDatabase();

const company = {
  companyName: "Deneme Döküm", city: "Bursa", kind: "buyer", taxNumber: "0000000001", acceptTerms: true,
};
const password = "TestPortal-2026";
const call = (path: string, body: unknown, cookie = "") => auth(api("/api/auth/" + path, cookie, body));
let nextClient = 1;
async function signup(email: string) {
  const request = api("/api/auth/sign-up/email", "", { name: "Deneme", email, password });
  request.headers.set("x-forwarded-for", "192.0.2." + nextClient++);
  const result = await auth(request);
  expect(result.status).toBe(200);
  expect(cookies(result)).toBe("");
  const { mails } = await (await outbox()).json();
  expect(mails[0]).toMatchObject({ to: email, sentAt: expect.any(String) });
  expect(new URL(mails[0].link).origin).toBe(DEV_BASE_URL);
  const response = await verify(api(mails[0].link));
  expect(response.headers.get("location")).toContain("/eposta-dogrulandi");
  expect(cookies(response)).toBeTruthy();
  return cookies(response);
}

async function current(cookie: string): Promise<MeResponse> {
  return (await getMe(api("/api/me", cookie))).json();
}

describe("accounts", () => {
  it("requires a production base URL and refuses additional origins", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BETTER_AUTH_URL", undefined);
    vi.stubEnv("BETTER_AUTH_TRUSTED_ORIGINS", undefined);
    try {
      expect(authOrigins).toThrow("BETTER_AUTH_URL is required");
      const baseURL = "https://portal.example";
      vi.stubEnv("BETTER_AUTH_URL", baseURL);
      expect(authOrigins()).toEqual({ baseURL, trustedOrigins: [] });
      vi.stubEnv("BETTER_AUTH_TRUSTED_ORIGINS", DEV_BASE_URL);
      expect(authOrigins).toThrow("Only the BETTER_AUTH_URL origin is allowed");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("accepts both local development origins and refuses an unrelated origin", async () => {
    async function signIn(origin: string) {
      const request = api("/api/demo/session", "", { account: "buyer" });
      request.headers.set("origin", origin);
      request.headers.set("x-forwarded-for", "192.0.2." + nextClient++);
      return demo(request);
    }
    const local = new URL(DEV_BASE_URL);
    expect(local.host).toBe("localhost:3300");
    expect((await signIn(local.origin)).status).toBe(200);
    local.port = "3000";
    expect((await signIn(local.origin)).status).toBe(200);
    const refused = await signIn("http://evil.example");
    expect(refused.status).toBe(403);
    expect(cookies(refused)).toBe("");
  });

  it("requires sessions and enforces the buyer and supplier boundary", async () => {
    const anonymous = await getMe(api("/api/me"));
    expect(anonymous.status).toBe(401);
    expect(await anonymous.json()).toEqual({ error: "Oturum açmanız gerekiyor." });
    expect((await settings(api("/"))).status).toBe(401);
    const supplier = await login("s-gebze-oluklu");
    expect((await settings(api("/", supplier))).status).toBe(403);
    expect((await portal(api("/api/portal?supplierId=s-inegol-ambalaj", supplier))).status).toBe(403);
    expect((await chat(api("/", supplier, { role: "buyer", turns: [{ role: "user", text: "Siparişler" }] }))).status).toBe(403);
    expect((await improve(api("/", supplier, { supplierId: "s-inegol-ambalaj", orderId: "po-1", text: "Ret" }))).status).toBe(403);
    const other = await respond(api("/", supplier, { status: "declined", supplierId: "s-izmir-paket" }),
      { params: Promise.resolve({ id: "ar-10" }) });
    expect(other.status).toBe(404);
    const row = await (await database()).query.availabilityRequests.findFirst({ where: eq(t.availabilityRequests.id, "ar-10") });
    expect(row?.status).toBe("pending");
  });

  it("lists public demo accounts and returns a signed session on the demo date", async () => {
    const list = (await (await accounts()).json()).accounts;
    expect(list).toEqual([
      { account: "buyer", label: "Nilüfer Metal Parça A.Ş.", kind: "buyer" },
      { account: "s-inegol-ambalaj", label: "İnegöl Ambalaj", kind: "supplier" },
    ]);
    for (const account of ["s-gebze-oluklu", "c2", "c1"]) {
      const denied = await demo(api("/", "", { account }));
      expect(denied.status).toBe(404);
      expect(cookies(denied)).toBe("");
    }
    // One browser switches twice. Other tests have their own sign-in limits.
    const client = "192.0.2." + nextClient++;
    async function select(account: string, cookie = "") {
      const request = api("/api/demo/session", cookie, { account });
      request.headers.set("x-forwarded-for", client);
      const response = await demo(request);
      expect(response.status).toBe(200);
      return response;
    }
    const response = await select("buyer");
    const me = await current(cookies(response));
    expect(me).toEqual(await response.json());
    expect(me).toMatchObject({ today: "2026-12-20", organization: { companyId: "c1", isDemo: true } });
    const switched = await select("s-inegol-ambalaj", cookies(response));
    expect((await current(cookies(switched))).organization).toMatchObject({ supplierId: "s-inegol-ambalaj" });
    const back = await select("buyer", cookies(switched));
    expect((await current(cookies(back))).organization).toEqual(me.organization);
    vi.stubEnv("DEMO_ENABLED", "false");
    try {
      expect((await accounts()).status).toBe(404);
      expect((await demo(api("/", "", { account: "buyer" }))).status).toBe(404);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("verifies email, validates consent, onboards owners and isolates purchases across real buyers", async () => {
    const first = await signup("first@factory.example");
    expect(await current(first)).toMatchObject({ organization: null, role: null, user: { emailVerified: true } });
    expect((await call("organization/create", { name: "Deneme", slug: "deneme" }, first)).ok).toBe(false);
    for (const invalid of [{ taxNumber: "123" }, { acceptTerms: false }]) {
      expect((await onboard(api("/", first, { ...company, ...invalid }))).status).toBe(400);
    }
    const created = await onboard(api("/", first, company));
    expect(created.status).toBe(200);
    const me = await current(first);
    expect(me).toEqual(await created.json());
    expect(me).toMatchObject({ organization: { name: company.companyName, kind: "buyer", isDemo: false }, role: "owner" });
    expect(me.today).toBe(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul" }).format(new Date()));
    expect((await onboard(api("/", first, company))).status).toBe(400);
    expect((await reset(api("/", first, {}))).status).toBe(404);
    expect((await change(api("/", first, { downtimeCostPerDayTry: 777777 }, "PUT"))).status).toBe(200);
    const db = await database();
    const common = { companyId: me.organization!.companyId!, materialId: "box", supplierId: "private", qty: 13 };
    await db.insert(t.suppliers).values({
      id: "private", name: "Deneme Özel", location: { city: "Bursa", lat: 40, lon: 29 },
      categories: ["packaging"], isSoleProprietorship: false,
    });
    await db.insert(t.materials).values({
      id: "box", name: "Kutu", category: "packaging", unit: "adet", unitWeightKg: 1, unitVolumeDm3: 1, requiresApproval: false,
    });
    await db.insert(t.orders).values({
      ...common, id: "private-order", unitPriceTry: 173, orderDate: me.today,
      promisedDeliveryDate: me.today, promisedDispatchDate: me.today,
    });
    await db.insert(t.deliveries).values({ orderId: "private-order", dispatchDate: me.today, deliveryDate: me.today });
    await db.insert(t.availabilityRequests).values({
      ...common, id: "private-request", status: "pending", neededBy: me.today, createdAt: me.today,
    });
    expect((await (await requests(api("/", first))).json()).requests).toHaveLength(1);
    expect((await (await deliveries(api("/", first))).json()).rows).toHaveLength(1);
    expect((await (await materials(api("/", first))).json()).summaries[0].lastUnitPriceTry).toBe(173);

    const second = await signup("second@factory.example");
    expect((await onboard(api("/", second, { ...company, taxNumber: "00000000002", companyName: "Deneme İki" }))).status).toBe(200);
    expect((await (await settings(api("/", second))).json()).company).toMatchObject({ name: "Deneme İki", downtimeCostPerDayTry: 0 });
    expect((await (await requests(api("/", second))).json()).requests).toEqual([]);
    expect((await (await deliveries(api("/", second))).json()).rows).toEqual([]);
    expect((await (await materials(api("/", second))).json()).summaries[0].lastUnitPriceTry).toBeNull();
    const other = await current(second);
    // Even if the two companies later share this supplier, only the network
    // score may use its delivery. A single buyer cannot supply a lead time.
    await db.insert(t.approvals).values({
      companyId: other.organization!.companyId!, materialId: "box", supplierId: "private", status: "approved",
    });
    const data = await loadDataset({
      ...other.organization!, organizationId: other.organization!.id, userId: other.user.id, today: other.today,
    });
    expect(data.orders[0].unitPriceTry).toBe(0);
    expect(data.deliveries[0].dispatchDate).toBeUndefined();
    expect(data.availabilityRequests).toEqual([]);
    expect((await reset(api("/", await login("buyer"), {}))).status).toBe(200);
    expect((await (await settings(api("/", first))).json()).company.downtimeCostPerDayTry).toBe(777777);
    expect((await (await deliveries(api("/", first))).json()).rows).toHaveLength(1);
  }, 30000);

  it("uses organization invitations and enforces live roles and protected fields", async () => {
    const owner = await signup("owner@factory.example");
    await onboard(api("/", owner, { ...company, taxNumber: "0000000003" }));
    const update = (cookie: string, data: unknown) => call("organization/update", { data }, cookie);
    expect((await update(owner, { name: "Deneme Üç", city: "Manisa" })).status).toBe(200);
    expect((await (await settings(api("/", owner))).json()).company.location.city).toBe("Manisa");
    expect((await update(owner, { slug: "other" })).ok).toBe(false);
    expect((await update(owner, { logo: "http://invalid.example" })).ok).toBe(false);
    expect((await update(owner, { logo: "data:image/png;base64," + "A".repeat(280000) })).ok).toBe(false);
    await update(owner, { name: "Deneme", isDemo: true, kind: "supplier" });
    expect((await current(owner)).organization).toMatchObject({ isDemo: false, kind: "buyer" });
    const email = "viewer@factory.example";
    const viewer = await signup(email);
    const invitation = await call("organization/invite-member", { email, role: "viewer" }, owner);
    expect(invitation.status).toBe(200);
    const { id } = await invitation.json();
    expect((await (await outbox()).json()).mails[0].link).toBe(DEV_BASE_URL + "/davet/" + id);
    expect((await call("organization/accept-invitation", { invitationId: id }, viewer)).status).toBe(200);
    expect((await current(viewer)).role).toBe("viewer");
    expect((await settings(api("/", viewer))).status).toBe(200);
    const denied = await change(api("/", viewer, { downtimeCostPerDayTry: 123 }, "PUT"));
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ error: "Bu işlem için yetkiniz yok." });
    expect((await update(viewer, { name: "Deneme" })).status).toBe(403);
    const full = await verify(api("/api/auth/organization/get-full-organization", viewer));
    const organization = await full.json();
    expect(organization).toMatchObject({
      kind: "buyer", taxNumber: "0000000003", city: "Manisa", termsAcceptedAt: expect.any(String), isDemo: false,
    });
    const viewerId = (await current(viewer)).user.id;
    const memberId = organization.members.find((m: { userId: string }) => m.userId === viewerId).id;
    expect((await call("organization/update-member-role", { memberId, role: "admin" }, owner)).status).toBe(200);
    expect((await change(api("/", viewer, { downtimeCostPerDayTry: 123 }, "PUT"))).status).toBe(200);
    expect((await call("organization/remove-member", { memberIdOrEmail: memberId }, owner)).status).toBe(200);
    expect((await settings(api("/", viewer))).status).toBe(403);
    const changes = await (await database()).query.auditLog.findMany({ where: eq(t.auditLog.entityId, memberId) });
    expect(changes.map(c => c.action).sort()).toEqual(["remove-member", "update-member-role"]);
  }, 30000);

  it("onboards suppliers and resets passwords with a single-use link", async () => {
    const email = "supplier@factory.example";
    const cookie = await signup(email);
    expect((await onboard(api("/", cookie, { ...company, kind: "supplier", taxNumber: "00000000004" }))).status).toBe(200);
    const me = await current(cookie);
    expect(me.organization).toMatchObject({ kind: "supplier", supplierId: expect.any(String), companyId: null });
    expect((await settings(api("/", cookie))).status).toBe(403);
    expect((await call("request-password-reset", { email })).ok).toBe(true);
    const link = new URL((await (await outbox()).json()).mails[0].link);
    expect(link.origin).toBe(DEV_BASE_URL);
    expect(link.pathname).toBe("/sifre-yenile");
    const body = { token: link.searchParams.get("token"), newPassword: "TestPortal-2027" };
    expect((await call("reset-password", body)).ok).toBe(true);
    expect((await call("reset-password", body)).ok).toBe(false);
    expect((await getMe(api("/", cookie))).status).toBe(401);
    const request = api("/api/auth/sign-in/email", "", { email, password: body.newPassword });
    request.headers.set("x-forwarded-for", "192.0.2.101");
    const login = await auth(request);
    expect(login.status).toBe(200);
    expect((await current(cookies(login))).organization).toEqual(me.organization);
  }, 30000);
});
