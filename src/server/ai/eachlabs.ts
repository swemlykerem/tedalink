// Claude Opus 5.5 through EachLabs (the sponsor's credit), used before the Anthropic SDK path.
// EachLabs offers an OpenAI-compatible chat completions endpoint that answers in one response.
// It documents no structured outputs, so the prompt asks for one JSON object and the reply is
// checked with the caller's zod schema. Every failure returns null so the caller falls back.
import { createHash } from "node:crypto";
import type { z } from "zod";
import { canSpend, EACHLABS_MODEL, recordUsage } from "./usage";

export const EACHLABS_URL = "https://api.eachlabs.ai/v1/chat/completions";
export { EACHLABS_MODEL };
const TIMEOUT_MS = 25_000;

export function eachlabsAvailable(): boolean {
  return Boolean(process.env.EACHLABS_API_KEY);
}

/** EachLabs requires a stable pseudonymous id for the end user: a hash, never a name or email. */
export function safetyIdentifier(endUser: string): string {
  return createHash("sha256").update(`tedalink:${endUser}`).digest("hex").slice(0, 32);
}

/** The first balanced {...} in the reply; models sometimes wrap JSON in prose or a code fence. */
export function extractJsonObject(text: string): unknown {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) {
      try {
        return JSON.parse(text.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

interface CompletionResponse {
  choices?: { message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
}

/**
 * One JSON answer from Claude through EachLabs, validated with `schema`.
 * `jsonShape` describes the expected object in the system prompt, e.g. `{"rationale": string}`.
 */
export async function jsonWithEachlabs<T>(options: {
  purpose: string;
  system: string;
  user: string;
  jsonShape: string;
  schema: z.ZodType<T>;
  endUser?: string;
}): Promise<T | null> {
  if (!eachlabsAvailable() || !(await canSpend(options.endUser))) return null;
  const system =
    `${options.system}\n\nReply with only one JSON object of this shape and nothing else, no code fence: ${options.jsonShape}`;
  try {
    const response = await fetch(EACHLABS_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.EACHLABS_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: EACHLABS_MODEL,
        messages: [
          { role: "system", content: system },
          { role: "user", content: options.user },
        ],
        safety_identifier: safetyIdentifier(options.endUser ?? "tedalink-server"),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as CompletionResponse;
    const usage = body.usage;
    if (usage) {
      await recordUsage(options.purpose, EACHLABS_MODEL, {
        input_tokens: usage.prompt_tokens ?? 0,
        output_tokens: usage.completion_tokens ?? 0,
      }, options.endUser);
    }
    const content = body.choices?.[0]?.message?.content ?? "";
    const parsed = options.schema.safeParse(extractJsonObject(content));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
