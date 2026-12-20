import { connection } from "next/server";
import { z } from "zod";
import { daysBetween } from "@/domain/dates";
import { loadDataset } from "@/server/db/dataset";
import { json, storeResult, withBody } from "@/server/http";
import { getStock } from "@/server/queries";
import { requireMember } from "@/server/session";
import { setStock } from "@/server/store";

const schema = z.object({
  rows: z.array(z.object({
    materialId: z.string().trim().min(1),
    onHandQty: z.number().nonnegative(),
    dailyUseQty: z.number().nonnegative(),
  })).min(1),
});

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  return json(getStock(await loadDataset(scope)));
}

export async function PUT(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer", minRole: "member" });
  if (scope instanceof Response) return scope;
  // An unrepresentable stock-out date would also break subsequent recommendations.
  const maxDays = daysBetween(scope.today, "9999-12-31");
  const validDates = schema.refine(({ rows }) =>
    rows.every(r => !r.dailyUseQty || Math.floor(r.onHandQty / r.dailyUseQty) <= maxDays));
  return withBody(request, validDates, ({ rows }) => storeResult(async () => {
    await setStock(scope, rows);
    return { updatedAt: scope.today };
  }));
}
