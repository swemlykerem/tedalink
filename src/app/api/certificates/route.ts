import { connection } from "next/server";
import { changeSchema, changeTrust, offerCertificates } from "@/server/certificates";
import { json, storeResult, withBody } from "@/server/http";
import { forbidden, requireMember } from "@/server/session";

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  return json(await offerCertificates(scope));
}

export async function POST(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "supplier", minRole: "member" });
  if (scope instanceof Response) return scope;
  return withBody(request, changeSchema, change => {
    if (scope.supplierId !== change.supplierId) return forbidden();
    return storeResult(() => changeTrust(scope, change));
  });
}
