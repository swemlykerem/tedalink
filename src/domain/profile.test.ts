import { describe, expect, it } from "vitest";
import { profileRisks } from "./profile";
import type { Material, Supplier } from "./types";

const material: Material = {
  id: "m-koli", name: "Koli", category: "packaging", unit: "koli", unitWeightKg: 1,
  unitVolumeDm3: 1, requiresApproval: false, requiredCertificates: ["ISO 9001"],
};
const supplier: Supplier = {
  id: "candidate", name: "Tedarikçi", location: { city: "Bursa", lat: 0, lon: 0 },
  categories: ["packaging"], isSoleProprietorship: false,
};
const today = "2026-12-20";
const neededBy = "2026-12-23";

describe("profileRisks", () => {
  it("reports shared group and zone only when both suppliers have matching values", () => {
    const failed: Supplier = { ...supplier, groupId: "g1", zone: "OSB" };
    expect(profileRisks({ ...supplier, groupId: "g1", zone: "OSB" }, failed, material, neededBy, today)
      .map(warning => warning.kind)).toEqual(["sameGroup", "sameZone"]);
    expect(profileRisks(supplier, undefined, material, neededBy, today)).toEqual([]);
  });

  it("marks expiry on neededBy as expired and 30 days after as soon", () => {
    const expires = (expiresOn: string) => ({ ...supplier, certificates: [{
      kind: "ISO 9001" as const, expiresOn, source: "verified" as const,
    }] });
    expect(profileRisks(expires("2026-12-22"), undefined, material, neededBy, today)[0].kind)
      .toBe("certExpiresBeforeDelivery");
    expect(profileRisks(expires("2027-01-22"), undefined, material, neededBy, today)[0].kind)
      .toBe("certExpiresSoon");
    expect(profileRisks(expires("2027-01-23"), undefined, material, neededBy, today)).toEqual([]);
  });

  it("separates already expired certificates from ones expiring before delivery", () => {
    const expires = (expiresOn: string) => ({ ...supplier, certificates: [{
      kind: "ISO 9001" as const, expiresOn, source: "verified" as const,
    }] });
    expect(profileRisks(expires("2026-12-19"), undefined, material, neededBy, today)[0].kind)
      .toBe("certExpired");
    expect(profileRisks(expires("2026-12-22"), undefined, material, neededBy, today)[0])
      .toEqual({ kind: "certExpiresBeforeDelivery", message: "Sertifika teslimden önce bitiyor" });
  });

  it("notes declared certificates and ignores verified or unrelated certificates", () => {
    const declared = { ...supplier, certificates: [{
      kind: "ISO 9001" as const, expiresOn: "2027-12-31", source: "declared" as const,
    }] };
    expect(profileRisks(declared, undefined, material, neededBy, today).map(warning => warning.kind))
      .toContain("certDeclared");
    expect(profileRisks({ ...supplier, certificates: [] }, undefined, material, neededBy, today)).toEqual([]);
  });
});
