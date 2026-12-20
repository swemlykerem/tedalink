// Calendar-date helpers on 'YYYY-MM-DD' strings. UTC arithmetic, so no time zone or DST
// can shift a day. Shared by every lane; owned by the lead.
import type { IsoDate } from "./types";

const DAY_MS = 86_400_000;

function toUtcMs(date: IsoDate): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Not an IsoDate: ${date}`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function fromUtcMs(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

/** date + days (days may be negative). */
export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** 0 = Monday … 6 = Sunday. */
export function weekday(date: IsoDate): number {
  return (new Date(toUtcMs(date)).getUTCDay() + 6) % 7;
}

/** Monday of the week that contains `date`. */
export function mondayOf(date: IsoDate): IsoDate {
  return addDays(date, -weekday(date));
}

/** Adds working days (Monday–Friday), skipping weekends. */
export function addWorkingDays(date: IsoDate, workingDays: number): IsoDate {
  let current = date;
  let left = workingDays;
  while (left > 0) {
    current = addDays(current, 1);
    if (weekday(current) < 5) left -= 1;
  }
  return current;
}

/** Earlier-first comparison for sorting. */
export function compareDates(a: IsoDate, b: IsoDate): number {
  return toUtcMs(a) - toUtcMs(b);
}
