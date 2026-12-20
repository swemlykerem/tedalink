import { describe, expect, it } from "vitest";
import type { DeliveryRow } from "@/lib/api-types";
import { improveDispute, templateDispute } from "./dispute";

const row: DeliveryRow = {
  orderId: "po-65", companyName: "Örnek Alıcı", supplierId: "s-1", supplierName: "Örnek Tedarikçi",
  materialId: "m-1", materialName: "Oluklu koli", unit: "koli", qty: 1500, orderDate: "2026-11-10",
  promisedDeliveryDate: "2026-11-19", dispatchDate: "2026-11-18", deliveryDate: "2026-11-20",
  status: "delivered-late", lateDays: 1, quantityIssue: false, rejectedQty: 2, dispute: null,
};

describe("dispute text", () => {
  it("frames the draft with the record and never names the buyer", () => {
    const text = templateDispute(row, "teslim 19 kasımda yapıldı");
    expect(text).toContain("Sipariş 65");
    expect(text).not.toContain("po-65");
    expect(text).toContain("1.500 koli");
    expect(text).toContain("1 gün gecikme");
    expect(text).toContain("Teslim 19 kasımda yapıldı.");
    expect(text).not.toContain("Örnek Alıcı");
  });

  it("describes mismatches without exposing an imported order key", () => {
    const text = templateDispute({ ...row, orderId: "internal-key", quantityIssue: true }, "Miktar yanlış.");
    expect(text).not.toContain("internal-key");
    expect(text).toContain("miktarlar uyuşmuyor");
    expect(text).toContain("20 Kas 2026");
  });

  it("falls back to the template without an API key", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.EACHLABS_API_KEY;
    const result = await improveDispute(row, "ret yanlış");
    expect(result.aiUsed).toBe(false);
    expect(result.text).toContain("Ret yanlış.");
  });
});
