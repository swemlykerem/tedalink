import { leadTimeConfig as config } from "./config";
import { addDays, daysBetween, weekday } from "./dates";
import type { Delivery, IsoDate, LeadTimeEstimate, PurchaseOrder } from "./types";

// Preparation uses the supplier's six-day week. Transit runs on calendar days.
function workingDay(date: IsoDate) {
  return weekday(date) !== 6 && !config.holidays.some(day => date.endsWith(day));
}

function workingDays(start: IsoDate, end: IsoDate) {
  let days = 0;
  for (let date = start; date < end;) {
    date = addDays(date, 1);
    if (workingDay(date)) days++;
  }
  return days;
}

function dispatchAfter(start: IsoDate, days: number) {
  let date = start;
  // Even a same-day pickup has to wait until the supplier opens.
  if (!days && !workingDay(start)) days = 1;
  while (days > 0) {
    date = addDays(date, 1);
    if (workingDay(date)) days--;
  }
  return date;
}

type Distribution = Map<number, number>;

function record(distribution: Distribution, days: number, weight: number) {
  distribution.set(days, (distribution.get(days) ?? 0) + weight);
}

// Weighted inverse CDF: the earliest whole day covering the requested share.
function quantile(distribution: Distribution, share: number) {
  const threshold = [...distribution.values()].reduce((sum, n) => sum + n) * share;
  let cumulative = 0;
  const days = [...distribution.keys()].sort((a, b) => a - b);
  for (const day of days) {
    cumulative += distribution.get(day)!;
    if (cumulative >= threshold) return day;
  }
  return days[days.length - 1];
}

export function estimateLeadTime({
  supplierId, materialId, buyerId, today, orders, deliveries, statedPrepDays,
  transitDays: distanceDays, confirmedDispatchDate,
}: {
  supplierId: string;
  materialId: string;
  buyerId: string;
  today: IsoDate;
  orders: PurchaseOrder[];
  deliveries: Delivery[];
  statedPrepDays: number;
  transitDays: number;
  confirmedDispatchDate?: IsoDate;
}): LeadTimeEstimate {
  const records = new Map(deliveries.map(row => [row.orderId, row]));
  const prep = [];
  const route: Distribution = new Map();
  let receipts = 0;
  for (const order of orders) {
    if (order.supplierId !== supplierId) continue;
    const { dispatchDate, deliveryDate } = records.get(order.id) ?? {};
    if (!dispatchDate || dispatchDate < order.orderDate || dispatchDate > today) continue;
    // A confirmed date replaces normal preparation. Only the historical overrun
    // against promised dispatch can then delay the shipment.
    const start = confirmedDispatchDate ? order.promisedDispatchDate : order.orderDate;
    const days = workingDays(start, dispatchDate);
    const weight = 2 ** (-daysBetween(dispatchDate, today) / config.halfLifeDays);
    prep.push({ days, weight, materialId: order.materialId });

    // Supplier + buyer identify the two endpoints. Never borrow a network
    // buyer's transit, even when its dispatch history informs preparation.
    if (order.companyId === buyerId && deliveryDate && dispatchDate <= deliveryDate && deliveryDate <= today) {
      record(route, daysBetween(dispatchDate, deliveryDate), 1);
      receipts++;
    }
  }

  const matching = prep.filter(row => row.materialId === materialId);
  const history = matching.length >= config.minHistory ? matching : prep;
  const useHistory = history.length >= config.minHistory;
  const preparation: Distribution = new Map();
  if (useHistory) {
    for (const { days, weight } of history) record(preparation, days, weight);
  } else if (confirmedDispatchDate) {
    record(preparation, 0, 1);
  } else {
    // Encode the existing stated-date prior (10% early, 50% by the median,
    // 90% by the upper estimate) so a measured route can be combined with
    // uncertain preparation, even with only three or four receipts.
    const upper = Math.ceil(statedPrepDays * config.statedP80Factor);
    record(preparation, Math.max(0, statedPrepDays - 1), 1);
    record(preparation, statedPrepDays, 4);
    record(preparation, upper, 4);
    record(preparation, upper + 1, 1);
  }

  const transitSamples = receipts >= config.minRouteDeliveries ? receipts : 0;
  const transit = transitSamples ? route : new Map([[distanceDays, 1]]);
  const transitDays = quantile(transit, 0.5);
  const start = confirmedDispatchDate && confirmedDispatchDate > today ? confirmedDispatchDate : today;
  const untilStart = workingDays(today, start);

  // Treat preparation and travel as independent. Combine distinct durations,
  // not individual order pairs. Project working days onto today's calendar
  // before adding travel. Ranking consumes this same weighted arrival CDF.
  const arrivals: Distribution = new Map();
  for (const [days, weight] of preparation) {
    const dispatch = confirmedDispatchDate && !days ? start : dispatchAfter(start, days);
    const elapsed = daysBetween(today, dispatch);
    for (const [travel, frequency] of transit) record(arrivals, elapsed + travel, weight * frequency);
  }
  const empirical = useHistory || transitSamples > 0;
  return {
    ...(confirmedDispatchDate && { confirmedDispatchDate }),
    basis: useHistory ? "history" : "stated",
    samples: history.length,
    prepDaysP50: untilStart + quantile(preparation, 0.5),
    prepDaysP80: untilStart + quantile(preparation, 0.8),
    transitDays,
    transitSamples,
    totalDaysP50: quantile(arrivals, 0.5),
    totalDaysP80: quantile(arrivals, 0.8),
    totalDaysSamples: empirical ? [...arrivals.keys()] : [],
    sampleWeights: empirical ? [...arrivals.values()] : [],
  };
}
