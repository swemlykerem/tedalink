// Rewrites a supplier's dispute draft into a short, factual objection the buyer can act on.
// The model sees the record's facts and the masked draft, never the buyer's or supplier's name.
// Without Claude (no key, over the cap, any failure) a template builds the same kind of text.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { disputeOrder } from "@/features/suppliers/disputes";
import type { DeliveryRow } from "@/lib/api-types";
import { formatDate } from "@/lib/format";
import { anthropicAvailable } from "./claude";
import { eachlabsAvailable, jsonWithEachlabs } from "./eachlabs";
import { logAiFailure } from "./log";
import { maskPersonalData } from "./mask";
import { ALTERNATIVE_WORDING } from "./text";
import { ANTHROPIC_MODEL, recordUsage } from "./usage";

const n = (value: number) => new Intl.NumberFormat("tr-TR").format(value);

/** The record as plain Turkish lines; shared by the prompt and the template. */
export function recordFacts(row: DeliveryRow): string {
  const lines = [
    disputeOrder(row.orderId),
    `Malzeme: ${row.materialName}`,
    `Sipariş miktarı: ${n(row.qty)} ${row.unit}`,
    `Söz verilen teslim: ${formatDate(row.promisedDeliveryDate)}`,
    `Kayıtlı teslim: ${row.deliveryDate ? formatDate(row.deliveryDate) : "yok"}`,
    `Kayıtlı gecikme: ${n(row.lateDays)} gün`,
    `Kayıtlı ret: ${n(row.rejectedQty)} ${row.unit}`,
    `Miktar uyuşmazlığı kaydı: ${row.quantityIssue ? "var" : "yok"}`,
  ];
  return lines.join("\n");
}

/** Used when Claude is not available: the draft, framed by the record and a clear request. */
export function templateDispute(row: DeliveryRow, draft: string): string {
  const record = `${disputeOrder(row.orderId)} (${row.materialName}, ${n(row.qty)} ${row.unit})`;
  const what = [`${record} için söz verilen tarih ${formatDate(row.promisedDeliveryDate)}`];
  if (row.deliveryDate) what.push(`kayıtlı teslim tarihi ${formatDate(row.deliveryDate)}`);
  if (row.lateDays) what.push(`${n(row.lateDays)} gün gecikme işlenmiş`);
  if (row.rejectedQty) what.push(`${n(row.rejectedQty)} ${row.unit} ret görünüyor`);
  if (row.quantityIssue) what.push("miktarlar uyuşmuyor");
  const body = draft.trim().replace(/\s+/g, " ");
  const capital = body.charAt(0).toLocaleUpperCase("tr-TR") + body.slice(1);
  const sentence = body ? (/[.!?]$/.test(body) ? capital : `${capital}.`) : "Bu kayıt hatalı.";
  return `${what.join(", ")}. ${sentence} İrsaliye ve teslim belgeleriyle kaydın kontrol edilip düzeltilmesini rica ederiz.`;
}

const ImprovedSchema = z.object({ text: z.string() });

const SYSTEM = `You help a Turkish supplier write a dispute about one delivery record that lowers its score.
Rewrite the supplier's draft as 2 to 4 short, polite, factual Turkish sentences addressed to the buyer:
identify the delivery using the available order number or date, say what is recorded,
what the supplier says is correct, and ask for a
check and correction. Use only facts from the record and the draft; never invent dates, quantities,
documents or names. If the draft gives no correct value, ask the buyer to check against the waybill.
No greeting, no signature, no markdown.
${ALTERNATIVE_WORDING}`;

let client: Anthropic | null = null;

export async function improveDispute(
  row: DeliveryRow,
  draft: string,
  endUser?: string,
): Promise<{ text: string; aiUsed: boolean }> {
  const masked = maskPersonalData(draft);
  const user = `Kayıt:\n${recordFacts(row)}\n\nTedarikçinin taslağı:\n${masked}`;
  if (eachlabsAvailable()) {
    const result = await jsonWithEachlabs({
      purpose: "dispute", system: SYSTEM, user, jsonShape: '{"text": string}', schema: ImprovedSchema, endUser,
    });
    const text = result?.text.trim() ?? "";
    if (text) return { text, aiUsed: true };
  } else if (await anthropicAvailable(endUser, "dispute")) {
    try {
      client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 });
      const response = await client.beta.messages.parse({
        model: ANTHROPIC_MODEL,
        max_tokens: 4000,
        output_config: { effort: "low", format: betaZodOutputFormat(ImprovedSchema) },
        system: SYSTEM,
        messages: [{ role: "user", content: user }],
      });
      await recordUsage("dispute", ANTHROPIC_MODEL, response.usage, endUser);
      if (response.stop_reason === "refusal") {
        console.warn("[ai] dispute refused");
      } else {
        const text = response.parsed_output?.text.trim();
        if (text) return { text, aiUsed: true };
      }
    } catch (error) {
      logAiFailure("dispute", error);
    }
  }
  return { text: templateDispute(row, masked), aiUsed: false };
}
