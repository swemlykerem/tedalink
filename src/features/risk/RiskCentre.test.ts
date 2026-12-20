import { expect, it } from "vitest";
import { downtimeLabel } from "./RiskCentre";

it("shows muted copy instead of a zero downtime amount", () => {
  expect(downtimeLabel(0)).toBe("Duruş beklenmiyor");
  expect(downtimeLabel(1250)).toBe("1.250 TL");
  expect(downtimeLabel(0)).not.toContain("0 TL");
});
