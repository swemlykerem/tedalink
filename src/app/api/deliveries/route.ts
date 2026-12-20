import { connection } from "next/server";
import { requireMember } from "@/server/session";
import { loadDataset } from "@/server/db/dataset";
import { json } from "@/server/http";
import { getDeliveries } from "@/server/queries";

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  return json(getDeliveries(await loadDataset(scope)));
}
