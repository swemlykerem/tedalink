import { connection } from "next/server";
import { requireMember } from "@/server/session";
import { z } from "zod";
import { declineReasons } from "@/features/requests/replies";
import { storeResult, withBody } from "@/server/http";
import { respondToAvailabilityRequest } from "@/server/store";

const schema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("declined"), reason: z.enum(declineReasons).optional() }),
  z.object({
    status: z.literal("confirmed"),
    confirmedQty: z.number().positive(),
    unitPriceTry: z.number().positive(),
    confirmedDispatchDate: z.iso.date(),
  }),
]);

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const scope = await requireMember(request, { kind: "supplier", minRole: "member" });
  if (scope instanceof Response) return scope;
  const { id } = await params;
  return withBody(request, schema, body => storeResult(() => respondToAvailabilityRequest(scope, id, body)));
}
