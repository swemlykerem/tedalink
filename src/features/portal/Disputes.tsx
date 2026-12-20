"use client";

import { MessageSquareWarning } from "lucide-react";
import Link from "next/link";
import { Badge, buttonClass, Card, EmptyState } from "@/components/ui";
import { compareDates } from "@/domain/dates";
import type { PortalResponse } from "@/lib/api-types";
import { formatDate } from "@/lib/format";
import { disputeLabels, messages as m } from "./messages";

const colors = { open: "warn", accepted: "good", rejected: "bad" } as const;

export function Disputes({ disputes, basisHref }: Pick<PortalResponse, "disputes"> & { basisHref: string }) {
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
      {newestFirst.map(({ id, orderId, createdAt, text, status }) => (
        <li key={id}>
          <Card title={`${m.order} ${orderId}`} actions={<Badge variant={colors[status]}>{disputeLabels[status]}</Badge>}>
            <p className="max-w-3xl text-[15px]/6 wrap-anywhere whitespace-pre-line">{text}</p>
            <time dateTime={createdAt} className="mt-4 block text-[13px] text-muted">{formatDate(createdAt)}</time>
          </Card>
        </li>
      ))}
    </ul>
  );
}
