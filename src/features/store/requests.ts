import type { CreateAvailabilityRequestBody } from "@/lib/api-types";
import type { CartItem } from "@/features/cart/store";
import { apiJson, ApiRequestError } from "@/lib/client";
import { messages } from "./messages";

export async function sendRequest({ supplierId, materialId, qty, neededBy }: CreateAvailabilityRequestBody) {
  try {
    await apiJson("/api/availability-requests", { body: { supplierId, materialId, qty, neededBy } });
    return null;
  } catch (error) {
    return error instanceof ApiRequestError ? error.message : messages.requestError;
  }
}

export const supplierInbox = (id: string) => `/demo/gecis?hesap=${encodeURIComponent(id)}&sonra=/tedarikci/talepler`;

export async function sendBasket(
  items: readonly CartItem[],
  started: (item: CartItem) => void,
  finished: (item: CartItem, error: string | null) => void,
) {
  for (const item of items) {
    started(item);
    finished(item, await sendRequest(item));
  }
}
