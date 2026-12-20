import { connection } from "next/server";
import { requireMember } from "@/server/session";
import { loadDataset } from "@/server/db/dataset";
import { z } from "zod";
import { json, storeResult, withBody } from "@/server/http";
import { getBuyerRequests } from "@/server/queries";
import { createAvailabilityRequest } from "@/server/store";

const schema = z.object({
  supplierId: z.string().trim().min(1),
  materialId: z.string().trim().min(1),
  qty: z.number().positive(),
  neededBy: z.iso.date(),
});

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  return json(getBuyerRequests(await loadDataset(scope)));
}

export async function POST(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer", minRole: "member" });
  if (scope instanceof Response) return scope;
  return withBody(request, schema, body => storeResult(() =>
    createAvailabilityRequest(scope, body)));
}
