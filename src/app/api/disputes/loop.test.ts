import { createElement } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { GET as portal } from "@/app/api/portal/route";
import { GET as suppliers } from "@/app/api/suppliers/route";
import { GET as supplier } from "@/app/api/suppliers/[id]/route";
import { Disputes } from "@/features/portal/Disputes";
import { Score, ScoreBasis } from "@/features/portal/Score";
import { SupplierHome } from "@/features/supplier-home/SupplierHome";
import { DisputeReview } from "@/features/suppliers/DisputeReview";
import { SupplierCard } from "@/features/suppliers/SupplierCard";
import type { PortalResponse, SupplierDetailResponse, SuppliersResponse } from "@/lib/api-types";
import { eachlabsAvailable, jsonWithEachlabs } from "@/server/ai/eachlabs";
import { resetDataset } from "@/server/store";
import { api, buyer, login, setupTestDatabase } from "@/server/test-db";
import { POST as improve } from "./improve/route";
import { POST as create } from "./route";
import { PATCH as decide } from "./[id]/route";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/server/ai/claude", () => ({ anthropicAvailable: async () => false }));
vi.mock("@/server/ai/eachlabs", () => ({
  eachlabsAvailable: vi.fn(() => false), jsonWithEachlabs: vi.fn(),
}));

setupTestDatabase();
const supplierId = "s-inegol-ambalaj";
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const reload = () => {};
let nilufer: string, inegol: string, other: string;

beforeAll(async () => {
  nilufer = await login("buyer");
  inegol = await login(supplierId);
  other = await login("c2");
});
beforeEach(async () => { await resetDataset(buyer); });

async function read<T>(response: Response): Promise<T> {
  expect(response.status).toBe(200);
  return response.json();
}
async function mine() {
  return read<PortalResponse>(await portal(api("/api/portal", inegol)));
}
async function detail(cookie = nilufer) {
  return read<SupplierDetailResponse>(await supplier(api("/api/suppliers/" + supplierId, cookie), context(supplierId)));
}
async function listing(cookie = nilufer) {
  const { items } = await read<SuppliersResponse>(await suppliers(api("/api/suppliers", cookie)));
  return items.find(item => item.id === supplierId)!;
}
function submit(orderId: string, text: string) {
  return create(api("/api/disputes", inegol, { orderId, text }));
}
function patch(id: string, status: string, reason?: string, cookie = nilufer) {
  return decide(api("/api/disputes/" + id, cookie, { status, reason }, "PATCH"), context(id));
}
function history({ disputes }: PortalResponse) {
  return render(createElement(Disputes, { disputes, basisHref: "/tedarikci/puan#dayanak" }));
}
function basis({ scoreBasis, networkScore }: PortalResponse) {
  return render(createElement(ScoreBasis, { scoreBasis, deliveries: networkScore.deliveries, reload }));
}
function review({ disputes }: SupplierDetailResponse) {
  return render(createElement(DisputeReview, { disputes, reload }));
}

it("improves the late delivery draft with the template and a mocked provider", async () => {
  const draft = { orderId: "po-65", text: "Teslimi 19 Kasım’da yaptık." };
  const rewrite = () => improve(api("/api/disputes/improve", inegol, draft));
  const fallback = await read<{ text: string; aiUsed: boolean }>(await rewrite());
  expect(fallback.aiUsed).toBe(false);
  expect(fallback.text).toContain("1 gün gecikme");
  expect(fallback.text).toContain(draft.text);
  expect(fallback.text).not.toContain("po-65");
  const text = "Sipariş 65 için teslim tarihini 19 Kasım olarak kontrol eder misiniz?";
  vi.mocked(eachlabsAvailable).mockReturnValueOnce(true);
  vi.mocked(jsonWithEachlabs).mockResolvedValueOnce({ text });
  expect(await read(await rewrite())).toEqual({ text, aiUsed: true });
  const prompt = vi.mocked(jsonWithEachlabs).mock.calls[0][0].user;
  expect(prompt).toContain(draft.text);
  expect(prompt).not.toMatch(/po-65|İnegöl|Nilüfer/);
});

it("shows the open record to both parties, then removes it from both scores on acceptance", async () => {
  const orderId = "po-65";
  const text = "Teslimi 19 Kasım’da yaptık. İrsaliyeyi kontrol eder misiniz?";
  const before = await mine();
  expect(before.scoreBasis.find(row => row.orderId === orderId)).toMatchObject({
    companyName: "Nilüfer Metal Parça A.Ş.", lateDays: 1, dispute: null,
  });
  expect(before.networkScore).toMatchObject({ score: 96, deliveries: 41 });
  expect((await detail()).companyScore).toMatchObject({ score: 95, deliveries: 25 });
  const { id } = await read<{ id: string }>(await submit(orderId, text));
  const open = await mine();
  expect(open.disputes).toContainEqual(expect.objectContaining({ id, orderId, status: "open", text }));
  expect(history(open)).toContain("Açık");
  expect(basis(open)).toContain("İtiraz açık");
  const home = render(createElement(SupplierHome, { portal: open, link: path => path }));
  expect(home.match(/<a [^>]*href="\/tedarikci\/itirazlar".*?<\/a>/)?.[0]).toContain(">1</span>");
  const item = await listing();
  expect(item.openDisputes).toBe(1);
  const card = render(createElement(SupplierCard, { supplier: item }));
  expect(card).toContain("1 açık itiraz");
  expect(card).toContain("/suppliers/s-inegol-ambalaj#itirazlar");
  const page = review(await detail());
  for (const label of ["Sipariş 65", "1 gün", text, "Kabul et", "Reddet", "Ret gerekçesi"]) expect(page).toContain(label);
  expect((await patch(id, "accepted")).status).toBe(200);
  const accepted = await mine();
  expect(history(accepted)).toContain("Kabul edildi");
  expect(basis(accepted)).toContain("Kabul edildi · puandan çıktı");
  expect(accepted.networkScore).toMatchObject({ score: 97, deliveries: 40 });
  expect(render(createElement(Score, { score: accepted.networkScore }))).toContain("40 teslimat");
  for (const view of [await detail(), await listing()]) {
    expect(view.companyScore).toMatchObject({ score: 97, deliveries: 24 });
    expect(view.networkScore).toEqual(accepted.networkScore);
  }
  expect((await listing()).openDisputes).toBe(0);
  const list = await read<SuppliersResponse>(await suppliers(api("/api/suppliers", nilufer)));
  expect(list.items.find(item => item.id === "s-gebze-oluklu")?.openDisputes).toBe(1);
  expect((await patch(id, "rejected")).status).toBe(400);
  expect((await patch(id, "open")).status).toBe(400);
});

it("keeps older delivery facts and the rejection reason visible without changing scores", async () => {
  const before = await detail();
  const text = "Ret miktarı yanlış girilmiş.";
  const { id } = await read<{ id: string }>(await submit("po-42", text));
  expect(review(await detail())).toContain("25 Ara 2025");
  const reason = "Teslim tutanağında 10 koli ret var.";
  expect((await patch(id, "rejected", reason)).status).toBe(200);
  const after = await detail();
  expect(after.companyScore).toEqual(before.companyScore);
  expect(after.networkScore).toEqual(before.networkScore);
  expect(review(after)).toContain(reason);
  const result = await mine();
  expect(result.networkScore).toEqual(before.networkScore);
  expect(result.disputes).toContainEqual(expect.objectContaining({ id, status: "rejected", text, reason }));
  expect(history(result)).toContain("Reddedildi");
  expect(history(result)).toContain(reason);
  expect(basis(result)).toContain("Reddedildi");
  expect((await listing()).openDisputes).toBe(0);
  expect((await detail(other)).disputes).toEqual([]);
  const retry = await read<{ id: string }>(await submit("po-42", "Yeni tutanağı kontrol eder misiniz?"));
  expect((await mine()).scoreBasis.find(row => row.orderId === "po-42")?.dispute).toEqual({
    id: retry.id, status: "open",
  });
  expect((await listing()).openDisputes).toBe(1);
});

it("blocks unrelated records, identities and decisions, including a different signed-in buyer", async () => {
  const text = "Teslim tarihi yanlış.";
  for (const orderId of ["po-1", "po-476"]) {
    expect((await submit(orderId, text)).status).toBe(404);
    expect((await improve(api("/api/disputes/improve", inegol, { orderId, text }))).status).toBe(404);
  }
  expect((await create(api("/api/disputes", inegol, {
    orderId: "po-1", supplierId: "s-marmara-koli", text,
  }))).status).toBe(403);
  const { id } = await read<{ id: string }>(await submit("po-65", text));
  expect((await detail(other)).disputes).toEqual([]);
  expect((await listing(other)).openDisputes).toBe(0);
  expect((await patch(id, "accepted", undefined, other)).status).toBe(404);
  expect((await patch(id, "rejected", undefined, inegol)).status).toBe(403);
  expect((await detail()).disputes[0]).toMatchObject({ id, status: "open" });
  expect((await patch(id, "accepted")).status).toBe(200);
  expect((await detail(other)).disputes).toEqual([]);
});
