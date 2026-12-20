import { sql } from "drizzle-orm";
import { database } from "../db/client";
import { aiUsage } from "../db/schema";

export const SPEND_CAP_USD = 1.5;
export const USER_CAP_USD = 0.1;
export const ANTHROPIC_MODEL = "claude-haiku-5-5";
export const EACHLABS_MODEL = "anthropic/claude-opus-5.5";

// USD per million tokens, before the reseller fee.
const prices = {
  [ANTHROPIC_MODEL]: { input: 0.1, output: 0.5, read: 0.01, write: 0.125, fee: 1 },
  [EACHLABS_MODEL]: { input: 4, output: 20, read: 0.4, write: 5, fee: 1.055 },
};

async function totals(userId?: string) {
  // Sum as decimal so small charges add up at the exact cap.
  const amount = sql`sum(${aiUsage.usd}::numeric)`;
  const [row] = await (await database()).select({
    total: sql`coalesce(${amount}, 0)`.mapWith(Number),
    user: sql`coalesce(${amount} filter (where ${aiUsage.userId} = ${userId ?? null}), 0)`.mapWith(Number),
  }).from(aiUsage);
  return row;
}

export async function spentUsd(): Promise<number> {
  return (await totals()).total;
}

export async function canSpend(userId?: string): Promise<boolean> {
  try {
    const { total, user } = await totals(userId);
    return total < SPEND_CAP_USD && user < USER_CAP_USD;
  } catch {
    // Never authorize a provider call when the shared ledger is unavailable.
    return false;
  }
}

type Tokens = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

export async function recordUsage(
  purpose: string, model: keyof typeof prices, tokens: Tokens, userId?: string,
): Promise<number> {
  const inputTokens = tokens.input_tokens;
  const outputTokens = tokens.output_tokens;
  const cacheReadTokens = tokens.cache_read_input_tokens ?? 0;
  const cacheWriteTokens = tokens.cache_creation_input_tokens ?? 0;
  const price = prices[model];
  const usd = price.fee * (
    inputTokens * price.input + outputTokens * price.output +
    cacheReadTokens * price.read + cacheWriteTokens * price.write
  ) / 1_000_000;
  await (await database()).insert(aiUsage).values({
    userId, purpose, model, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, usd,
  });
  console.info(`[ai] ${purpose} ${model} ${usd.toFixed(8)}`);
  return usd;
}
