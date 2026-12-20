import { beforeEach, describe, expect, it, vi } from "vitest";
import { database } from "../db/client";
import { aiUsage } from "../db/schema";
import { setupTestDatabase } from "../test-db";
import { ANTHROPIC_MODEL, EACHLABS_MODEL, canSpend, recordUsage, spentUsd } from "./usage";

setupTestDatabase();

beforeEach(async () => {
  await (await database()).delete(aiUsage);
});

const charge = (input: number, userId?: string) =>
  recordUsage("parse", ANTHROPIC_MODEL, { input_tokens: input, output_tokens: 0 }, userId);

describe("shared AI spending", () => {
  it("records token classes and returns the price for each model", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const tokens = {
        input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 500, cache_creation_input_tokens: 200,
      };
      const usd = await recordUsage("chat", ANTHROPIC_MODEL, tokens, "first");
      expect(usd).toBeCloseTo(0.00018, 10);
      expect(log).toHaveBeenCalledWith("[ai] chat claude-haiku-5-5 0.00018000");
      expect(await (await database()).select().from(aiUsage)).toEqual([expect.objectContaining({
        userId: "first", purpose: "chat", model: ANTHROPIC_MODEL, inputTokens: 1000, outputTokens: 100,
        cacheReadTokens: 500, cacheWriteTokens: 200, usd,
      })]);
      const opus = await recordUsage("parse", EACHLABS_MODEL, tokens);
      expect(opus).toBeCloseTo(0.0072 * 1.055, 10);
      expect(await spentUsd()).toBeCloseTo(usd + opus, 10);
    } finally {
      log.mockRestore();
    }
  });

  it("allows calls below both caps and blocks only the user at $0.10", async () => {
    expect(await canSpend("first")).toBe(true);
    await charge(999_999, "first");
    expect(await canSpend("first")).toBe(true);
    await charge(1, "first");
    expect(await canSpend("first")).toBe(false);
    expect(await canSpend("second")).toBe(true);
    expect(await canSpend()).toBe(true);
  });

  it("counts anonymous calls only toward the deployment cap and stops everyone at $1.50", async () => {
    await charge(14_999_999);
    expect(await canSpend()).toBe(true);
    expect(await canSpend("first")).toBe(true);
    await charge(1, "first");
    expect(await spentUsd()).toBe(1.5);
    expect(await canSpend("second")).toBe(false);
    expect(await canSpend()).toBe(false);
  });
});
