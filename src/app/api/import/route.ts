import { connection } from "next/server";
import { withBody } from "@/server/http";
import { importHistory } from "@/server/import/history";
import { importBody, importResult } from "@/server/import/validation";
import { requireMember } from "@/server/session";

export async function POST(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer", minRole: "manager" });
  if (scope instanceof Response) return scope;
  return withBody(request, importBody, ({ rows, choices }) => importResult(() => importHistory(scope, rows, choices)));
}
