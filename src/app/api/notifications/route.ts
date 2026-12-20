import { connection } from "next/server";
import { notifications } from "@/server/notifications";
import { requireMember } from "@/server/session";

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request);
  if (scope instanceof Response) return scope;
  return Response.json(await notifications(scope), { headers: { "Cache-Control": "private, no-store" } });
}
