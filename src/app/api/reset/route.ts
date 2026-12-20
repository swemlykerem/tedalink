import { connection } from "next/server";
import { requireMember } from "@/server/session";
import { json } from "@/server/http";
import { resetDataset } from "@/server/store";

export async function POST(request: Request) {
  await connection();
  const scope = await requireMember(request, { demoOnly: true, minRole: "admin" });
  if (scope instanceof Response) return scope;
  await resetDataset(scope);
  return json({ ok: true });
}
