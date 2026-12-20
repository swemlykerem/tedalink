import { connection } from "next/server";
import { withBody } from "@/server/http";
import { previewImport } from "@/server/import/history";
import { importResult, previewBody } from "@/server/import/validation";
import { requireMember } from "@/server/session";

export async function POST(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer", minRole: "manager" });
  if (scope instanceof Response) return scope;
  return withBody(request, previewBody, ({ rows }) => importResult(() => previewImport(scope, rows)));
}
