"use client";

import { MessageSquareWarning } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Badge, buttonClass, Card, EmptyState } from "@/components/ui";
import { compareDates } from "@/domain/dates";
import { disputeOrder, type ReviewedDispute } from "@/features/suppliers/disputes";
import { formatDate, formatQty } from "@/lib/format";
import { disputeLabels, messages as m } from "./messages";

const colors = { open: "warn", accepted: "good", rejected: "bad" } as const;
const reply = "Alıcının ret gerekçesi";
const outcome = {
  open: "Alıcının kararını bekliyor.",
  accepted: "Bu kayıt puanından çıkarıldı.",
  rejected: "Bu kayıt puanında kalıyor.",
};

export function Disputes({ disputes, basisHref, reload }: {
  disputes: ReviewedDispute[]; basisHref: string; reload?: () => void;
}) {
  // The supplier layout shares its portal snapshot between pages.
  useEffect(() => {
    if (!reload) return;
    reload();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);
  if (!disputes.length) {
    return (
      <Card>
        <EmptyState icon={<MessageSquareWarning size={36} strokeWidth={1.4} />}
          title={m.noDisputes} text={m.disputeHint}
          action={<Link href={basisHref} className={buttonClass("secondary")}>{m.viewBasis}</Link>} />
      </Card>
    );
  }

  const newestFirst = [...disputes].reverse().sort((a, b) => compareDates(b.createdAt, a.createdAt));
  return (
    <ul className="space-y-4">
      {newestFirst.map(({ id, orderId, createdAt, text, status, reason, record }) => (
        <li key={id}>
          <Card title={disputeOrder(orderId)} actions={<Badge variant={colors[status]}>{disputeLabels[status]}</Badge>}>
            {record && <p className="mb-3 text-sm text-muted">
              {record.companyName} · {record.materialName} · {formatQty(record.qty, record.unit)}
              {record.deliveryDate && <> · {formatDate(record.deliveryDate)}</>}
            </p>}
            <p className="max-w-3xl text-[15px]/6 wrap-anywhere whitespace-pre-line">{text}</p>
            {reason && <div className="mt-3 rounded-lg bg-paper p-3 text-sm">
              <p className="font-semibold">{reply}</p>
              <p className="mt-1 wrap-anywhere whitespace-pre-line">{reason}</p>
            </div>}
            <div className="mt-4 flex flex-wrap items-center gap-3 text-[13px] text-muted">
              <time dateTime={createdAt}>{formatDate(createdAt)}</time>
              <span>{outcome[status]}</span>
              <Link href={basisHref} className="font-medium underline underline-offset-4">{m.viewBasis}</Link>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
