import type { z } from "zod";
import type { ApiError } from "@/lib/api-types";

export function json(value: unknown) {
  return Response.json(value);
}

export function error(status: 400 | 401 | 403 | 404, message: string) {
  return Response.json({ error: message } satisfies ApiError, { status });
}

export async function withBody<T>(
  request: Request, schema: z.ZodType<T>, handle: (body: T) => Response | Promise<Response>,
) {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return error(400, "Geçerli bir JSON isteği gönderin.");
  }
  const result = schema.safeParse(input);
  if (!result.success) return error(400, "Eksik veya geçersiz bilgi girdiniz.");
  return handle(result.data);
}

// The store reports lookup and validation failures as plain Turkish errors.
export async function storeResult(operation: () => unknown) {
  try {
    return json(await operation());
  } catch (cause) {
    if (!(cause instanceof Error) || cause.constructor !== Error) throw cause;
    return error(cause.message.endsWith("bulunamadı.") ? 404 : 400, cause.message);
  }
}
