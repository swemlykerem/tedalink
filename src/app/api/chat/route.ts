import { connection } from "next/server";
import { forbidden, requireMember } from "@/server/session";
import { loadDataset } from "@/server/db/dataset";
import { z } from "zod";
import { chatWithClaude } from "@/server/ai/chat";
import { chatByRules } from "@/server/ai/chat-fallback";
import { error, json, withBody } from "@/server/http";
import type { ChatResponse } from "@/lib/api-types";

const schema = z.object({
  role: z.enum(["buyer", "supplier"]),
  supplierId: z.string().trim().min(1).optional(),
  turns: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(40),
});

export async function POST(request: Request) {
  await connection();
  const scope = await requireMember(request);
  if (scope instanceof Response) return scope;
  return withBody(request, schema, async (body) => {
    const question = body.turns.at(-1);
    if (question?.role !== "user") return error(400, "Son mesaj bir soru olmalı.");
    const supplierId = scope.supplierId ?? "";
    if (body.role !== (supplierId ? "supplier" : "buyer") ||
      (supplierId && body.supplierId && body.supplierId !== supplierId)) return forbidden();
    const data = await loadDataset(scope);
    const ai = await chatWithClaude(data, { role: body.role, supplierId, turns: body.turns }, scope.userId);
    const response: ChatResponse = ai
      ? { reply: ai, aiUsed: true }
      : { reply: await chatByRules(data, { role: body.role, supplierId, question: question.text }), aiUsed: false };
    return json(response);
  });
}
