import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as chat } from "@/app/api/chat/route";
import { POST as recommend } from "@/app/api/recommend/route";
import { POST as dispute } from "@/app/api/disputes/improve/route";
import { database } from "../db/client";
import { aiUsage, materials } from "../db/schema";
import { buildRecommendation, recommend as recommendPlan } from "../recommend";
import { api, buyer, login, scopeFor, setupTestDatabase, snapshot } from "../test-db";
import { chatWithClaude } from "./chat";
import { parseWithClaude, rationaleWithClaude } from "./claude";
import { explainRecommendation, templateRationale } from "./index";
import { formatTryTr } from "./text";
import { ANTHROPIC_MODEL, recordUsage } from "./usage";

const { parse, toolRunner } = vi.hoisted(() => ({ parse: vi.fn(), toolRunner: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class { beta = { messages: { parse, toolRunner } }; },
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
setupTestDatabase();

const usage = { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 3, cache_creation_input_tokens: 4 };
const input = { role: "buyer", supplierId: "", turns: [{ role: "user", text: "Siparişler" }] } as const;
const reply = {
  usage, stop_reason: "end_turn",
  content: [{ type: "thinking", thinking: "ignored" }, { type: "text", text: "Yanıt" }],
};

beforeEach(async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "mock");
  vi.stubEnv("EACHLABS_API_KEY", undefined);
  await (await database()).delete(aiUsage);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

function checkRequest(request: Record<string, unknown>) {
  expect(request.system).toContain("Never write 'B planı'; say 'alternatif' or 'alternatif tedarikçi'.");
  expect(request).toMatchObject({
    model: "claude-haiku-5-5", max_tokens: 4000, output_config: { effort: "low" },
  });
  for (const key of ["betas", "fallbacks", "temperature", "top_p", "top_k", "thinking"]) {
    expect(request).not.toHaveProperty(key);
  }
  expect((request.messages as { role: string }[]).at(-1)?.role).toBe("user");
}

describe("Plan B explanations from Claude", () => {
  async function boxPlan() {
    return buildRecommendation(await snapshot(), {
      materialId: "m-koli", qty: 2000, neededBy: "2026-12-23",
      excludeSupplierId: "s-marmara-koli", includeNetwork: true,
    });
  }

  it.each([
    "Siz T1 firmasını seçin.",
    "SİZİN için en uygun firma T1.",
    "T1 firmasını seçmenizi öneririm.",
    "T1 firmasını öneririz.",
    "T1 için 2000 birim uygun.",
    "T1 uygun. B PLANIYLA teslimat zamanında yapılabilir.",
    "T1 uygun. Teslim olasılığı %93. Siz karar verin.",
  ])("falls back and logs only a tone warning for %s", async rationale => {
    const plan = await boxPlan();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    parse.mockResolvedValueOnce({ usage, parsed_output: { rationale } });
    expect(await explainRecommendation(plan, buyer.today)).toEqual({
      aiUsed: false, rationale: templateRationale(plan, buyer.today),
    });
    expect(warn.mock.calls).toEqual([["[ai] rationale rejected: tone"]]);
  });

  it("sends display-ready facts and keeps a good answer with the names restored", async () => {
    const plan = await boxPlan();
    const rationale = "T1 firmasını öneririm, zamanında teslim olasılığı %93. MEVCUT için duruş maliyeti 1.440.000 TL.";
    parse.mockResolvedValueOnce({ usage, parsed_output: { rationale } });
    expect(await explainRecommendation(plan, buyer.today)).toEqual({
      aiUsed: true,
      rationale: rationale.replace("T1", plan.candidates[0].supplierName).replace("MEVCUT", plan.baseline!.supplierName),
    });
    const facts = parse.mock.calls[0][0].messages[0].content;
    expect(facts).toContain("2.000 koli");
    expect(facts).toContain(formatTryTr(plan.candidates[0].expectedTotalCostTry!));
    expect(facts).not.toMatch(/2000|birim/);
  });

  it("uses the stored unit outside the demo catalogue and allows words ending in siz", async () => {
    const plan = await boxPlan();
    const material = (await snapshot()).materials.find(m => m.id === plan.request.materialId)!;
    plan.request.materialId = "m-imported-roll";
    await (await database()).insert(materials).values({
      ...material, id: plan.request.materialId, name: "Ambalaj filmi", unit: "rulo", companyId: buyer.companyId,
    });
    parse.mockResolvedValueOnce({ usage, parsed_output: { rationale: "T1 uygun, diğer teslim tarihleri belirsiz." } });
    expect((await explainRecommendation(plan, buyer.today)).aiUsed).toBe(true);
    expect(parse.mock.calls[0][0].messages[0].content).toContain("2.000 rulo");
  });

  it.each([1, 2, 4])("keeps up to two sentences from a %i-sentence answer", async count => {
    const plan = await boxPlan();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sentences = ["T1 firmasını öneririm.", "Teslim olasılığı %93.", "Nakliye 1.800 TL.", "Hemen sor."];
    const rationale = sentences.slice(0, count).join(" ");
    parse.mockResolvedValueOnce({ usage, parsed_output: { rationale } });
    const result = await recommendPlan(await snapshot(), plan.request);
    const kept = sentences.slice(0, Math.min(count, 2)).join(" ").replace("T1", plan.candidates[0].supplierName);
    expect(result.recommendation).toMatchObject({ aiUsed: true, rationale: kept + " Duruş maliyetleri tahminidir." });
    expect(parse.mock.calls[0][0].system).toContain("en fazla 2 cümle");
    expect(warn.mock.calls).toEqual(count > 2 ? [["[ai] rationale trimmed"]] : []);
  });
});

describe("direct Claude requests", () => {
  it("bills the session user for structured outputs and chat, including cached tokens", async () => {
    const cookie = await login("buyer");
    const parsed = { materialId: "m-koli", materialText: "koli", qty: 2000, neededBy: "2026-12-23" };
    parse.mockResolvedValueOnce({ usage, parsed_output: parsed })
      .mockResolvedValueOnce({ usage, parsed_output: { rationale: "T1 firmasını seç." } })
      .mockResolvedValueOnce({ usage, parsed_output: { text: "Teslimi kontrol edin." } });
    const result = await recommend(api("/api/recommend", cookie, { text: "koli", userId: "ignored" }));
    expect(await result.json()).toMatchObject({ parseAiUsed: true, recommendation: { aiUsed: true } });

    const supplierId = "s-inegol-ambalaj";
    const orderId = (await snapshot()).orders.find(o => o.supplierId === supplierId)!.id;
    const improved = await dispute(api("/api/disputes/improve", await login(supplierId), { orderId, text: "Ret" }));
    expect(await improved.json()).toMatchObject({ aiUsed: true });
    expect(parse).toHaveBeenCalledTimes(3);
    for (const [request] of parse.mock.calls) {
      checkRequest(request);
      expect(request.output_config.format.type).toBe("json_schema");
    }

    toolRunner.mockReturnValueOnce([reply]);
    const answer = await chat(api("/api/chat", cookie, { role: input.role, turns: input.turns }));
    expect(await answer.json()).toEqual({ aiUsed: true, reply: "Yanıt" });
    const request = toolRunner.mock.calls[0][0];
    checkRequest(request);
    expect(request.tool_choice).toEqual({ type: "auto" });
    expect(request.tools.length).toBeGreaterThan(0);

    const rows = await (await database()).select().from(aiUsage).orderBy(aiUsage.id);
    expect(rows.map(row => [row.purpose, row.userId])).toEqual([
      ["parse", buyer.userId], ["rationale", buyer.userId],
      ["dispute", scopeFor(supplierId).userId], ["chat", buyer.userId],
    ]);
    for (const row of rows) expect(row).toMatchObject({ cacheReadTokens: 3, cacheWriteTokens: 4 });
  });

  it("uses the rule-based chat reply when the model uses the retired name", async () => {
    toolRunner.mockReturnValueOnce([{ ...reply, content: [{ type: "text", text: "B planını gör." }] }]);
    const response = await chat(api("/api/chat", await login("buyer"), { role: input.role, turns: input.turns }));
    const body = await response.json();
    expect(body).toMatchObject({ aiUsed: false, reply: expect.stringContaining("[Alternatif bul](/assistant?") });
    expect(body.reply).not.toMatch(/b plan/i);
  });

  it("falls back for refusals, missing output or a trailing assistant message", async () => {
    parse.mockResolvedValueOnce({ usage, stop_reason: "refusal", parsed_output: { qty: 5 } })
      .mockResolvedValueOnce({ usage, parsed_output: null });
    expect(await parseWithClaude("koli", [], "2026-12-20")).toBeNull();
    expect(await rationaleWithClaude("facts")).toBeNull();
    const data = await snapshot();
    expect(await chatWithClaude(data, { ...input, turns: [{ role: "assistant", text: "x" }] })).toBeNull();
    expect(toolRunner).not.toHaveBeenCalled();
    toolRunner.mockReturnValueOnce([{ ...reply, stop_reason: "refusal" }]);
    expect(await chatWithClaude(data, { ...input, turns: [...input.turns] })).toBeNull();
  });

  it("stops the tool runner at the user cap and skips subsequent calls", async () => {
    await recordUsage("parse", ANTHROPIC_MODEL, { input_tokens: 999_900, output_tokens: 0 }, buyer.userId);
    const next = vi.fn();
    toolRunner.mockImplementationOnce(async function* () {
      yield { ...reply, stop_reason: "tool_use" };
      next();
      yield reply;
    });
    expect(await chatWithClaude(await snapshot(), { ...input, turns: [...input.turns] }, buyer.userId)).toBeNull();
    expect(toolRunner).toHaveBeenCalledOnce();
    expect(next).not.toHaveBeenCalled();
    expect(await rationaleWithClaude("facts", buyer.userId)).toBeNull();
    expect(parse).not.toHaveBeenCalled();
  });
});
