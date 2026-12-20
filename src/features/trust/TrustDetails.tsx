import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui";
import { certificateStatus, factoryProfile } from "@/domain/trust";
import type { IsoDate, Supplier, SupplierCertificate } from "@/domain/types";
import { formatDate } from "@/lib/format";
import { m } from "./messages";
import { tones } from "./TrustBadge";

export function CertificateDetails({ item, today, children }: {
  item: SupplierCertificate; today: IsoDate; children?: ReactNode;
}) {
  const status = certificateStatus(item, today);
  return (
    <div className="space-y-2 py-4 text-sm wrap-anywhere first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold">{item.kind === "other" ? item.otherName : item.kind}</h3>
        <Badge variant={tones[status]}>{m.status[status]}</Badge>
        {item.documentUrl && /^https?:\/\//i.test(item.documentUrl) && (
          <a className="inline-flex items-center gap-1 text-xs underline underline-offset-4"
            href={item.documentUrl} target="_blank" rel="noopener noreferrer">
            {m.document}<ExternalLink size={13} aria-hidden />
          </a>
        )}
      </div>
      <p>{[item.issuer, item.number].filter(Boolean).join(" · ")}</p>
      <p className="text-xs text-muted tabular-nums">
        {m.validity} · {item.validFrom ? formatDate(item.validFrom) : "—"} – {formatDate(item.expiresOn)}
      </p>
      {item.verifiedOn && (
        <p className="text-xs text-muted">{m.verifiedOn} · {formatDate(item.verifiedOn)} · {item.verifiedBy}</p>
      )}
      {children}
    </div>
  );
}

export function ProfileDetails({ supplier }: { supplier: Supplier }) {
  const profile = factoryProfile(supplier.location);
  const facts = [
    [m.founded, supplier.foundedYear], [m.employees, supplier.employeeRange],
    [m.sectors, profile?.sectors], [m.contact, [profile?.contactName, profile?.contactRole].filter(Boolean).join(" · ")],
    [m.capacity, profile?.capacity], [m.visitsLabel, profile && (profile.openToVisits ? m.open : m.closed)],
  ];
  return (
    <div className="space-y-4 text-sm wrap-anywhere">
      {profile?.about && <p className="whitespace-pre-line">{profile.about}</p>}
      <dl className="grid grid-cols-2 gap-4">
        {facts.map(([name, value], index) => (
          <div key={name} className={index > 1 ? "col-span-2" : ""}>
            <dt className="text-xs text-muted">{name}</dt>
            <dd className="mt-1">{value || m.missing}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
