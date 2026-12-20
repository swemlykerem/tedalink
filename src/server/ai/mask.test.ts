import { describe, expect, it } from "vitest";
import { maskPersonalData } from "./mask";

describe("maskPersonalData", () => {
  it("masks e-mail addresses, phones, national ids and IBANs", () => {
    const text =
      "Ahmet'e ahmet.yilmaz@firma.com.tr ya da 0532 123 45 67 üzerinden ulaş; TC 12345678901, " +
      "IBAN TR12 0006 4000 0011 2345 6789 01";
    const masked = maskPersonalData(text);
    expect(masked).not.toMatch(/ahmet\.yilmaz@/);
    expect(masked).not.toMatch(/532 123/);
    expect(masked).not.toMatch(/12345678901/);
    expect(masked).not.toMatch(/0006 4000/);
    expect(masked).toContain("[e-posta]");
    expect(masked).toContain("[telefon]");
    expect(masked).toContain("[kimlik no]");
    expect(masked).toContain("[iban]");
  });

  it("keeps quantities and dates intact", () => {
    const text = "23 Aralık'a kadar 2.000 koli lazım, 40x30x30";
    expect(maskPersonalData(text)).toBe(text);
  });
});
