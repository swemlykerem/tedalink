import { z } from "zod";
import { importRow, maxRows } from "@/lib/import-types";
import { categoryOrder } from "@/lib/labels";
import { error, json } from "@/server/http";

const rows = z.array(importRow).min(1).max(maxRows)
  .refine(values => new Set(values.map(row => row.externalRef)).size === values.length);
const choice = z.strictObject({
  key: z.string().regex(/^\d{1,5}$/),
  category: z.enum(categoryOrder),
  requiresApproval: z.boolean(),
});

export const previewBody = z.strictObject({ rows });
export const importBody = previewBody.extend({ choices: z.array(choice).max(maxRows).default([]) });

export class ImportError extends Error {}

export async function importResult(run: () => Promise<unknown>) {
  try {
    return json(await run());
  } catch (cause) {
    if (cause instanceof ImportError) return error(400, cause.message);
    // A database driver error can contain the ERP values as bound parameters.
    return Response.json({ error: "İşlem tamamlanamadı. Tekrar dene." }, { status: 500 });
  }
}
