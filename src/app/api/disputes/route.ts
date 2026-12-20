import { connection } from "next/server";
import { forbidden, requireMember } from "@/server/session";
import { z } from "zod";
import { storeResult, withBody } from "@/server/http";
import { createDispute } from "@/server/store";

const schema = z.object({
  supplierId: z.string().trim().min(1).optional(),
  orderId: z.string().trim().min(1),
  text: z.string().trim().min(1),
});

export async function POST(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "supplier", minRole: "member" });
  if (scope instanceof Response) return scope;
  return withBody(request, schema, body => {
    if (body.supplierId && body.supplierId !== scope.supplierId) return forbidden();
    return storeResult(() => createDispute(scope, body));
  });
}
