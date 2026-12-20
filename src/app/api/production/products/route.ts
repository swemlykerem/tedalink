import { connection } from "next/server";
import { z } from "zod";
import { productKey } from "@/features/production/plan";
import { loadDataset } from "@/server/db/dataset";
import { storeResult, withBody } from "@/server/http";
import { getProduction } from "@/server/queries";
import { requireMember } from "@/server/session";
import { setProducts } from "@/server/store";

const text = z.string().trim().min(1).max(200).refine(value => !value.includes("\0"));
const schema = z.strictObject({
  products: z.array(z.strictObject({
    id: text.optional(),
    name: text,
    unit: text,
    materials: z.array(z.strictObject({
      materialId: text, qtyPerUnit: z.number().positive().max(Number.MAX_SAFE_INTEGER),
    })).refine(items => new Set(items.map(m => m.materialId)).size === items.length),
  })).refine(items => new Set(items.map(p => productKey(p.name))).size === items.length),
});

export async function PUT(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer", minRole: "member" });
  if (scope instanceof Response) return scope;
  return withBody(request, schema, ({ products }) => storeResult(async () => {
    await setProducts(scope, products);
    return getProduction(await loadDataset(scope));
  }));
}
