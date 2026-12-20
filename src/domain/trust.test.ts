import { expect, it } from "vitest";
import { addDays } from "./dates";
import { canVerify, certificateStatus, requirementWarnings, trustBadge } from "./trust";
import type { Material, SupplierCertificate } from "./types";

const today = "2026-12-20";
const certificate: SupplierCertificate = {
  kind: "ISO 9001", source: "verified", number: "AB-2026/831", issuer: "Anadolu Belgelendirme",
  validFrom: "2025-01-01", expiresOn: addDays(today, 61),
};

it("counts active verified certificates only and warns through the final valid day", () => {
  const pending = { ...certificate, source: "declared" as const };
  expect(trustBadge([], today).status).toBe("empty");
  expect(trustBadge([pending], today)).toEqual({ status: "pending", count: 0 });
  expect(trustBadge([certificate, pending], today)).toEqual({ status: "verified", count: 1 });
  for (const days of [60, 0]) {
    expect(trustBadge([{ ...certificate, expiresOn: addDays(today, days) }, certificate], today))
      .toEqual({ status: "expiring", count: 2 });
  }
  expect(certificateStatus({ ...pending, expiresOn: today }, today)).toBe("pending");
  expect(trustBadge([{ ...certificate, expiresOn: addDays(today, -1) }, certificate], today))
    .toEqual({ status: "expired", count: 1 });
});

it("checks dates, issuer and certificate number before platform verification", () => {
  expect(canVerify(certificate, today)).toBe(true);
  for (const change of [{ number: "ABCD" }, { number: "!23" }, { issuer: " " },
    { validFrom: undefined }, { validFrom: "2026-02-30" }, { validFrom: "2027-01-02" },
    { expiresOn: "2026-12-19" }, { expiresOn: "2027-02-29" }]) {
    expect(canVerify({ ...certificate, ...change }, today)).toBe(false);
  }
});

it("adds missing requirements without repeating existing delivery warnings", () => {
  const material: Material = { id: "box", name: "Koli", category: "packaging", unit: "adet",
    unitWeightKg: 1, unitVolumeDm3: 1, requiresApproval: false, requiredCertificates: ["ISO 9001", "FSC"] };
  const neededBy = addDays(certificate.expiresOn, 1);
  expect(requirementWarnings([certificate], material, neededBy, today, [
    { kind: "certExpiresBeforeDelivery", message: "Sertifika teslimden önce bitiyor" },
  ])).toEqual(["FSC eksik"]);
  expect(requirementWarnings([certificate], material, neededBy, today, [])).toHaveLength(2);
  expect(requirementWarnings([certificate], material, certificate.expiresOn, today, [])).toEqual(["FSC eksik"]);
});
