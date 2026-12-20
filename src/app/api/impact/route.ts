import { connection } from "next/server";
import { json } from "@/server/http";
import { getImpact } from "@/server/impact";
import { requireMember } from "@/server/session";

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  return json(await getImpact(scope));
}
