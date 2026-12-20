import { leadTimeConfig } from "./config";
import { daysBetween } from "./dates";
import { percentile } from "./stats";
import type { Delivery, IsoDate, LeadTimeEstimate, PurchaseOrder } from "./types";

export function estimateLeadTime({
  supplierId,
  materialId,
  orders,
  deliveries,
  statedPrepDays,
  transitDays,
}: {
  supplierId: string;
  materialId: string;
  orders: PurchaseOrder[];
  deliveries: Delivery[];
  statedPrepDays: number;
  transitDays: number;
}): LeadTimeEstimate {
  const dispatchDates = new Map<string, IsoDate>();
  for (const { orderId, dispatchDate } of deliveries) {
    if (dispatchDate) dispatchDates.set(orderId, dispatchDate);
  }

  const supplierPrep: number[] = [];
  const materialPrep: number[] = [];
  for (const order of orders) {
    if (order.supplierId !== supplierId) continue;
    const dispatchDate = dispatchDates.get(order.id);
    if (!dispatchDate) continue;

    const days = daysBetween(order.orderDate, dispatchDate);
    supplierPrep.push(days);
    if (order.materialId === materialId) materialPrep.push(days);
  }

  const { minHistory } = leadTimeConfig;
  const prep = materialPrep.length >= minHistory ? materialPrep : supplierPrep;
  const useHistory = prep.length >= minHistory;
  const prepDaysP50 = useHistory ? percentile(prep, 50) : Math.ceil((statedPrepDays * 7) / 5);
  const prepDaysP80 = useHistory ? percentile(prep, 80) : Math.ceil(prepDaysP50 * 1.3);

  return {
    basis: useHistory ? "history" : "stated",
    samples: prep.length,
    prepDaysP50,
    prepDaysP80,
    transitDays,
    totalDaysP50: prepDaysP50 + transitDays,
    totalDaysP80: prepDaysP80 + transitDays,
    totalDaysSamples: useHistory ? prep.map((days) => days + transitDays) : [],
  };
}
