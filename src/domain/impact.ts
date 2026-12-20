import { addDays, compareDates } from "./dates";
import type { AvailabilityRequest, IsoDate } from "./types";

export interface PlanEstimate {
  orderId: string;
  riskCostTry: number;
  planCostTry: number;
}

export interface ImpactPlan extends PlanEstimate {
  request: AvailabilityRequest;
  materialName: string;
  supplierName: string;
  unit: string;
  replyHours: number | null;
}

interface CompletedDelivery {
  deliveryDate: IsoDate;
  promisedDeliveryDate: IsoDate;
  corrected: boolean;
}

function quarterStart(date: IsoDate) {
  const month = Number(date.slice(5, 7));
  return date.slice(0, 5) + String(month - (month - 1) % 3).padStart(2, "0") + "-01";
}

function median(hours: number[]) {
  if (!hours.length) return null;
  hours.sort((a, b) => a - b);
  const middle = Math.floor(hours.length / 2);
  return (hours[middle] + hours[Math.floor((hours.length - 1) / 2)]) / 2;
}

function onTimeRate(rows: CompletedDelivery[]) {
  return rows.length ? rows.filter(row => row.deliveryDate <= row.promisedDeliveryDate).length / rows.length : null;
}

// The server supplies one row per matched request and the buyer's completed deliveries.
// Credit belongs to the confirmation month, even for a request sent last quarter.
export function calculateImpact(today: IsoDate, plans: ImpactPlan[], deliveries: CompletedDelivery[]) {
  const start = quarterStart(today);
  const previous = quarterStart(addDays(start, -1));
  const currentRows = deliveries.filter(d => d.deliveryDate >= start && d.deliveryDate <= today);
  const previousRows = deliveries.filter(d => d.deliveryDate >= previous && d.deliveryDate < start);
  const monthly: { month: string; avoidedTry: number }[] = [];
  let month = today.slice(0, 7);
  for (let i = 0; i < 6; i++) {
    monthly.unshift({ month, avoidedTry: 0 });
    month = addDays(month + "-01", -1).slice(0, 7);
  }

  let sent = 0;
  let confirmed = 0;
  let avoidedTry = 0;
  const hours: number[] = [];
  const recent = plans.flatMap(({ request, riskCostTry, planCostTry, replyHours, materialName, supplierName, unit }) => {
    const { id, createdAt, respondedAt, status, confirmedQty } = request;
    if (createdAt > today) return [];
    if (createdAt >= start) sent++;
    if (status === "pending" || !respondedAt || respondedAt < createdAt || respondedAt > today) return [];
    if (respondedAt >= start && replyHours !== null && replyHours >= 0) hours.push(replyHours);
    if (status !== "confirmed" || !confirmedQty) return [];
    if (createdAt >= start) confirmed++;
    const amount = Math.max(0, riskCostTry - planCostTry);
    if (respondedAt >= start) avoidedTry += amount;
    const bucket = monthly.find(row => respondedAt.startsWith(row.month));
    if (bucket) bucket.avoidedTry += amount;
    return [{
      id, date: respondedAt, materialName, supplierName, unit, confirmedQty,
      createdAt, neededBy: request.neededBy, qty: request.qty, dispatch: request.confirmedDispatchDate,
      riskCostTry, planCostTry,
      partial: confirmedQty < request.qty, avoidedTry: amount,
    }];
  });

  return {
    today, start, avoidedTry, sent, confirmed, medianReplyHours: median(hours),
    onTimeRate: onTimeRate(currentRows), previousOnTimeRate: onTimeRate(previousRows),
    corrected: currentRows.filter(row => row.corrected).length,
    monthly, recent: recent.sort((a, b) => compareDates(b.date, a.date)).slice(0, 5),
  };
}

export type Impact = ReturnType<typeof calculateImpact>;
