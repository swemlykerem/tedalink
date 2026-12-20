import { connection } from "next/server";
import { requireMember } from "@/server/session";
import { loadDataset, type Scope } from "@/server/db/dataset";
import { z } from "zod";
import { claudeAvailable } from "@/server/ai/claude";
import { spentUsd, SPEND_CAP_USD } from "@/server/ai/usage";
import { json, storeResult, withBody } from "@/server/http";
import { getSettings } from "@/server/queries";
import { setDowntimeCost } from "@/server/store";

const schema = z.object({ downtimeCostPerDayTry: z.number().positive() });

async function settings(scope: Scope) {
  return getSettings(await loadDataset(scope), await claudeAvailable(scope.userId), await spentUsd(), SPEND_CAP_USD);
}

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  return json(await settings(scope));
}

export async function PUT(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer", minRole: "admin" });
  if (scope instanceof Response) return scope;
  return withBody(request, schema, body => storeResult(async () => {
    await setDowntimeCost(scope, body.downtimeCostPerDayTry);
    return settings(scope);
  }));
}
