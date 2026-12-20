"use client";

import { ChevronRight, TriangleAlert } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useState } from "react";
import { RetryNote } from "@/features/overview/ApiContent";
import { Badge, DataTable, type Column } from "@/components/ui";
import { SupplierLink } from "@/features/suppliers/SupplierLink";
import type { DeliveryRow, DeliveryStatus } from "@/lib/api-types";
import { formatDate, formatQty } from "@/lib/format";
import { currentDeliveries, deliveryWarning } from "./filters";
import { messages as m, stageCopy, statuses, supplyLabels } from "./messages";
import { OrderDetail } from "./OrderDetail";
import { timeline, type TrackedOrder } from "./stages";
import { StageLabel, useTracking } from "./Tracking";

export function StatusBadge({ status, supplyStatus }: { status: DeliveryStatus; supplyStatus?: DeliveryRow["supplyStatus"] }) {
  const { label, variant } = statuses[status];
  return <Badge variant={variant}>{supplyStatus ? supplyLabels[supplyStatus] : label}</Badge>;
}

function OrderDate({ date }: { date: string | null }) {
  return date ? <time className="whitespace-nowrap" dateTime={date}>{formatDate(date)}</time> : "—";
}

const columns: Column<DeliveryRow>[] = [
  { key: "orderId", header: m.order, render: (row) => <span className="whitespace-nowrap">{row.orderId}</span> },
  {
    key: "supplierName", header: m.supplier,
    render: (row) => <SupplierLink id={row.supplierId} name={row.supplierName} />,
  },
  { key: "materialName", header: m.material },
  {
    key: "qty", header: m.quantity, align: "right",
    render: (row) => <span className="whitespace-nowrap">{formatQty(row.qty, row.unit)}</span>,
  },
  { key: "promisedDeliveryDate", header: m.promised, render: (row) => <OrderDate date={row.promisedDeliveryDate} /> },
  { key: "dispatchDate", header: m.dispatch, render: (row) => <OrderDate date={row.dispatchDate} /> },
  { key: "deliveryDate", header: m.delivery, render: (row) => <OrderDate date={row.deliveryDate} /> },
  { key: "status", header: m.status, render: (row) => (
    <StatusBadge status={row.status} supplyStatus={row.deliveryDate ? undefined : row.supplyStatus} />
  ) },
  { key: "lateDays", header: m.delay, align: "right" },
  {
    key: "issues", header: m.issues, align: "center",
    render: (row) => {
      if (row.status !== "delivered" && row.status !== "delivered-late") return "—";
      const warning = deliveryWarning(row);
      return warning ? (
        <span role="img" aria-label={warning} title={warning} className="inline-flex text-amber-700">
          <TriangleAlert aria-hidden="true" size={18} />
        </span>
      ) : <span className="whitespace-nowrap text-muted">{m.noIssues}</span>;
    },
  },
];

export function DeliveryTable({ rows, emptyText = m.empty }: { rows: DeliveryRow[]; emptyText?: string }) {
  const tracking = useTracking();
  return <TrackedDeliveryTable rows={currentDeliveries(rows, tracking.byId)} emptyText={emptyText} tracking={tracking} />;
}

export function TrackedDeliveryTable({ rows, emptyText = m.empty, tracking, emptyState }: {
  rows: DeliveryRow[]; emptyText?: string; tracking: ReturnType<typeof useTracking>; emptyState?: ReactNode;
}) {
  const { byId, orders, reload, loading, error, data } = tracking;
  const [selected, setSelected] = useState<TrackedOrder>();
  const linkedId = useSearchParams()?.get("siparis");
  const linked = linkedId && rows.some(row => row.orderId === linkedId) ? byId.get(linkedId) : undefined;
  const detail = selected ? byId.get(selected.orderId) ?? selected : linked;
  function closeDetail() {
    setSelected(undefined);
    if (linkedId) {
      const url = new URL(window.location.href);
      url.searchParams.delete("siparis");
      window.history.replaceState(null, "", url);
    }
  }
  const samples = orders.filter(o => o.isSample && rows.some(r => r.supplierId === o.supplierId));
  const openDetail = (order: TrackedOrder) => (
    <button type="button" aria-haspopup="dialog" onClick={() => setSelected(order)}
      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-2 hover:border-ink">
      <span className="sr-only">{stageCopy.details} {order.orderId} · </span>
      <StageLabel event={order.history.at(-1)!} />
      <ChevronRight size={14} aria-hidden />
    </button>
  );
  const withStage: Column<DeliveryRow>[] = [
    ...columns.slice(0, 2),
    { key: "stage", header: stageCopy.stage, render: row => {
      if (!data && !row.deliveryDate) return loading ? <span aria-label={stageCopy.loading}>…</span> : "—";
      return openDetail(byId.get(row.orderId) ?? { ...row, isSample: false, history: timeline(row) });
    } },
    ...columns.slice(2),
  ];
  return (
    <>
      {error && <RetryNote error={error} retry={reload} />}
      {samples.map(order => (
        <div key={order.orderId} className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper p-4 text-sm">
          <div>
            <p className="text-xs font-medium text-muted">{stageCopy.sample} · {order.orderId}</p>
            <p className="mt-1">{order.supplierName} · {order.materialName} · {formatQty(order.qty, order.unit)}</p>
          </div>
          {openDetail(order)}
        </div>
      ))}
      {rows.length || !emptyState
        ? <DataTable columns={withStage} rows={rows} rowKey={row => row.orderId} emptyText={emptyText} />
        : emptyState}
      {detail && <OrderDetail order={detail} onClose={closeDetail} reload={reload}
        supplyStatus={rows.find(row => row.orderId === detail.orderId)?.supplyStatus} />}
    </>
  );
}
