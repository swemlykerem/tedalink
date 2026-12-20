import { setupTestDatabase } from "../test-db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { parseWithClaude, rationaleWithClaude } from "./claude";
import { EACHLABS_MODEL, EACHLABS_URL, extractJsonObject, jsonWithEachlabs, safetyIdentifier } from "./eachlabs";
import { spentUsd } from "./usage";

const schema = z.object({ rationale: z.string() });

function reply(content: string, status = 200, usage: unknown = { prompt_tokens: 1000, completion_tokens: 100 }) {
  return new Response(
    JSON.stringify(status === 200 ? { choices: [{ message: { content } }], usage } : { error: { code: content } }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

const call = () =>
  jsonWithEachlabs({ purpose: "test", system: "sys", user: "facts", jsonShape: '{"rationale": string}', schema, endUser: "c-1" });

setupTestDatabase();

beforeEach(() => {
  process.env.EACHLABS_API_KEY = "test-key";
  delete process.env.ANTHROPIC_API_KEY;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.EACHLABS_API_KEY;
});

describe("jsonWithEachlabs", () => {
  it("sends Claude Opus 5.5 with a safety identifier and no temperature, and parses the JSON", async () => {
    const fetchMock = vi.fn(async () => reply('{"rationale":"T1 firmasını seç."}'));
    vi.stubGlobal("fetch", fetchMock);
    await expect(call()).resolves.toEqual({ rationale: "T1 firmasını seç." });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(EACHLABS_URL);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe(EACHLABS_MODEL);
    expect(body.safety_identifier).toBe(safetyIdentifier("c-1"));
    expect(body.safety_identifier).not.toContain("c-1");
    expect(body).not.toHaveProperty("temperature");
    expect(body.messages[0]).toMatchObject({ role: "system" });
    expect(body.messages[1]).toEqual({ role: "user", content: "facts" });
  });

  it("logs the cost with the EachLabs fee", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply('{"rationale":"x"}')));
    const before = await spentUsd();
    await call();
    // (1000 * 4 + 100 * 20) / 1e6 * 1.055
    expect(await spentUsd() - before).toBeCloseTo(0.00633, 6);
  });

  it("reads JSON wrapped in prose or a code fence", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply('İşte:\n```json\n{"rationale":"a {b}"}\n```')));
    await expect(call()).resolves.toEqual({ rationale: "a {b}" });
  });

  it("returns null when the reply is not the expected JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply("Üzgünüm, yardımcı olamam.")));
    await expect(call()).resolves.toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => reply('{"other":1}')));
    await expect(call()).resolves.toBeNull();
  });

  it.each([401, 402, 429, 500])("returns null on HTTP %i", async (status) => {
    vi.stubGlobal("fetch", vi.fn(async () => reply("ERR", status)));
    await expect(call()).resolves.toBeNull();
  });

  it("returns null on a timeout or a network error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new DOMException("timed out", "TimeoutError"); }));
    await expect(call()).resolves.toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    await expect(call()).resolves.toBeNull();
  });

  it("does not call out without a key", async () => {
    delete process.env.EACHLABS_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(call()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Claude jobs through EachLabs", () => {
  it("reads a sentence and explains a recommendation", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      reply('{"materialId":"m-koli","materialText":"koli","qty":2000,"neededBy":"2026-12-23"}')));
    await expect(
      parseWithClaude("2 bin koli", [{ id: "m-koli", name: "Koli", unit: "adet" } as never], "2026-12-20"),
    ).resolves.toEqual({ materialId: "m-koli", materialText: "koli", qty: 2000, neededBy: "2026-12-23" });

    vi.stubGlobal("fetch", vi.fn(async () => reply('{"rationale":"  T1 firmasını seç.  "}')));
    await expect(rationaleWithClaude("facts")).resolves.toBe("T1 firmasını seç.");
  });
});

describe("helpers", () => {
  it("extracts the first balanced object", () => {
    expect(extractJsonObject('x {"a":"}"} y {"b":2}')).toEqual({ a: "}" });
    expect(extractJsonObject("no json")).toBeNull();
    expect(extractJsonObject("{broken")).toBeNull();
  });

  it("hashes the end user into a stable id", () => {
    expect(safetyIdentifier("c-1")).toBe(safetyIdentifier("c-1"));
    expect(safetyIdentifier("c-1")).not.toBe(safetyIdentifier("c-2"));
    expect(safetyIdentifier("c-1")).toMatch(/^[0-9a-f]{32}$/);
  });
});
