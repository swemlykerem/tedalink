// The sidebar assistant on Claude: a short tool loop over read-only lookups. It answers from
// the app's own data, never changes anything, and points to the page or button that does.
// Claude Haiku 5.5 uses the beta tool runner with zod tools and prompt caching.
// A refusal or failure leaves the answer to the rules.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { Dataset } from "@/domain/types";
import { assistantName } from "@/features/assistant/messages";
import type { ChatRole, ChatTurn } from "@/lib/api-types";
import { buildAliases, type Aliases } from "./alias";
import {
  lookupBuyerRequests, lookupDeliveries, lookupMaterials, lookupMyPortal, lookupOverview, lookupPlanB,
  lookupSupplier, lookupSuppliers,
} from "./chat-tools";
import { anthropicAvailable, TURKISH_STYLE } from "./claude";
import { logAiFailure } from "./log";
import { maskPersonalData } from "./mask";
import { retiredPlanName } from "./text";
import { ANTHROPIC_MODEL, recordUsage } from "./usage";

/** Tool rounds per question: enough for a lookup and a follow-up, bounded for cost. */
const MAX_ITERATIONS = 4;
/** Earlier turns kept; older ones are dropped to keep each call small. */
const HISTORY_TURNS = 10;
const RESULT_CHARS = 12_000;

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 });
  return client;
}

const COMMON = `You are "Tedalink Asistan", the help assistant inside a Turkish supplier-tracking portal for
manufacturers. Answer in Turkish:
plain, short (at most 5 sentences or a short list), no tables, no headings.

Rules:
- ${TURKISH_STYLE}
- Identify orders by supplier and material. Never print internal ids such as po-41 outside links.
- Use only what the tools return and the facts below. Never invent numbers, dates, prices,
  suppliers or orders. If the data does not answer the question, say so in one sentence.
- You cannot send, confirm, order, dispute or change anything. When the user wants an action,
  name the page or button that does it and link it.
- Companies appear as codes (TDR-01 for suppliers, FRM-01 for buyers). Always refer to them by
  their code exactly as given; the app shows the real name to the user.
- Links: write [label](/path) with a path from the tools or the page list below. Nothing else.
- For numeric tool fields, pair qty with the material's unit, group thousands with dots and
  show Try amounts in TL. Dates as "23 Ara 2026", percentages as "%85".
- Stay on supply topics: orders, deliveries, suppliers, scores, alternatives, how the portal works.
  Politely decline anything else.

How the portal works:
- Supplier score (0-100) uses completed deliveries only: 40% on-time, 20% average delay,
  20% quantity accuracy, 20% quality acceptance. Few records are pulled toward a neutral start.
  The network score needs deliveries from at least 3 different buyers, otherwise it is hidden.
  A supplier can dispute a wrong record.
- ${assistantName} ranks alternative suppliers by expected total cost = material + freight + expected
  line downtime (expected delay days x the company's daily downtime cost). Suppliers needing
  customer approval and those with too little capacity rank lower.
  Explain the alternatives in at most three sentences. Start with the recommended supplier, give the main
  reason and the cost of waiting if known. Do not repeat every number.
  Follow the plan_b summary. When it advises waiting, recommend asking the current supplier for
  an early or partial shipment and do not recommend switching. If the summary says delivery
  is uncertain, say so and ask the user to verify quantity and date. Never promise delivery.
- An availability request asks a supplier how much it can dispatch and when; it is not an order.`;

const BUYER = `${COMMON}

The user is a purchasing person at the manufacturer FRM company shown in the overview.
For orders needing attention ("dikkat isteyen siparişler"), use overview.attentionCount
and list ordersNeedingAttention in order, including rows with zero downtime. Do not count
late orders instead or use the separate order-value KPI as the cost of downtime.
Pages: [Ana sayfa](/uretici), [Malzemeler](/malzemeler), [${assistantName}](/assistant),
[Taleplerim](/talepler), [Siparişler ve teslimatlar](/deliveries), [Geciken siparişler](/deliveries?durum=gecikti),
[Tedarikçiler](/suppliers), [Talep sepeti](/sepet), [Ayarlar](/settings) (daily downtime cost),
[Yardım](/yardim).
For "who can deliver X by date Y" use plan_b; it needs a material id, a quantity and a date.
Ask for what is missing instead of guessing. Today's date is in the overview.`;

const SUPPLIER = `${COMMON}

The user is the supplier whose own panel data my_portal returns. Never discuss other
suppliers or a buyer's internal data. Pages (keep the supplierId query of the current page):
[Panel](/tedarikci), [Gelen talepler](/tedarikci/talepler), [Puanım](/tedarikci/puan),
[İtirazlar](/tedarikci/itirazlar), [Kapasite](/tedarikci/kapasite).`;

function asResult(value: unknown, aliases: Aliases): string {
  const text = aliases.toCodes(JSON.stringify(value));
  return text.length > RESULT_CHARS ? `${text.slice(0, RESULT_CHARS)}… (kısaltıldı)` : text;
}

function supplierIdFor(code: string, aliases: Aliases): string {
  const id = aliases.idFor(code);
  if (!id || !id.startsWith("s-")) throw new Error(`Bilinmeyen tedarikçi kodu: ${code}`);
  return id;
}

const deliveryStatus = z.enum(["delivered", "delivered-late", "in-transit", "preparing", "late"]);

function buyerTools(data: Dataset, aliases: Aliases) {
  return [
    betaZodTool({
      name: "overview",
      description:
        "Today's date, the company's KPIs (on-time rate, open and late orders, value at risk) and the open orders that need attention, each with a link to alternative suppliers.",
      inputSchema: z.object({}),
      run: async () => asResult(lookupOverview(data), aliases),
    }),
    betaZodTool({
      name: "deliveries",
      description:
        "The company's orders and deliveries, newest first, optionally filtered by status, supplier code or material id. Returns how many match and up to `limit` rows.",
      inputSchema: z.object({
        status: deliveryStatus.nullable().describe("late = open and past the promised date"),
        supplier: z.string().nullable().describe("Supplier code, e.g. TDR-03"),
        materialId: z.string().nullable(),
        limit: z.number().int().nullable(),
      }),
      run: async (input) =>
        asResult(
          lookupDeliveries(data, {
            status: input.status,
            supplierId: input.supplier ? supplierIdFor(input.supplier, aliases) : null,
            materialId: input.materialId,
            limit: input.limit,
          }),
          aliases,
        ),
    }),
    betaZodTool({
      name: "suppliers",
      description: "All suppliers the company can see: own and network, with scores, materials and open disputes.",
      inputSchema: z.object({}),
      run: async () => asResult(lookupSuppliers(data), aliases),
    }),
    betaZodTool({
      name: "supplier",
      description:
        "One supplier in detail: scores with breakdown, materials with approval, last price and declared capacity, the last 6 months, recent deliveries and disputes.",
      inputSchema: z.object({ supplier: z.string().describe("Supplier code, e.g. TDR-03") }),
      run: async (input) => asResult(lookupSupplier(data, supplierIdFor(input.supplier, aliases)), aliases),
    }),
    betaZodTool({
      name: "materials",
      description: "The material catalogue with ids, units, how many suppliers offer each, last price and open orders.",
      inputSchema: z.object({}),
      run: async () => asResult(lookupMaterials(data), aliases),
    }),
    betaZodTool({
      name: "my_requests",
      description: "Availability requests the company sent to suppliers and their answers.",
      inputSchema: z.object({}),
      run: async () => asResult(lookupBuyerRequests(data), aliases),
    }),
    betaZodTool({
      name: "plan_b",
      description:
        "Ranks alternative suppliers for a need (the portal computes it; do not re-rank). Returns the top 3 with on-time chance and expected total cost, what waiting for the current supplier costs, and a link to the full result.",
      inputSchema: z.object({
        materialId: z.string().describe("A material id from the materials tool, e.g. m-koli"),
        qty: z.number().positive(),
        neededBy: z.iso.date().describe("Latest acceptable arrival, YYYY-MM-DD, not before today"),
        excludeSupplier: z.string().nullable().describe("Code of the supplier being replaced, if any"),
      }),
      run: async (input) =>
        asResult(
          await lookupPlanB(data, {
            materialId: input.materialId,
            qty: input.qty,
            neededBy: input.neededBy,
            excludeSupplierId: input.excludeSupplier ? supplierIdFor(input.excludeSupplier, aliases) : null,
          }),
          aliases,
        ),
    }),
  ];
}

function supplierTools(data: Dataset, aliases: Aliases, supplierId: string) {
  return [
    betaZodTool({
      name: "my_portal",
      description:
        "The signed-in supplier's own panel: network score with breakdown, incoming availability requests, disputes, declared weekly capacity and the latest deliveries behind the score.",
      inputSchema: z.object({}),
      run: async () => asResult(lookupMyPortal(data, supplierId), aliases),
    }),
  ];
}

/** The model's answer with real names back in, or null when Claude is unavailable or fails. */
export async function chatWithClaude(
  data: Dataset,
  input: { role: ChatRole; supplierId: string; turns: ChatTurn[] },
  userId?: string,
): Promise<string | null> {
  // The tool loop needs the Anthropic SDK; EachLabs documents no tool use, so the rules answer.
  if (input.turns.at(-1)?.role !== "user" || !(await anthropicAvailable(userId, "chat"))) return null;
  const aliases = buildAliases(data);
  const turns = input.turns.slice(-HISTORY_TURNS);
  const messages: Anthropic.Beta.BetaMessageParam[] = turns.map((turn) => ({
    role: turn.role,
    content:
      turn.role === "user" ? aliases.userTextToCodes(maskPersonalData(turn.text)) : aliases.toCodes(maskPersonalData(turn.text)),
  }));
  const supplierSystem =
    `${SUPPLIER}\nThe current page's supplierId query is ?supplierId=${aliases.toCodes(input.supplierId)}.`;

  try {
    const runner = getClient().beta.messages.toolRunner({
      model: ANTHROPIC_MODEL,
      max_tokens: 4000,
      max_iterations: MAX_ITERATIONS,
      tool_choice: { type: "auto" },
      cache_control: { type: "ephemeral" },
      output_config: { effort: "low" },
      system: input.role === "buyer" ? BUYER : supplierSystem,
      tools: input.role === "buyer" ? buyerTools(data, aliases) : supplierTools(data, aliases, input.supplierId),
      messages,
    });

    let last: Anthropic.Beta.BetaMessage | null = null;
    for await (const message of runner) {
      last = message;
      await recordUsage("chat", ANTHROPIC_MODEL, message.usage, userId);
      if (message.stop_reason === "refusal") {
        console.warn("[ai] chat refused");
        return null;
      }
      if (!(await anthropicAvailable(userId, "chat"))) break;
    }
    if (!last) return null;
    const text = last.content
      .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
    // A run that stopped mid-lookup (cap reached) has no answer to show.
    if (!text || last.stop_reason === "tool_use" || retiredPlanName.test(text)) return null;
    return aliases.toNames(text);
  } catch (error) {
    logAiFailure("chat", error);
    return null;
  }
}
