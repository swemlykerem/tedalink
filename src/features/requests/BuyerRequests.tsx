"use client";

import { CheckCircle2, Clock3, Inbox, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Breadcrumbs, Button, Chip, EmptyState, PageHeader, Spinner, buttonClass } from "@/components/ui";
import type { AvailabilityStatus } from "@/domain/types";
import { RetryNote } from "@/features/overview/ApiContent";
import type { BuyerRequestsResponse } from "@/lib/api-types";
import { useMember } from "@/features/session/SessionProvider";
import { apiJson, ApiRequestError, useApi } from "@/lib/client";
import { formatDate, formatQty, formatTry } from "@/lib/format";
import { isPartial, unitPrice, type ReplyDetails } from "./replies";
import { useRequestRefresh } from "./useRequestRefresh";

type Request = BuyerRequestsResponse["requests"][number] & ReplyDetails;
export type RequestTab = "all" | AvailabilityStatus;

const copy = {
  order: "Siparişi ver",
  confirm: "Siparişi onayla",
  cancel: "Vazgeç",
  converted: "Siparişe dönüştü · Sipariş",
  arrival: "Beklenen teslim",
  orderFailed: "Sipariş verilemedi. Tekrar dene.",
  expired: "Sevk tarihi geçti. Yeni bir talep gönder.",
  total: "toplam",
  ship: "sevk",
  partial: "Kısmen onaylandı",
  refresh: "Yenile",
  all: "Tümünü göster",
  compare: "Tedarik Asistanında incele",
  another: "Başka tedarikçi bul",
  remaining: (qty: string) => `Kalan ${qty} için ara`,
  sent: (date: string) => `${date} tarihinde gönderildi`,
  declined: (reason: string) => `Ret nedeni: ${reason}`,
};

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

function OrderAction({ request, today, reload }: { request: Request; today: string; reload: () => void }) {
  const { me } = useMember();
  const [review, setReview] = useState(false);
  const [placed, setPlaced] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const orderId = request.orderId ?? placed;
  if (orderId) return (
    <p role="status">
      <Link className="text-sm font-medium text-accent underline underline-offset-4"
        href={`/deliveries?siparis=${encodeURIComponent(orderId)}`}>{copy.converted} {orderId}</Link>
    </p>
  );
  if (me.role === "viewer" || !request.expectedArrival || !request.confirmedDispatchDate) return null;
  if (request.confirmedDispatchDate < today) return <p className="text-sm text-muted">{copy.expired}</p>;

  async function place() {
    setSaving(true);
    setError("");
    try {
      const result = await apiJson<{ orderId: string }>(
        `/api/availability-requests/${encodeURIComponent(request.id)}/order`, { method: "POST" },
      );
      setPlaced(result.orderId);
      reload();
    } catch (cause) {
      setError(cause instanceof ApiRequestError ? cause.message : copy.orderFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-[13px] text-muted">{copy.arrival} · {formatDate(request.expectedArrival)}</p>
      {review ? (
        <div className="rounded-lg bg-paper p-3">
          <p className="mb-2 text-sm font-semibold">{request.supplierName} · {request.materialName}</p>
          <div className="flex flex-wrap gap-2 md:justify-end">
            <Button variant="secondary" size="sm" disabled={saving}
              onClick={() => { setReview(false); setError(""); }}>{copy.cancel}</Button>
            <Button variant="accent" size="sm" loading={saving} onClick={place}>{copy.confirm}</Button>
          </div>
          {error && <p role="alert" className="mt-2 text-sm">{error}</p>}
        </div>
      ) : <Button variant="accent" size="sm" onClick={() => setReview(true)}>{copy.order}</Button>}
    </div>
  );
}

function RequestCard({ request, today, reload }: { request: Request; today: string; reload: () => void }) {
  const { label, variant, icon: Icon } = statusView[request.status];
  const partial = isPartial(request);
  const { materialId, neededBy, supplierId, unit } = request;
  const qty = partial ? request.qty - request.confirmedQty! : request.qty;
  const needsAlternative = partial || request.status === "declined";
  const query = new URLSearchParams({ materialId, qty: String(qty), neededBy });
  if (needsAlternative) query.set("excludeSupplierId", supplierId);
  return (
    <li className="rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 text-[12px] text-muted">
        <span>{copy.sent(formatDate(request.createdAt))}</span>
        <Badge variant={partial ? "warn" : variant}><Icon aria-hidden size={13} /> {partial ? copy.partial : label}</Badge>
      </div>
      <div className="grid gap-4 px-5 py-4 md:grid-cols-[1fr_1fr_1.8fr] md:items-center">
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
        <div className="space-y-2 md:text-right">
          {request.status === "confirmed" && (
            <p className="text-[13px] font-medium">
              {formatQty(request.confirmedQty ?? request.qty, unit)}
              {request.unitPriceTry && request.confirmedQty &&
                ` · ${unitPrice(request.unitPriceTry, unit)} · ${copy.total} ${formatTry(request.confirmedQty * request.unitPriceTry)}`}
              {" · "}{copy.ship}{" "}
              {request.confirmedDispatchDate ? formatDate(request.confirmedDispatchDate) : "—"}
            </p>
          )}
          {request.reason && <p className="text-[13px] text-muted">{copy.declined(request.reason)}</p>}
          {request.status === "confirmed" && request.unitPriceTry && (
            <OrderAction request={request} today={today} reload={reload} />
          )}
          {request.status !== "pending" && neededBy >= today && (!request.orderId || partial) && (
            <Link href={`/assistant?${query}`} className={buttonClass(request.status === "declined" ? "accent" : "secondary", "sm")}>
              {partial ? copy.remaining(formatQty(qty, unit)) : needsAlternative ? copy.another : copy.compare}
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
  useRequestRefresh(reload, !!data && !loading);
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
        actions={<>
          <Button variant="ghost" loading={loading} onClick={reload}>{copy.refresh}</Button>
          <Link href="/malzemeler" className={buttonClass("secondary")}>Yeni talep</Link>
        </>}
      />
      {loading && !data && <div className="grid place-items-center py-16"><Spinner /></div>}
      {error && <RetryNote error={error} retry={reload} />}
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
            <EmptyState icon={<Inbox size={36} strokeWidth={1.4} />} title="Bu durumda talep yok"
              text="Diğer taleplerini görmek için tümüne bak."
              action={<Button variant="secondary" onClick={() => setTab("all")}>{copy.all}</Button>} />
          ) : (
            <ul className="space-y-3">
              {shown.map((request) => <RequestCard key={request.id} request={request} today={data.today} reload={reload} />)}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
