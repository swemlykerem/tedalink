import { expect, it } from "vitest";
import { formatBudget, parseCost } from "./settings";

it.each(["", " ", "0", "-0", "-1", "NaN", "Infinity", "1e999", "12 TL"])(
  "rejects invalid downtime cost %j", (input) => {
    expect(parseCost(input)).toBeNull();
  },
);

it("allows positive whole and fractional amounts from the number field", () => {
  expect(parseCost("20000")).toBe(20000);
  expect(parseCost("0.25")).toBe(0.25);
});

it("formats the AI spend and cap in dollars with Turkish decimals", () => {
  expect(formatBudget(0.12, 1.5)).toBe("Harcanan: $0,12 / $1,50");
  expect(formatBudget(0, 2)).toBe("Harcanan: $0,00 / $2,00");
});
