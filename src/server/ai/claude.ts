// The code that calls Claude for two jobs: read the buyer's sentence into a request, and
// explain a computed recommendation in Turkish. Numbers and ranking never come from the model.
// EachLabs takes precedence when configured. Direct Claude Haiku 5.5 calls use structured
// outputs. A refusal or any other failure leaves the answer to the rules and templates.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { IsoDate, Material } from "@/domain/types";
import { eachlabsAvailable, jsonWithEachlabs } from "./eachlabs";
import { logAiFailure } from "./log";
import { ANTHROPIC_MODEL, canSpend, recordUsage } from "./usage";

let client: Anthropic | null = null;

/** The Anthropic SDK path: the API key in .env.local, while under the spend cap. */
export async function anthropicAvailable(
  userId?: string, purpose?: "parse" | "rationale" | "chat" | "dispute",
): Promise<boolean> {
  if (!process.env.ANTHROPIC_API_KEY) return false;
  const allowed = await canSpend(userId);
  if (!allowed && purpose) console.warn(`[ai] ${purpose} skipped: cap`);
  return allowed;
}

export async function claudeAvailable(userId?: string): Promise<boolean> {
  return eachlabsAvailable() ? canSpend(userId) : anthropicAvailable(userId);
}

function getClient(): Anthropic {
  // The demo must answer quickly; a slow call falls back to the rules.
  client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 });
  return client;
}

const ParsedSchema = z.object({
  materialId: z.string().nullable(),
  materialText: z.string(),
  qty: z.number().nullable(),
  neededBy: z.string().nullable(),
});

export type ClaudeParsed = z.infer<typeof ParsedSchema>;

const PARSE_SYSTEM = `You read short Turkish purchasing requests from a manufacturer's buyer and extract the need.
Return:
- materialId: the id of the catalogue material the buyer means, or null if none fits.
- materialText: the material as the buyer wrote it.
- qty: the quantity in the material's unit as a number ("2 bin" is 2000, "2.000" is 2000), or null.
- neededBy: the latest acceptable arrival date as YYYY-MM-DD, or null. Resolve relative dates
  ("yarın", "3 gün içinde", "cumaya kadar") against today's date. A date without a year is the
  next such date on or after today.
Never invent a quantity or date the text does not give.`;

export async function parseWithClaude(
  maskedText: string,
  materials: Material[],
  today: IsoDate,
  endUser?: string,
): Promise<ClaudeParsed | null> {
  const catalogue = materials.map((m) => `${m.id}: ${m.name} (birim: ${m.unit})`).join("\n");
  const user = `Today: ${today}\n\nCatalogue:\n${catalogue}\n\nRequest:\n${maskedText}`;
  if (eachlabsAvailable()) {
    return jsonWithEachlabs({
      purpose: "parse",
      system: PARSE_SYSTEM,
      user,
      jsonShape: '{"materialId": string | null, "materialText": string, "qty": number | null, "neededBy": "YYYY-MM-DD" | null}',
      schema: ParsedSchema,
      endUser,
    });
  }
  if (!(await anthropicAvailable(endUser, "parse"))) return null;
  try {
    const response = await getClient().beta.messages.parse({
      model: ANTHROPIC_MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: betaZodOutputFormat(ParsedSchema) },
      system: PARSE_SYSTEM,
      messages: [
        { role: "user", content: user },
      ],
    });
    await recordUsage("parse", ANTHROPIC_MODEL, response.usage, endUser);
    if (response.stop_reason === "refusal") {
      console.warn("[ai] parse refused");
      return null;
    }
    return response.parsed_output ?? null;
  } catch (error) {
    logAiFailure("parse", error);
    return null;
  }
}

const RationaleSchema = z.object({ rationale: z.string() });

const RATIONALE_SYSTEM = `You explain a supplier recommendation to a Turkish purchasing manager in plain Turkish.
Write 2 to 4 short sentences, no lists, no markdown. Use only the facts and numbers given; do not
add any. Refer to suppliers only by their codes exactly as given (T1, T2, T3, MEVCUT). The codes are
later replaced by company names, so never attach a Turkish suffix or apostrophe to a code: put the
suffix on a following word instead ("T1 firmasını", "T2 firmasının", "MEVCUT tedarikçisini"), never
"T1'i" or "T2'nin".
If the decision is to wait, explain the cost comparison and advise waiting and asking MEVCUT
for an early or partial shipment. Do not recommend an alternative in that case. Otherwise say which
candidate to choose and why in money and days, mention the main risk of the runner-up, and, when
there is a current supplier, what waiting for it costs.`;

/** Facts arrive with suppliers as codes; the caller puts the names back. */
export async function rationaleWithClaude(
  factsText: string,
  endUser?: string,
): Promise<string | null> {
  if (eachlabsAvailable()) {
    const result = await jsonWithEachlabs({
      purpose: "rationale",
      system: RATIONALE_SYSTEM,
      user: factsText,
      jsonShape: '{"rationale": string}',
      schema: RationaleSchema,
      endUser,
    });
    return result?.rationale.trim() || null;
  }
  if (!(await anthropicAvailable(endUser, "rationale"))) return null;
  try {
    const response = await getClient().beta.messages.parse({
      model: ANTHROPIC_MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: betaZodOutputFormat(RationaleSchema) },
      system: RATIONALE_SYSTEM,
      messages: [{ role: "user", content: factsText }],
    });
    await recordUsage("rationale", ANTHROPIC_MODEL, response.usage, endUser);
    if (response.stop_reason === "refusal") {
      console.warn("[ai] rationale refused");
      return null;
    }
    return response.parsed_output?.rationale.trim() || null;
  } catch (error) {
    logAiFailure("rationale", error);
    return null;
  }
}
