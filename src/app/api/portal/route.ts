import { connection } from "next/server";
import { forbidden, requireMember } from "@/server/session";
import { loadDataset } from "@/server/db/dataset";
import { storeResult } from "@/server/http";
import { getPortal } from "@/server/queries";

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "supplier" });
  if (scope instanceof Response) return scope;
  const supplierId = new URL(request.url).searchParams.get("supplierId") ?? undefined;
  if (supplierId && supplierId !== scope.supplierId) return forbidden();
  return storeResult(async () => getPortal(await loadDataset(scope), scope.supplierId!));
}
