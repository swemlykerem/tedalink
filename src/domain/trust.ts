import { addDays } from "./dates";
import type { CertificateKind, IsoDate, Location, Material, ProfileWarning, SupplierCertificate } from "./types";

export const certificateKinds = [
  "ISO 9001", "ISO 14001", "IATF 16949", "ISO 45001", "FSC", "TSE", "CE", "other",
] as const satisfies readonly CertificateKind[];

export type TrustProfile = {
  sectors: string;
  contactName: string;
  contactRole: string;
  capacity: string;
  openToVisits: boolean;
  about: string;
};

// Keep the public factory profile in an existing supplier JSON column so it
// survives removal of the last certificate. Year and headcount have columns.
export type FactoryLocation = Location & { trustProfile?: TrustProfile };

export function factoryProfile(location: FactoryLocation) {
  return location.trustProfile;
}

export const platformVerifier = "Platform";
// Original portal records predate certificate IDs and have one entry per kind.
export const certificateId = (certificate: SupplierCertificate) => certificate.id ?? certificate.kind;
// Hex escapes keep slash and hyphen literal in both JS and HTML pattern character classes.
export const numberPattern = /^(?=.*[0-9])[A-Za-z0-9][A-Za-z0-9._\x2f\x2d]{2,62}[A-Za-z0-9]$/;

export function canVerify(certificate: SupplierCertificate, today: IsoDate) {
  const { number, issuer, validFrom, expiresOn } = certificate;
  const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && addDays(date, 0) === date;
  return !!(number && numberPattern.test(number) && issuer?.trim() && validFrom &&
    validDate(validFrom) && validDate(expiresOn) && validFrom < expiresOn &&
    validFrom <= today && today <= expiresOn);
}

export function certificateStatus(certificate: SupplierCertificate, today: IsoDate) {
  if (certificate.expiresOn < today) return "expired";
  if (certificate.source === "declared" || (certificate.validFrom && certificate.validFrom > today)) return "pending";
  return certificate.expiresOn <= addDays(today, 60) ? "expiring" : "verified";
}

export function trustBadge(certificates: SupplierCertificate[], today: IsoDate) {
  const statuses = certificates.map(c => certificateStatus(c, today));
  const count = statuses.filter(status => status === "verified" || status === "expiring").length;
  if (statuses.includes("expired")) return { status: "expired", count } as const;
  if (statuses.includes("expiring")) return { status: "expiring", count } as const;
  return { status: count ? "verified" : statuses.length ? "pending" : "empty", count } as const;
}

// Supplement card copy only. The recommendation engine uses its original warnings for ranking.
export function requirementWarnings(certificates: SupplierCertificate[], material: Material,
  neededBy: IsoDate, today: IsoDate, existing: ProfileWarning[]) {
  const warnings: string[] = [];
  for (const kind of material.requiredCertificates ?? []) {
    const certificate = certificates.find(c => c.kind === kind);
    const label = kind === "other" ? "Diğer sertifika" : kind;
    if (!certificate) {
      warnings.push(`${label} eksik`);
    } else if (certificate.validFrom && certificate.validFrom > neededBy) {
      warnings.push(`${label} teslimde henüz geçerli değil`);
    } else if (certificate.expiresOn < neededBy) {
      const reason = certificate.expiresOn < today ? "certExpired" : "certExpiresBeforeDelivery";
      if (!existing.some(w => w.kind === reason)) {
        warnings.push(reason === "certExpired" ? `${label} süresi dolmuş` : `${label} teslimden önce bitiyor`);
      }
    }
  }
  return warnings;
}
