import type { AvailabilityRequest } from "@/domain/types";

// Fixed choices keep personal or commercial free text out of the response audit.
export const declineReasons = ["Kapasite yetersiz", "Sevk tarihi uygun değil", "Malzeme stokta yok"] as const;
export type DeclineReason = typeof declineReasons[number];
export type ReplyDetails = {
  reason?: DeclineReason;
  unitPriceTry?: number;
  lastUnitPriceTry?: number;
  orderId?: string;
  expectedArrival?: string;
};

const priceFormat = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const unitPrice = (price: number, unit: string) => `${priceFormat.format(price)} TL/${unit}`;

export function validPrice(price: number | undefined): price is number {
  return price !== undefined && price > 0 && Number.isSafeInteger(Math.round(price * 100))
    && Number(price.toFixed(2)) === price;
}

export function parsePrice(text: string) {
  const price = Number(text.replace(",", "."));
  return /^\d+([.,]\d{1,2})?$/.test(text) && validPrice(price) ? price : undefined;
}

export function isPartial({ status, qty, confirmedQty }: Pick<AvailabilityRequest, "status" | "qty" | "confirmedQty">) {
  return status === "confirmed" && confirmedQty !== undefined && confirmedQty < qty;
}
