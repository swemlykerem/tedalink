import type { Dispute } from "@/domain/types";
import type { DeliveryRow } from "@/lib/api-types";

export type ReviewedDispute = Dispute & { reason?: string; record?: DeliveryRow };

// Only numbered orders have a public reference. Imported keys are internal.
export function disputeOrder(id: string) {
  const number = /^po-(\d+)$/.exec(id)?.[1];
  return number ? `Sipariş ${number}` : "Teslimat kaydı";
}
