"use client";

import { TriangleAlert } from "lucide-react";
import { Badge, DataTable, type Column } from "@/components/ui";
import { SupplierLink } from "@/features/suppliers/SupplierLink";
import type { DeliveryRow, DeliveryStatus } from "@/lib/api-types";
import { formatDate, formatQty } from "@/lib/format";
import { deliveryWarning } from "./filters";
import { messages as m, statuses } from "./messages";

export function StatusBadge({ status }: { status: DeliveryStatus }) {
  const { label, variant } = statuses[status];
  return <Badge variant={variant}>{label}</Badge>;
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
  { key: "status", header: m.status, render: (row) => <StatusBadge status={row.status} /> },
  { key: "lateDays", header: m.delay, align: "right" },
  {
    key: "issues", header: m.issues, align: "center",
    render: (row) => {
      const warning = deliveryWarning(row);
      return warning ? (
        <span role="img" aria-label={warning} title={warning} className="inline-flex text-amber-700">
          <TriangleAlert aria-hidden="true" size={18} />
        </span>
      ) : "—";
    },
  },
];

export function DeliveryTable({ rows, emptyText = m.empty }: { rows: DeliveryRow[]; emptyText?: string }) {
  return <DataTable columns={columns} rows={rows} rowKey={(row) => row.orderId} emptyText={emptyText} />;
}
