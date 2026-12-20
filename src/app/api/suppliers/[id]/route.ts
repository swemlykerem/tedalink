import { connection } from "next/server";
import { requireMember } from "@/server/session";
import { loadDataset } from "@/server/db/dataset";
import { storeResult } from "@/server/http";
import { getSupplierDetail } from "@/server/queries";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  const { id } = await params;
  return storeResult(async () => getSupplierDetail(await loadDataset(scope), id));
}
