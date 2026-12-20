import { connection } from "next/server";
import { requireMember } from "@/server/session";
import { loadDataset } from "@/server/db/dataset";
import { z } from "zod";
import { error, json, withBody } from "@/server/http";
import { recommend, ValidationError } from "@/server/recommend";

const schema = z.object({
  text: z.string().trim().optional(),
  materialId: z.string().trim().min(1).optional(),
  qty: z.number().optional(),
  neededBy: z.iso.date().optional(),
  excludeSupplierId: z.string().trim().min(1).optional(),
  includeNetwork: z.boolean().optional(),
  explain: z.boolean().optional(),
});

export async function POST(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  return withBody(request, schema, async body => {
    try {
      return json(await recommend(await loadDataset(scope), body, scope.userId));
    } catch (cause) {
      if (cause instanceof ValidationError) return error(400, cause.message);
      throw cause;
    }
  });
}
