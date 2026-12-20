"use client";

import { PackageOpen } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { buttonClass, Card, EmptyState, Spinner } from "@/components/ui";
import { messages, stageCopy, stageLabels } from "@/features/deliveries/messages";
import { stages, stageTime, type TrackedOrder } from "@/features/deliveries/stages";
import { StageActions, Timeline, useTracking } from "@/features/deliveries/Tracking";
import { RetryNote } from "@/features/overview/ApiContent";
import { useMember } from "@/features/session/SessionProvider";
import { formatDate, formatQty } from "@/lib/format";

const copy = {
  empty: "Açık siparişin yok",
  help: "Yeni siparişler burada görünür. Bu sırada gelen taleplere bakabilirsin.",
  inbox: "Talepleri gör",
  open: "Açık siparişler",
  all: "Açık siparişleri göster",
};

export function OrderCard({ order, readOnly, reload }: {
  order: TrackedOrder;
  readOnly: boolean;
  reload: () => void;
}) {
  const [saved, setSaved] = useState<TrackedOrder>();
  const current = saved && saved.history.length > order.history.length ? saved : order;
  const event = current.history.at(-1)!;
  return (
    <Card title={order.companyName} actions={
      <span className="text-xs text-muted">{order.isSample && stageCopy.sample + " · "}{order.orderId}</span>
    }>
      <p className="font-display text-lg">{order.materialName} · {formatQty(order.qty, order.unit)}</p>
      <p className="mt-1 text-[13px] text-muted">{messages.promised} · {formatDate(order.promisedDeliveryDate)}</p>
      <div className="my-5 rounded-lg bg-paper p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-1 text-sm">
          <strong>{stageLabels[event.stage]}</strong>
          <time dateTime={event.at} className="text-xs text-muted tabular-nums">{stageTime(event.at)}</time>
        </div>
        <div aria-hidden className="mt-3 flex gap-1">
          {stages.map((stage, index) => (
            <span key={stage} className={`h-1 flex-1 rounded-full ${index <= stages.indexOf(event.stage) ? "bg-ink" : "bg-line"}`} />
          ))}
        </div>
      </div>
      {!readOnly && <StageActions key={event.stage} order={current} onSaved={updated => { setSaved(updated); reload(); }} />}
      {saved && <p role="status" className="mt-2 text-xs text-muted">{stageCopy.saved}</p>}
      <details className="mt-5 border-t border-line pt-4">
        <summary className="cursor-pointer text-sm font-medium">{stageCopy.history}</summary>
        <div className="mt-4"><Timeline history={current.history} /></div>
      </details>
    </Card>
  );
}

export function SupplierOrders() {
  const orderId = useSearchParams()?.get("siparis");
  return <OrderList key={orderId} orderId={orderId} />;
}

function OrderList({ orderId }: { orderId?: string | null }) {
  const { me } = useMember();
  const { data, orders, error, reload, loading } = useTracking(orderId);
  if (loading && !data) return <Spinner />;
  return (
    <div className="space-y-5">
      {orderId && <Link href="/tedarikci/siparisler" className={buttonClass("secondary", "sm")}>{copy.all}</Link>}
      {error && <RetryNote error={error} retry={reload} />}
      {orders.length ? (
        <>
          {!orderId && <h2 className="text-sm">{copy.open} <span className="ml-1 font-medium text-accent">{orders.length}</span></h2>}
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {orders.map(order => <OrderCard key={order.orderId} order={order} readOnly={me.role === "viewer"} reload={reload} />)}
          </div>
        </>
      ) : !error && (
        <EmptyState icon={<PackageOpen size={32} />} title={copy.empty} text={copy.help}
          action={<Link href="/tedarikci/talepler" className={buttonClass("secondary")}>{copy.inbox}</Link>} />
      )}
    </div>
  );
}
