import { expect, it } from "vitest";
import { parsePrice, unitPrice } from "./replies";

it("accepts positive lira with up to two decimal places", () => {
  for (const value of ["", "-1", "0", "0,00", "1.234", "1,230", "NaN", "1e3"]) {
    expect(parsePrice(value)).toBeUndefined();
  }
  expect(parsePrice("0,01")).toBe(0.01);
  expect(parsePrice("17.4")).toBe(17.4);
  expect(parsePrice("17,40")).toBe(17.4);
  expect(unitPrice(1234.5, "koli")).toBe("1.234,50 TL/koli");
});
