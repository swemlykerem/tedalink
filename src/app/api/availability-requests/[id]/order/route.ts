import { connection } from "next/server";
import { storeResult } from "@/server/http";
import { placeOrder } from "@/server/orders";
import { requireMember } from "@/server/session";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer", minRole: "member" });
  if (scope instanceof Response) return scope;
  const { id } = await params;
  return storeResult(() => placeOrder(scope, id));
}
