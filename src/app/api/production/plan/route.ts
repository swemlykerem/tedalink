import { connection } from "next/server";
import { z } from "zod";
import { loadDataset } from "@/server/db/dataset";
import { storeResult, withBody } from "@/server/http";
import { getProduction } from "@/server/queries";
import { requireMember } from "@/server/session";
import { setProductionPlan } from "@/server/store";

const schema = z.strictObject({
  plan: z.array(z.strictObject({
    productId: z.string().trim().min(1).max(200),
    date: z.iso.date(),
    qty: z.number().nonnegative().max(Number.MAX_SAFE_INTEGER),
  })),
});

export async function PUT(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer", minRole: "member" });
  if (scope instanceof Response) return scope;
  return withBody(request, schema, ({ plan }) => storeResult(async () => {
    await setProductionPlan(scope, plan);
    return getProduction(await loadDataset(scope));
  }));
}
