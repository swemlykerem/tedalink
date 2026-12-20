import { addDays } from "./dates";
import type { IsoDate, Material, ProfileWarning, Supplier } from "./types";

export function profileRisks(
  candidate: Supplier,
  failedSupplier: Supplier | undefined,
  material: Material,
  neededBy: IsoDate,
  today: IsoDate,
): ProfileWarning[] {
  const warnings: ProfileWarning[] = [];
  if (candidate.groupId && failedSupplier?.groupId && candidate.groupId === failedSupplier.groupId) {
    warnings.push({ kind: "sameGroup", message: "Duran tedarikçiyle aynı grup: o da etkilenebilir" });
  }
  if (candidate.zone && failedSupplier?.zone && candidate.zone === failedSupplier.zone) {
    warnings.push({ kind: "sameZone", message: "Aynı OSB'de" });
  }
  const required = material.requiredCertificates ?? [];
  for (const kind of required) {
    const certificate = candidate.certificates?.find(item => item.kind === kind);
    if (!certificate) continue;
    if (certificate.expiresOn < today) {
      warnings.push({ kind: "certExpired", message: "Sertifika süresi dolmuş" });
    } else if (certificate.expiresOn < neededBy) {
      warnings.push({
        kind: "certExpiresBeforeDelivery",
        message: "Sertifika teslimden önce bitiyor",
      });
    } else if (certificate.expiresOn <= addDays(neededBy, 30)) {
      warnings.push({
        kind: "certExpiresSoon",
        message: `${kind} ${certificate.expiresOn} tarihinde bitiyor`,
      });
    }
    if (certificate.source === "declared") {
      warnings.push({ kind: "certDeclared", message: "Sertifika beyana dayalı" });
    }
  }
  return warnings;
}
