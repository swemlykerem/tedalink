import { describe, expect, it } from "vitest";
import {
  daysLeft, defaultDispatchDate, filterBasis, filterRequests, formatLongDate, mostUrgent,
  requestCounts, validDispute,
} from "./helpers";

describe("defaultDispatchDate", () => {
  it.each([
    ["2026-12-20", "2026-12-21"],
    ["2026-12-25", "2026-12-26"],
    ["2026-12-31", "2027-01-01"],
    ["2028-02-28", "2028-02-29"],
  ])("uses the next calendar day after %s", (today, expected) => {
    expect(defaultDispatchDate(today)).toBe(expected);
  });
});

it("formats the dataset date in Turkish with a weekday", () => {
  expect(formatLongDate("2026-12-20")).toBe("20 Aralık 2026 Pazar");
  expect(formatLongDate("2027-01-01")).toBe("1 Ocak 2027 Cuma");
});

it("counts calendar days left across a year boundary and never shows negative days", () => {
  expect(daysLeft("2026-12-31", "2027-01-03")).toBe(3);
  expect(daysLeft("2026-12-20", "2026-12-20")).toBe(0);
  expect(daysLeft("2026-12-20", "2026-12-19")).toBe(0);
});

describe("request inbox", () => {
  const requests = [
    { id: 1, status: "confirmed", neededBy: "2026-12-20" },
    { id: 2, status: "pending", neededBy: "2026-12-26" },
    { id: 3, status: "declined", neededBy: "2026-12-20" },
    { id: 4, status: "pending", neededBy: "2026-12-23" },
    { id: 5, status: "pending", neededBy: "2026-12-23" },
  ] as const;

  it("takes the earliest pending request and keeps source order on ties", () => {
    expect(mostUrgent(requests)).toBe(requests[3]);
    expect(mostUrgent([requests[0], requests[2]])).toBeUndefined();
    expect(mostUrgent([])).toBeUndefined();
  });

  it("puts pending requests first without changing the source or answered order", () => {
    expect(filterRequests(requests, "all").map((r) => r.id)).toEqual([4, 5, 2, 1, 3]);
    expect(requests[0].id).toBe(1);
  });

  it("counts all four tabs and shows just the matching requests", () => {
    expect(requestCounts(requests)).toEqual({ pending: 3, confirmed: 1, declined: 1, all: 5 });
    expect(requestCounts([])).toEqual({ pending: 0, confirmed: 0, declined: 0, all: 0 });
    expect(filterRequests(requests, "pending").map((r) => r.id)).toEqual([4, 5, 2]);
    expect(filterRequests(requests, "confirmed")).toEqual([requests[0]]);
    expect(filterRequests(requests, "declined")).toEqual([requests[2]]);
  });
});

it("filters late deliveries and either kind of issue, including overlaps", () => {
  const clean = { status: "delivered", quantityIssue: false, rejectedQty: 0 } as const;
  const late = { ...clean, status: "delivered-late" } as const;
  const quantity = { ...clean, quantityIssue: true };
  const rejected = { ...late, rejectedQty: 2 };
  const rows = [clean, late, quantity, rejected];
  expect(filterBasis(rows, "all")).toEqual(rows);
  expect(filterBasis(rows, "late")).toEqual([late, rejected]);
  expect(filterBasis(rows, "issues")).toEqual([quantity, rejected]);
});

it("requires ten characters after trimming a dispute", () => {
  expect(validDispute("   123456789 ")).toBe(false);
  expect(validDispute(" 1234567890 ")).toBe(true);
});
