import { connection } from "next/server";
import { forbidden, requireMember } from "@/server/session";
import { loadDataset } from "@/server/db/dataset";
import { z } from "zod";
import { improveDispute } from "@/server/ai/dispute";
import { error, json, withBody } from "@/server/http";
import { deliveryRowFor } from "@/server/queries";

const schema = z.object({
  supplierId: z.string().trim().min(1).optional(),
  orderId: z.string().trim().min(1),
  text: z.string().trim().min(1).max(2000),
});

export async function POST(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "supplier", minRole: "member" });
  if (scope instanceof Response) return scope;
  return withBody(request, schema, async body => {
    if (body.supplierId && body.supplierId !== scope.supplierId) return forbidden();
    const row = deliveryRowFor(await loadDataset(scope), scope.supplierId!, body.orderId);
    if (!row?.deliveryDate) return error(404, "Teslimat kaydı bulunamadı.");
    return json(await improveDispute(row, body.text, scope.userId));
  });
}
