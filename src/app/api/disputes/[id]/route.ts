import { connection } from "next/server";
import { requireMember } from "@/server/session";
import { z } from "zod";
import { storeResult, withBody } from "@/server/http";
import { setDisputeStatus } from "@/server/store";

const schema = z.object({ status: z.enum(["open", "accepted", "rejected"]) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer", minRole: "manager" });
  if (scope instanceof Response) return scope;
  const { id } = await params;
  return withBody(request, schema, body => storeResult(() => setDisputeStatus(scope, id, body.status)));
}
