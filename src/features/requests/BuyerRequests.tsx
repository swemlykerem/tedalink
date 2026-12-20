"use client";

import { CheckCircle2, Clock3, Inbox, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Breadcrumbs, Button, Chip, EmptyState, InfoNote, PageHeader, Spinner, buttonClass } from "@/components/ui";
import type { AvailabilityStatus } from "@/domain/types";
import type { BuyerRequestsResponse } from "@/lib/api-types";
import { useApi } from "@/lib/client";
import { formatDate, formatQty } from "@/lib/format";

type Request = BuyerRequestsResponse["requests"][number];
export type RequestTab = "all" | AvailabilityStatus;

const tabs: { id: RequestTab; label: string }[] = [
  { id: "all", label: "Tümü" },
  { id: "pending", label: "Yanıt bekleyen" },
  { id: "confirmed", label: "Onaylanan" },
  { id: "declined", label: "Reddedilen" },
];

export function countByTab(requests: readonly Request[]): Record<RequestTab, number> {
  const counts: Record<RequestTab, number> = { all: requests.length, pending: 0, confirmed: 0, declined: 0 };
  for (const request of requests) counts[request.status]++;
  return counts;
}

export const inTab = (requests: readonly Request[], tab: RequestTab) =>
  tab === "all" ? [...requests] : requests.filter((request) => request.status === tab);

const statusView: Record<AvailabilityStatus, { label: string; variant: "warn" | "good" | "bad"; icon: typeof Clock3 }> = {
  pending: { label: "Yanıt bekliyor", variant: "warn", icon: Clock3 },
  confirmed: { label: "Onaylandı", variant: "good", icon: CheckCircle2 },
  declined: { label: "Reddedildi", variant: "bad", icon: XCircle },
};

function RequestCard({ request }: { request: Request }) {
  const { label, variant, icon: Icon } = statusView[request.status];
  return (
    <li className="rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 text-[12px] text-muted">
        <span>{formatDate(request.createdAt)} tarihinde gönderildi · Talep no {request.id}</span>
        <Badge variant={variant}><Icon aria-hidden size={13} /> {label}</Badge>
      </div>
      <div className="grid gap-4 px-5 py-4 md:grid-cols-[1.2fr_1fr_auto] md:items-center">
        <div className="space-y-1">
          <Link href={`/suppliers/${encodeURIComponent(request.supplierId)}`} className="font-semibold hover:underline">
            {request.supplierName}
          </Link>
          <p className="text-[13px] text-muted">{request.city}</p>
        </div>
        <div className="space-y-1 text-sm">
          <Link href={`/malzeme/${encodeURIComponent(request.materialId)}`} className="hover:underline">
            {request.materialName}
          </Link>
          <p className="text-[13px] text-muted">
            {formatQty(request.qty, request.unit)} · İhtiyaç {formatDate(request.neededBy)}
          </p>
        </div>
        <div className="md:text-right">
          {request.status === "confirmed" && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-[13px] text-emerald-900">
              {formatQty(request.confirmedQty ?? request.qty, request.unit)} · Sevk{" "}
              {request.confirmedDispatchDate ? formatDate(request.confirmedDispatchDate) : "—"}
            </p>
          )}
          {request.status === "declined" && (
            <Link href={`/malzeme/${encodeURIComponent(request.materialId)}`} className={buttonClass("accent", "sm")}>
              Başka tedarikçi bul
            </Link>
          )}
          {request.status === "pending" && <p className="text-[13px] text-muted">Tedarikçinin yanıtı bekleniyor</p>}
        </div>
      </div>
    </li>
  );
}

export function BuyerRequests() {
  const { data, loading, error, reload } = useApi<BuyerRequestsResponse>("/api/availability-requests");
  const [tab, setTab] = useState<RequestTab>("all");
  const requests = data?.requests ?? [];
  const counts = countByTab(requests);
  const shown = inTab(requests, tab);

  return (
    <>
      <PageHeader
        title="Taleplerim"
        subtitle="Tedarikçilere gönderdiğin müsaitlik ve teklif talepleri, yanıtlarıyla."
        trail={<Breadcrumbs items={[{ href: "/uretici", label: "Ana Sayfa" }, { label: "Taleplerim" }]} />}
        actions={<Link href="/malzemeler" className={buttonClass("secondary")}>Yeni talep</Link>}
      />
      {loading && !data && <div className="grid place-items-center py-16"><Spinner /></div>}
      {error && !data && (
        <InfoNote>
          <span role="alert" className="flex flex-wrap items-center gap-3">
            {error}
            <Button size="sm" variant="secondary" onClick={reload}>Tekrar dene</Button>
          </span>
        </InfoNote>
      )}
      {data && requests.length === 0 && (
        <EmptyState
          icon={<Inbox size={44} strokeWidth={1.3} />}
          title="Henüz talep göndermedin"
          text="Malzemeleri karşılaştır, uygun teklifleri talep sepetine ekle ve tek seferde gönder."
          action={<Link href="/malzemeler" className={buttonClass("accent")}>Malzemelere göz at</Link>}
        />
      )}
      {data && requests.length > 0 && (
        <div className="space-y-5">
          <div role="group" aria-label="Talep durumu" className="flex flex-wrap gap-2">
            {tabs.map(({ id, label }) => (
              <Chip key={id} active={tab === id} onClick={() => setTab(id)}>
                {label} <span className="tabular-nums opacity-70">{counts[id]}</span>
              </Chip>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">Bu durumda talep yok.</p>
          ) : (
            <ul className="space-y-3">
              {shown.map((request) => <RequestCard key={request.id} request={request} />)}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
