import { beforeAll, expect, it, vi } from "vitest";
import { POST as create } from "@/app/api/availability-requests/route";
import { POST as signIn } from "@/app/api/auth/[...all]/route";
import { POST as respond } from "@/app/api/availability-requests/[id]/respond/route";
import { POST as open } from "@/app/api/disputes/route";
import { PATCH as decide } from "@/app/api/disputes/[id]/route";
import type { NotificationFeed } from "@/features/notifications/messages";
import { inbox } from "@/features/notifications/inbox";
import { api, cookies, login, setupTestDatabase, snapshot } from "@/server/test-db";
import { getOverview } from "@/server/queries";
import accounts from "../../../../data/demo-accounts.json";
import { GET } from "./route";

vi.mock("next/server", () => ({ connection: async () => {} }));
setupTestDatabase();
const supplierId = "s-inegol-ambalaj";
let buyer: string, supplier: string, otherBuyer: string, otherSupplier: string;
beforeAll(async () => {
  buyer = await login("buyer");
  supplier = await login(supplierId);
  otherSupplier = await login("s-sakarya-karton");
  // Match the request loop fixture's separate client for the second company.
  const { email } = accounts.accounts.find(a => a.id === "c2")!;
  const request = api("/api/auth/sign-in/email", "", { email, password: accounts.password });
  request.headers.set("x-forwarded-for", "192.0.2.2");
  const response = await signIn(request);
  expect(response.status).toBe(200);
  otherBuyer = cookies(response);
}, 30000);

const context = (id: string) => ({ params: Promise.resolve({ id }) });
async function feed(cookie: string) {
  const result = await GET(api("/api/notifications?companyId=c1&supplierId=" + supplierId, cookie));
  expect(result.status).toBe(200);
  expect(result.headers.get("Cache-Control")).toContain("no-store");
  return (await result.json() as NotificationFeed).items;
}

it("requires a session and mirrors only the buyer's current overview risks", async () => {
  expect((await GET(api("/api/notifications"))).status).toBe(401);
  const risks = getOverview(await snapshot()).risks;
  expect(risks.length).toBeGreaterThan(0);
  expect((await feed(buyer)).filter(i => i.kind === "risk").map(i => i.href))
    .toEqual(risks.map(r => `/uretici?bildirim=${r.orderId}#uyarilar`));
  expect((await feed(supplier)).some(i => i.kind === "risk")).toBe(false);
});

it("delivers one new request to İnegöl and its confirmation to Nilüfer alone", async () => {
  const bell = inbox("supplier", supplierId);
  const unread = async () => bell.items(await feed(supplier), 0).filter(item => item.unread);
  expect(await unread()).toEqual([]);
  const path = "/api/availability-requests";
  const result = await create(api(path, buyer, { supplierId, materialId: "m-koli", qty: 2000, neededBy: "2026-12-23" }));
  expect(result.status).toBe(200);
  const { id } = await result.json();
  expect(await unread()).toMatchObject([{
    id: "request:" + id, href: "/tedarikci/talepler?bildirim=" + id,
    text: "Nilüfer Metal Parça A.Ş. 2.000 koli talep etti", time: "az önce",
  }]);
  expect(JSON.stringify(await feed(otherSupplier))).not.toContain(id);
  expect(JSON.stringify(await feed(buyer))).not.toContain(id);
  const confirmation = await respond(api(path + "/" + id + "/respond", supplier, {
    status: "confirmed", confirmedQty: 2000, confirmedDispatchDate: "2026-12-21", unitPriceTry: 17.4,
  }), context(id));
  expect(confirmation.status).toBe(200);
  expect(inbox("buyer", "c1").items(await feed(buyer), 0)[0]).toMatchObject({
    href: "/talepler?bildirim=" + id, text: "İnegöl Ambalaj 2.000 koliyi onayladı · sevk 21 Ara",
    unread: true, kind: "confirmed",
  });
  expect(JSON.stringify(await feed(otherBuyer))).not.toContain(id);
});

it.each(["partial", "declined"])("describes a live %s reply", async kind => {
  const path = "/api/availability-requests";
  const result = await create(api(path, buyer, { supplierId, materialId: "m-koli", qty: 2000, neededBy: "2026-12-23" }));
  const { id } = await result.json();
  const body = kind === "partial"
    ? { status: "confirmed", confirmedQty: 1000, confirmedDispatchDate: "2026-12-21", unitPriceTry: 17.4 }
    : { status: "declined" };
  expect((await respond(api(path + "/" + id + "/respond", supplier, body), context(id))).status).toBe(200);
  expect((await feed(buyer))[0]).toMatchObject({
    kind, historical: false, href: "/talepler?bildirim=" + id,
    text: expect.stringContaining(kind === "partial" ? "kısmen onayladı · 1.000 koli" : "talebi reddetti"),
  });
});

it.each(["rejected", "accepted"])("scopes the opened and %s dispute to its two parties", async status => {
  const text = "Teslimat tarihini kontrol eder misiniz?";
  const result = await open(api("/api/disputes", supplier, { orderId: "po-65", text }));
  expect(result.status).toBe(200);
  const { id } = await result.json();
  const items = await feed(buyer);
  expect(items[0]).toMatchObject({ kind: "opened", href: `/suppliers/${supplierId}?bildirim=${id}#itirazlar` });
  expect(JSON.stringify(items)).not.toContain(text);
  expect(JSON.stringify(await feed(otherBuyer))).not.toContain(id);
  expect(JSON.stringify(await feed(supplier))).not.toContain(id);
  expect((await decide(api("/api/disputes/" + id, buyer, { status }, "PATCH"), context(id))).status).toBe(200);
  expect((await feed(supplier))[0]).toMatchObject({
    kind: status, href: "/tedarikci/itirazlar?bildirim=" + id, historical: false, time: "az önce",
  });
  expect(JSON.stringify(await feed(otherSupplier))).not.toContain(id);
  expect(JSON.stringify(await feed(otherBuyer))).not.toContain(id);
});
