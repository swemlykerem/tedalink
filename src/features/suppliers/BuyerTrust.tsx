"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import { Card } from "@/components/ui";
import { certificateId } from "@/domain/trust";
import type { IsoDate } from "@/domain/types";
import { useMember } from "@/features/session/SessionProvider";
import { TrustBadge } from "@/features/trust/TrustBadge";
import { CertificateDetails, ProfileDetails } from "@/features/trust/TrustDetails";
import { m as trust } from "@/features/trust/messages";
import type { SupplierDetailResponse } from "@/lib/api-types";
import { messages as m } from "./messages";

type DateProps = { children: (today: IsoDate) => ReactNode };

function MemberDate({ children }: DateProps) {
  const { me } = useMember();
  return children(me.today);
}

// The existing list and detail responses omit today. Use the signed-in shell's
// dataset date once mounted without a separate request for every card.
const subscribe = () => () => {};
export function BuyerDate({ children, today }: DateProps & { today?: IsoDate }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  if (today) return children(today);
  return mounted ? <MemberDate>{children}</MemberDate> : null;
}

type Props = Pick<SupplierDetailResponse, "supplier" | "companyScore" | "networkScore" | "disputes"> & { today: IsoDate };

export function BuyerTrust({ supplier, today, companyScore, networkScore, disputes }: Props) {
  const certificates = supplier.certificates ?? [];
  const score = companyScore?.score != null ? companyScore : networkScore;
  const accepted = disputes.filter(dispute => dispute.status === "accepted").length;
  return (
    <Card title={trust.title} actions={<TrustBadge today={today} certificates={certificates} />}>
      <dl className="mb-6 flex flex-wrap gap-x-10 gap-y-3 border-b border-line pb-5 text-sm">
        {[
          [score.scope === "company" ? m.companyScore : m.networkScore, score.score === null ? "—" : score.score + " / 100"],
          [m.deliveries, score.score === null ? "—" : score.deliveries.toLocaleString("tr-TR")],
          [trust.accepted, accepted],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted first-letter:uppercase">{label}</dt>
            <dd className="mt-1 text-xl font-light tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 divide-y divide-line">
          {certificates.map(item => (
            <CertificateDetails key={certificateId(item)} item={item} today={today} />
          ))}
          {!certificates.length && <p className="text-sm text-muted">{m.noCertificates}</p>}
        </div>
        <div className="min-w-0 rounded-lg bg-paper p-4">
          <h3 className="mb-3 text-xs font-semibold tracking-widest uppercase">{trust.profile}</h3>
          <ProfileDetails supplier={supplier} />
        </div>
      </div>
    </Card>
  );
}
