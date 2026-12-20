import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { POST as signIn } from "@/app/api/auth/[...all]/route";
import { GET as list, POST as create } from "@/app/api/availability-requests/route";
import { POST as respond } from "@/app/api/availability-requests/[id]/respond/route";
import { POST as place } from "@/app/api/availability-requests/[id]/order/route";
import { GET as deliveries } from "@/app/api/deliveries/route";
import { POST as demoSession } from "@/app/api/demo/session/route";
import { POST as openDispute } from "@/app/api/disputes/route";
import { PATCH as decide } from "@/app/api/disputes/[id]/route";
import { GET as impact } from "@/app/api/impact/route";
import { GET as me } from "@/app/api/me/route";
import { GET as notifications } from "@/app/api/notifications/route";
import { GET as track, PATCH as advance } from "@/app/api/orders/stages/route";
import { GET as overview } from "@/app/api/overview/route";
import { GET as portal } from "@/app/api/portal/route";
import { POST as recommend } from "@/app/api/recommend/route";
import { GET as detail } from "@/app/api/suppliers/[id]/route";
import type { Impact } from "@/domain/impact";
import { matchingPlans, parsePrefill } from "@/features/assistant/helpers";
import { Results } from "@/features/assistant/Results";
import { cart, itemKey } from "@/features/cart/store";
import { selectDeliveries } from "@/features/deliveries/filters";
import { stages, trackingPath, type TrackedOrder } from "@/features/deliveries/stages";
import type { NotificationFeed } from "@/features/notifications/messages";
import { assistantHref } from "@/features/overview/overview";
import { mostUrgent } from "@/features/portal/helpers";
import { Requests } from "@/features/portal/Requests";
import { sendBasket, sendRequest } from "@/features/store/requests";
import { SupplierHome } from "@/features/supplier-home/SupplierHome";
import { OrderCard } from "@/features/supplier-orders/SupplierOrders";
import type {
  BuyerRequestsResponse, DeliveriesResponse, OverviewResponse, PortalResponse, RecommendResponse, SupplierDetailResponse,
} from "@/lib/api-types";
import * as client from "@/lib/client";
import type { MeResponse } from "@/lib/session-types";
import { resetDataset } from "@/server/store";
import { api, buyer as buyerScope, cookies, login, setupTestDatabase, snapshot } from "@/server/test-db";
import { today } from "../../../data/dataset.json";
import accounts from "../../../data/demo-accounts.json";
import { BuyerRequests } from "./BuyerRequests";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/features/session/SessionProvider", () => ({ useMember: () => ({ me: { role: "member" } }) }));
setupTestDatabase();

const supplierId = "s-inegol-ambalaj";
const need = { materialId: "m-koli", qty: 2000, neededBy: "2026-12-23" };
const hero = { ...need, excludeSupplierId: "s-marmara-koli" };
const path = "/api/availability-requests";
let buyer: string, supplier: string, otherBuyer: string, otherSupplier: string;

beforeAll(async () => {
  buyer = await login("buyer");
  supplier = await login(supplierId);
  otherSupplier = await login("s-sakarya-karton");
  // Only one buyer is on the public switcher. Sign in the second seeded member directly.
  const { email } = accounts.accounts.find(a => a.id === "c2")!;
  const request = api("/api/auth/sign-in/email", "", { email, password: accounts.password });
  request.headers.set("x-forwarded-for", "192.0.2.2");
  const response = await signIn(request);
  expect(response.status).toBe(200);
  otherBuyer = cookies(response);
}, 30000);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function read<T>(response: Promise<Response>): Promise<T> {
  const result = await response;
  expect(result.status).toBe(200);
  return result.json();
}

const mine = (cookie = buyer) => read<BuyerRequestsResponse>(list(api(path, cookie)));
const inbox = (cookie = supplier) => read<PortalResponse>(portal(api("/api/portal", cookie)));
const answer = (id: string, body: object, cookie = supplier) =>
  respond(api(`${path}/${id}/respond`, cookie, body), { params: Promise.resolve({ id }) });
const order = (id: string, cookie = buyer) =>
  place(api(`${path}/${id}/order`, cookie, undefined, "POST"), { params: Promise.resolve({ id }) });
const companyScore = async () => (await read<SupplierDetailResponse>(
  detail(api("/api/suppliers/" + supplierId, buyer), { params: Promise.resolve({ id: supplierId }) }),
)).companyScore!;
const deliveryList = (cookie: string) => read<DeliveriesResponse>(deliveries(api("/api/deliveries", cookie)));
const tracking = (cookie: string) => read<{ orders: TrackedOrder[] }>(track(api(trackingPath, cookie)));

async function risk() {
  const home = await read<OverviewResponse>(overview(api("/api/overview", buyer)));
  expect(home.company.name).toBe("Nilüfer Tekstil A.Ş.");
  expect(home.today).toBe(today);
  const row = home.risks.find(r => r.supplierId === hero.excludeSupplierId && r.qty === need.qty)!;
  expect(row.prefill).toEqual(hero);
  return row;
}

async function plan(prefill = hero, cookie = buyer) {
  const result = await follow(assistantHref(prefill), cookie);
  const recommendation = result.recommendation!;
  const candidate = recommendation.candidates.find(c => c.supplierId === supplierId)!;
  const material = result.material!;
  return { candidate, recommendation, material };
}

async function follow(href: string, cookie = buyer) {
  const fields = parsePrefill(new URL(href, "https://example.test").searchParams);
  expect(fields).not.toBeNull();
  const result = await read<RecommendResponse>(recommend(api("/api/recommend", cookie, { ...fields, explain: false })));
  expect(result.missing).toEqual([]);
  return result;
}

async function followFirstRequest(html: string) {
  const href = html.match(/href="(\/assistant\?[^"]+)"/)?.[1];
  expect(href).toBeTruthy();
  const result = await follow(href!.replaceAll("&amp;", "&"));
  return result.recommendation!;
}

function buyerPage(data: BuyerRequestsResponse) {
  vi.spyOn(client, "useApi").mockReturnValue({ data, loading: false, error: null, reload: vi.fn() });
  return renderToStaticMarkup(createElement(BuyerRequests));
}

function supplierPages(data: PortalResponse) {
  const home = renderToStaticMarkup(createElement(SupplierHome, { portal: data, link: href => href }));
  const requests = renderToStaticMarkup(createElement(Requests, {
    ...data, reload: vi.fn(), scoreHref: "/tedarikci/puan",
  }));
  return { home, requests };
}

async function ask(via: "basket" | "immediate") {
  const { candidate, material, recommendation } = await plan((await risk()).prefill);
  expect(recommendation.candidates.some(c => c.supplierId === hero.excludeSupplierId)).toBe(false);
  expect(candidate.supplierName).toBe("İnegöl Ambalaj");
  const before = await mine();
  // Bridge only the browser transport. Both UI actions call the real POST handler.
  const post = vi.fn((url: string, init: RequestInit) =>
    create(api(url, buyer, JSON.parse(String(init.body)), init.method)));
  vi.stubGlobal("fetch", post);
  if (via === "basket") {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
    const open = async (cookie: string) => {
      const identity = await read<MeResponse>(me(api("/api/me", cookie)));
      return cart.open(identity.organization!.id, identity.user.id);
    };
    await open(buyer);
    cart.add({
      ...need, supplierId, supplierName: candidate.supplierName, relation: candidate.relation, city: candidate.city,
      unit: material.unit, materialName: material.name, expectedTotalTry: candidate.expectedTotalCostTry,
      onTimeProbability: candidate.onTimeProbability, addedAt: today,
    });
    expect(await open(otherBuyer)).toEqual([]);
    const items = await open(buyer);
    expect(items).toHaveLength(1);
    await sendBasket(items, () => {}, (item, error) => {
      expect(error).toBeNull();
      cart.remove(itemKey(item));
    });
    expect(await open(buyer)).toEqual([]);
  } else {
    expect(await sendRequest({ supplierId, ...need })).toBeNull();
  }
  expect(post).toHaveBeenCalledExactlyOnceWith(path, expect.objectContaining({ method: "POST" }));
  const data = await mine();
  const [latest] = data.requests;
  expect(data.requests).toHaveLength(before.requests.length + 1);
  expect(latest).toMatchObject({ ...need, supplierId, companyId: "c1", createdAt: today, status: "pending" });
  expect(buyerPage(data)).toContain("Yanıt bekliyor");
  const incoming = await inbox();
  expect(incoming.today).toBe(today);
  expect(mostUrgent(incoming.requests)).toMatchObject({ id: latest.id, exampleBuyer: true });
  const { home, requests } = supplierPages(incoming);
  expect(home).toContain("Nilüfer Tekstil A.Ş. 2.000 koli");
  expect(requests).toContain('value="2000"');
  expect(requests).toContain("Birim fiyat (TL / koli)");
  expect(requests).toContain('value="18,20"');
  expect(requests).toContain("İhtiyaç 23 Ara 2026");
  return latest.id;
}

const full = { status: "confirmed", confirmedQty: 2000, confirmedDispatchDate: "2026-12-21", unitPriceTry: 17.4 };

it("asks immediately, isolates both sides and brings the exact dispatch promise back to Plan B", async () => {
  const { home } = supplierPages(await inbox());
  expect(home).toContain("Yeni talep yok");
  expect(home).toContain("Yeni bir talep geldiğinde burada göreceksin.");
  expect(home).not.toContain("Hemen yanıtla");
  expect(buyerPage(await mine())).not.toContain("Yanıt bekliyor");
  const id = await ask("immediate");
  const unrelated = (await inbox(otherSupplier)).requests;
  expect(unrelated.every(r => r.supplierId === "s-sakarya-karton")).toBe(true);
  expect(unrelated.find(r => r.companyId === "c2")).toMatchObject({ exampleBuyer: false });
  expect((await portal(api("/api/portal?supplierId=" + supplierId, otherSupplier))).status).toBe(403);
  expect((await answer(id, full, otherSupplier)).status).toBe(404);
  expect((await answer(id, full, buyer)).status).toBe(403);
  expect((await list(api(path, supplier))).status).toBe(403);
  expect(await read(answer(id, full))).toMatchObject({ ...full, respondedAt: today });
  const other = await mine(otherBuyer);
  expect(other.requests.some(r => r.companyId === "c2")).toBe(true);
  expect(other.requests.every(r => r.companyId === "c2")).toBe(true);
  expect((await plan(hero, otherBuyer)).candidate.facts.join(" ")).not.toContain("sevkini onayladı");
  const data = await mine();
  expect(data.requests[0]).toMatchObject({ id, ...full });
  expect((await inbox()).requests[0]).toMatchObject({ id, ...full });
  const { candidate, ...result } = await plan();
  expect(candidate.availability).toMatchObject({ status: "confirmed", availableQty: 2000 });
  expect(renderToStaticMarkup(createElement(Results, { ...result, today }))).toContain("21 Ara 2026 sevkini onayladı");
  const html = buyerPage(data);
  expect(html).toContain("2.000 koli · 17,40 TL/koli · toplam 34.800 TL · sevk 21 Ara 2026");
  expect(html).not.toContain(id);
  expect((await followFirstRequest(html)).request).toMatchObject(need);
  expect((await risk()).reason).toContain("İnegöl Ambalaj 2.000 koli onayladı. Sevk tarihi 21 Ara 2026");
  expect((await plan({ ...hero, neededBy: "2026-12-24" })).candidate.facts.join(" "))
    .not.toContain("sevkini onayladı");
  expect((await plan({ ...hero, qty: 1500 })).candidate.facts.join(" ")).not.toContain("sevkini onayladı");
}, 20000);

it("sends the basket, retains the decline reason and stops recommending the declined offer", async () => {
  const id = await ask("basket");
  const reply = { status: "declined", reason: "Kapasite yetersiz" };
  expect((await answer(id, { ...reply, reason: "" })).status).toBe(400);
  expect(await read(answer(id, reply))).toMatchObject(reply);
  const data = await mine();
  expect(data.requests[0]).toMatchObject({ id, ...reply });
  expect((await inbox()).requests[0]).toMatchObject({ id, ...reply });
  const html = buyerPage(data);
  expect(html).toContain(reply.reason);
  expect(buyerPage({ ...data, requests: [data.requests[0]] })).not.toContain("Siparişi ver");
  expect((await order(id)).status).toBe(400);
  expect((await followFirstRequest(html)).request).toMatchObject({ ...need, excludeSupplierId: supplierId });
  expect((await risk()).reason).toContain(reply.reason);
  const { candidate, recommendation } = await plan();
  expect(candidate.availability).toMatchObject({ status: "insufficient", availableQty: 0 });
  expect(candidate.facts.join(" ")).toContain("reddetti");
  expect(candidate.facts.join(" ")).not.toContain("sevkini onayladı");
  expect(recommendation.candidates[0].supplierId).not.toBe(supplierId);
  expect(JSON.stringify(await mine(otherBuyer))).not.toContain(reply.reason);
}, 20000);

it("shows a partial answer and searches for the missing quantity", async () => {
  const id = await ask("basket");
  const partial = { ...full, confirmedQty: 1250, confirmedDispatchDate: "2026-12-22" };
  await read(answer(id, partial));
  const data = await mine();
  expect(data.requests[0]).toMatchObject({ id, ...partial });
  const { candidate, recommendation } = await plan();
  expect(candidate.availability).toMatchObject({ status: "insufficient", availableQty: 1250 });
  expect(matchingPlans(recommendation, today)).not.toContain(candidate);
  expect(candidate.facts.join(" ")).toContain("1.250 koli");
  expect((await risk()).reason).toContain("1.250 koli");
  const html = buyerPage(data);
  expect(html).toContain("Kısmen onaylandı");
  expect(html).toContain("1.250 koli · 17,40 TL/koli · toplam 21.750 TL · sevk 22 Ara 2026");
  const remaining = await followFirstRequest(html);
  expect(remaining.request).toMatchObject({ ...need, qty: 750, excludeSupplierId: supplierId });
  expect(remaining.candidates.some(c => c.supplierId === supplierId)).toBe(false);
  expect(html).toContain("Siparişi ver");
  const { orderId } = await read<{ orderId: string }>(order(id));
  expect((await snapshot()).orders.find(o => o.id === orderId)).toMatchObject({
    qty: 1250, unitPriceTry: 17.4, promisedDispatchDate: "2026-12-22", promisedDeliveryDate: "2026-12-23",
  });
  const partialRisk = await risk();
  expect(partialRisk.reason).toContain("Alternatif sipariş verildi: İnegöl Ambalaj, 1.250 koli");
  expect(partialRisk.planOrders).toMatchObject([{ orderId, qty: 1250, expectedArrival: "2026-12-23" }]);
  expect(buyerPage(await mine())).toContain("Kalan 750 koli için ara");
}, 20000);

it("answers a 24 December request without replacing the 23 December reply", async () => {
  const earlier = await read<{ id: string }>(create(api(path, buyer, { ...need, supplierId })));
  await read(answer(earlier.id, full));
  const later = { ...need, supplierId, qty: 1500, neededBy: "2026-12-24" };
  const { id } = await read<{ id: string }>(create(api(path, buyer, later)));
  const incoming = await inbox();
  expect(incoming.requests.find(r => r.id === id)).toMatchObject({ ...later, status: "pending" });
  expect(supplierPages(incoming).requests).toContain('value="1500"');
  const before = (await plan()).candidate;
  const reply = { ...full, confirmedQty: 1500, confirmedDispatchDate: "2026-12-23" };
  await read(answer(id, reply));
  expect((await mine()).requests.find(r => r.id === id)).toMatchObject(reply);
  const after = await inbox();
  expect(supplierPages(after).home).toContain("Yeni talep yok");
  expect(supplierPages(after).requests).toContain("1.500 koli, sevk 23 Ara 2026");
  expect(buyerPage(await mine())).toContain("1.500 koli · 17,40 TL/koli · toplam 26.100 TL · sevk 23 Ara 2026");
  const { candidate } = await plan({ ...hero, qty: later.qty, neededBy: later.neededBy });
  expect(candidate.availability).toMatchObject({ status: "confirmed", availableQty: 1500 });
  expect(candidate.facts.join(" ")).toContain("23 Ara 2026 sevkini onayladı");
  expect((await plan()).candidate.availability).toEqual(before.availability);
}, 20000);

it("converts one priced reply exactly once, tracks both parties and scores only the buyer receipt", async () => {
  await resetDataset(buyerScope);
  const before = await companyScore();
  const network = (await inbox()).networkScore.deliveries;
  const id = await ask("immediate");
  expect((await order(id)).status).toBe(400);
  for (const unitPriceTry of [undefined, 0, -1, 1.001]) {
    expect((await answer(id, { ...full, unitPriceTry })).status).toBe(400);
  }
  await read(answer(id, full));
  const pending = await mine();
  const html = buyerPage({ ...pending, requests: [pending.requests[0]] });
  expect(html).toContain("Siparişi ver");
  expect(html).toContain("Beklenen teslim · 22 Ara 2026");
  expect((await risk()).planOrders).toBeUndefined();
  expect((await order(id, supplier)).status).toBe(403);
  expect((await order(id, otherSupplier)).status).toBe(403);
  expect((await order(id, otherBuyer)).status).toBe(404);
  const convert = () => read<{ orderId: string }>(order(id));
  const [first, duplicate] = await Promise.all([convert(), convert()]);
  expect(duplicate).toEqual(first);
  // An independent client can still have the pre-conversion card open.
  const secondClient = api("/api/demo/session", "", { account: "buyer" });
  secondClient.headers.set("x-forwarded-for", "192.0.2.3");
  const secondSession = await demoSession(secondClient);
  expect(secondSession.status).toBe(200);
  expect(await read(order(id, cookies(secondSession)))).toEqual(first);
  const { orderId } = first;
  const converted = await mine();
  const linked = buyerPage({ ...converted, requests: [converted.requests[0]] });
  expect(linked).toContain(`Siparişe dönüştü · Sipariş ${orderId}`);
  expect(linked).toContain(`/deliveries?siparis=${orderId}`);
  expect(linked).not.toContain("Siparişi ver");
  const riskItem = await risk();
  expect(riskItem.reason).toContain("Alternatif sipariş verildi: İnegöl Ambalaj, 2.000 koli");
  expect(riskItem.planOrders).toEqual([{ orderId, supplierName: "İnegöl Ambalaj", qty: 2000, expectedArrival: "2026-12-22" }]);
  expect(riskItem).toMatchObject({ covered: true, expectedDowntimeCostTry: 0 });
  const { risks } = await read<OverviewResponse>(overview(api("/api/overview", buyer)));
  expect(risks.reduce((sum, row) => sum + row.expectedDowntimeCostTry, 0)).toBe(480000);
  expect((await snapshot()).orders.filter(o => o.id === orderId)).toEqual([expect.objectContaining({
    supplierId, companyId: "c1", qty: 2000, unitPriceTry: 17.4, orderDate: today,
    promisedDispatchDate: "2026-12-21", promisedDeliveryDate: "2026-12-22",
  })]);
  expect((await deliveryList(buyer)).rows.find(o => o.orderId === orderId)).toMatchObject({ status: "preparing" });
  const incoming = (await tracking(supplier)).orders.find(o => o.orderId === orderId)!;
  expect(incoming).toMatchObject({ isSample: false, history: [{ stage: "received" }] });
  expect(renderToStaticMarkup(createElement(OrderCard, { order: incoming, readOnly: false, reload: vi.fn() })))
    .toContain("İlerle · Üretimde");
  for (const cookie of [otherSupplier, otherBuyer]) {
    expect((await track(api(trackingPath + "?orderId=" + orderId, cookie))).status).toBe(404);
    expect((await tracking(cookie)).orders.some(o => o.orderId === orderId)).toBe(false);
  }
  expect((await mine(otherBuyer)).requests.some(r => r.id === id)).toBe(false);
  expect((await inbox(otherSupplier)).requests.some(r => r.id === id)).toBe(false);
  const move = (cookie: string, step: number, quantities = {}) =>
    advance(api(trackingPath, cookie, { orderId, from: stages[step - 1], stage: stages[step], ...quantities }, "PATCH"));
  expect((await move(otherSupplier, 1)).status).toBe(404);
  expect((await move(buyer, 1)).status).toBe(403);
  for (let step = 1; step <= 4; step++) {
    const updated = await read<TrackedOrder>(move(supplier, step));
    expect(updated.history.map(h => h.stage)).toEqual(stages.slice(0, step + 1));
    expect((await tracking(buyer)).orders.find(o => o.orderId === orderId)).toEqual(updated);
  }
  expect(await companyScore()).toEqual(before);
  const receipt = { receivedQty: 1990, rejectedQty: 12 };
  expect((await move(otherBuyer, 5, receipt)).status).toBe(404);
  expect((await move(supplier, 5, receipt)).status).toBe(403);
  for (const invalid of [{}, { receivedQty: 0 }, { receivedQty: 1, rejectedQty: 2 }, { ...receipt, rejectedQty: -1 }]) {
    expect((await move(buyer, 5, invalid)).status).toBe(400);
  }
  expect(await read(move(buyer, 5, receipt))).toMatchObject({ deliveryDate: today });
  expect((await move(buyer, 5, receipt)).status).toBe(400);
  expect((await snapshot()).deliveries.find(d => d.orderId === orderId)).toMatchObject({
    dispatchDate: today, deliveryDate: today, acceptedQty: 1990, rejectedQty: 12,
  });
  expect((await deliveryList(buyer)).rows.find(o => o.orderId === orderId))
    .toMatchObject({ quantityIssue: true, rejectedQty: 12, status: "delivered" });
  expect((await deliveryList(otherBuyer)).rows.some(o => o.orderId === orderId)).toBe(false);
  expect((await tracking(supplier)).orders.some(o => o.orderId === orderId)).toBe(false);
  expect((await companyScore()).deliveries).toBe(before.deliveries + 1);
  const after = await inbox();
  expect(after.networkScore.deliveries).toBe(network + 1);
  expect(after.scoreBasis.some(row => row.orderId === orderId)).toBe(true);
}, 60000);

it("walks both example accounts from the box risk through receipt, dispute, impact and scores", async () => {
  await resetDataset(buyerScope);
  const feed = async (cookie: string) =>
    (await read<NotificationFeed>(notifications(api("/api/notifications", cookie)))).items.filter(item => !item.historical);
  const results = () => read<Impact>(impact(api("/api/impact", buyer)));
  const deliveriesFor = async (filter: Parameters<typeof selectDeliveries>[1]) =>
    selectDeliveries((await deliveryList(buyer)).rows, filter, "");
  const { counts } = await deliveriesFor("all");
  const before = await results();
  expect(before.avoidedTry).toBe(1008000);
  const id = await ask("immediate");
  expect((await feed(supplier))[0]).toMatchObject({ id: "request:" + id });
  await read(answer(id, full));
  expect((await feed(buyer))[0]).toMatchObject({ id: "confirmed:" + id });
  const confirmed = await results();
  expect(confirmed.avoidedTry).toBe(2448000);
  expect(confirmed.recent[0]).toMatchObject({ id, confirmedQty: 2000, avoidedTry: 1440000 });
  const { orderId } = await read<{ orderId: string }>(order(id));
  const preparing = await deliveriesFor("preparing");
  expect(preparing.counts).toEqual({ ...counts, all: counts.all + 1, preparing: counts.preparing + 1 });
  expect(preparing.rows.some(row => row.orderId === orderId)).toBe(true);
  const href = "/tedarikci/siparisler?siparis=" + orderId;
  expect((await feed(supplier))[0]).toMatchObject({
    kind: "order", href, text: "Nilüfer Tekstil A.Ş. sipariş verdi: 2.000 koli", time: "az önce",
  });
  const note = "plaka 16 ABC 123";
  for (let step = 1; step <= 4; step++) {
    await read(advance(api(trackingPath, supplier, {
      orderId, from: stages[step - 1], stage: stages[step], note: step === 4 ? note : undefined,
    }, "PATCH")));
  }
  const dispatched = await deliveriesFor("in-transit");
  expect(dispatched.counts).toEqual({ ...counts, all: counts.all + 1, "in-transit": counts["in-transit"] + 1 });
  expect(dispatched.rows.find(row => row.orderId === orderId)?.dispatchDate).toBe(today);
  const updates = (await feed(buyer)).filter(item => item.kind === "stage");
  expect(updates.map(item => item.text)).toEqual([
    "İnegöl Ambalaj: Yolda · plaka 16 ABC 123", "İnegöl Ambalaj: Paketlendi",
    "İnegöl Ambalaj: Kalite kontrolde", "İnegöl Ambalaj: Üretimde",
  ]);
  expect(new Set(updates.map(item => item.id)).size).toBe(4);
  expect(updates.every(item => item.href === "/deliveries?siparis=" + orderId)).toBe(true);
  expect((await feed(supplier)).some(item => item.kind === "stage")).toBe(false);
  await read(advance(api(trackingPath, buyer, {
    orderId, from: "dispatched", stage: "delivered", receivedQty: 2000,
  }, "PATCH")));
  expect((await feed(supplier))[0]).toMatchObject({ kind: "receipt", href, text: expect.stringContaining("teslim alındı") });
  const delivered = await deliveriesFor("delivered");
  expect(delivered.counts).toEqual({ ...counts, all: counts.all + 1, delivered: counts.delivered + 1 });
  expect(delivered.rows.find(row => row.orderId === orderId)?.deliveryDate).toBe(today);
  expect((await feed(buyer)).some(item => item.kind === "order" || item.kind === "receipt")).toBe(false);
  for (const cookie of [otherBuyer, otherSupplier]) {
    const unrelated = JSON.stringify(await feed(cookie));
    expect(unrelated).not.toContain(orderId);
    expect(unrelated).not.toContain(note);
  }
  expect((await companyScore()).deliveries).toBe(26);
  expect((await inbox()).networkScore).toMatchObject({ score: 96, distinctBuyers: 3, deliveries: 42 });

  const { id: disputeId } = await read<{ id: string }>(openDispute(api("/api/disputes", supplier, {
    orderId: "po-65", text: "Teslim tarihini kontrol eder misiniz?",
  })));
  expect((await feed(buyer))[0]).toMatchObject({ id: "opened:" + disputeId });
  await read(decide(api("/api/disputes/" + disputeId, buyer, { status: "accepted" }, "PATCH"),
    { params: Promise.resolve({ id: disputeId }) }));
  expect((await feed(supplier))[0]).toMatchObject({ id: "accepted:" + disputeId });
  expect(await results()).toMatchObject({
    sent: before.sent + 1, confirmed: before.confirmed + 1, avoidedTry: confirmed.avoidedTry, corrected: before.corrected + 1,
  });
  expect(await companyScore()).toMatchObject({ deliveries: 25, score: 97 });
  const after = await inbox();
  expect(after.networkScore).toMatchObject({ deliveries: 41, score: 97 });
  expect(after.scoreBasis.find(r => r.orderId === "po-65")?.dispute?.status).toBe("accepted");
  expect(after.scoreBasis.find(r => r.orderId === orderId)?.deliveryDate).toBe(today);
}, 60000);
