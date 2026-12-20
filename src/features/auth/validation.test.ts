import { describe, expect, it } from "vitest";
import { companyIssue, provinces, registrationIssue, resetIssue, validTaxNumber } from "./validation";

describe("tax identifiers", () => {
  it.each(["1234567890", "0192847567", "9642803719", "12345678950", "96428037100"])(
    "accepts %s", (number) => expect(validTaxNumber(number)).toBe(true),
  );

  it.each(["", "123456789", "123456789012", "123456789x", "1234567891", "12345678961",
    "12345678951", "01928475680", "00000000000", "123 456 7890"])(
    "rejects malformed numbers or invalid check digits in %s", (number) => expect(validTaxNumber(number)).toBe(false),
  );
});

describe("form checks", () => {
  it("requires a name, work address, eight characters and consent", () => {
    const email = "a@example.invalid";
    const password = "a".repeat(8);
    expect(registrationIssue(" ", email, password, true)).toBe("name");
    expect(registrationIssue("A", "x@", password, true)).toBe("email");
    expect(registrationIssue("A", email, password.slice(1), true)).toBe("shortPassword");
    expect(registrationIssue("A", email, password, false)).toBe("consent");
    expect(registrationIssue("A", email, password, true)).toBeUndefined();
    expect(resetIssue(password, password)).toBeUndefined();
    expect(resetIssue(password, password + " ")).toBe("mismatch");
    expect(resetIssue("", "")).toBe("shortPassword");
  });

  it("restricts city to the 81 provinces and verifies the onboarding fields", () => {
    const body = { kind: "buyer", companyName: "A", city: "İzmir", taxNumber: "0192847567", acceptTerms: true } as const;
    expect(provinces).toHaveLength(81);
    expect(new Set(provinces).size).toBe(81);
    expect(companyIssue(body)).toBeUndefined();
    expect(companyIssue({ ...body, companyName: " " })).toBe("company");
    expect(companyIssue({ ...body, taxNumber: "234" })).toBe("tax");
    expect(companyIssue({ ...body, city: "X" })).toBe("city");
    expect(companyIssue({ ...body, acceptTerms: false })).toBe("consent");
  });
});
