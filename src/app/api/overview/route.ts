import { connection } from "next/server";
import { requireMember } from "@/server/session";
import { loadDataset } from "@/server/db/dataset";
import { claudeAvailable } from "@/server/ai/claude";
import { json } from "@/server/http";
import { getOverview } from "@/server/queries";

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  return json(getOverview(await loadDataset(scope), await claudeAvailable(scope.userId)));
}
