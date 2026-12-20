import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as chat } from "@/app/api/chat/route";
import { POST as recommend } from "@/app/api/recommend/route";
import { POST as dispute } from "@/app/api/disputes/improve/route";
import { database } from "../db/client";
import { aiUsage } from "../db/schema";
import { api, buyer, login, scopeFor, setupTestDatabase, snapshot } from "../test-db";
import { chatWithClaude } from "./chat";
import { parseWithClaude, rationaleWithClaude } from "./claude";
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
  vi.resetAllMocks();
});

function checkRequest(request: Record<string, unknown>) {
  expect(request).toMatchObject({
    model: "claude-haiku-5-5", max_tokens: 4000, output_config: { effort: "low" },
  });
  for (const key of ["betas", "fallbacks", "temperature", "top_p", "top_k", "thinking"]) {
    expect(request).not.toHaveProperty(key);
  }
  expect((request.messages as { role: string }[]).at(-1)?.role).toBe("user");
}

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
