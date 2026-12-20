import { describe, expect, it } from "vitest";
import { downtimeFrom, stockCoverDays } from "./stock";

const dates = { today: "2026-12-29", neededBy: "2027-01-01" };
const row = { materialId: "m1", onHandQty: 11, dailyUseQty: 2, updatedAt: "2026-12-20" };

describe("stock cover and downtime", () => {
  it.each([undefined, { ...row, dailyUseQty: 0 }, { ...row, dailyUseQty: -1 }])(
    "falls back to the deadline without usable stock data (%o)", stock => {
      expect(stockCoverDays(stock)).toBeNull();
      expect(downtimeFrom({ ...dates, stock })).toBe(dates.neededBy);
    },
  );

  it.each([
    [11, 5, "2027-01-03"],
    [3, 1, "2026-12-30"],
    [0, 0, dates.today],
  ] as const)("counts only whole days from today for %i units", (onHandQty, days, date) => {
    const stock = { ...row, onHandQty };
    expect(stockCoverDays(stock)).toBe(days);
    expect(downtimeFrom({ ...dates, stock })).toBe(date);
  });
});
