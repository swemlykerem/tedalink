import { connection } from "next/server";
import { loadDataset } from "@/server/db/dataset";
import { json } from "@/server/http";
import { getProduction } from "@/server/queries";
import { requireMember } from "@/server/session";

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  return json(getProduction(await loadDataset(scope)));
}
