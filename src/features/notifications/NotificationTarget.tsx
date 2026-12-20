"use client";

import Link from "next/link";
import { useEffect } from "react";
import { buttonClass, Card, InfoNote, PageHeader, Spinner } from "@/components/ui";
import { ApiContent, RetryNote } from "@/features/overview/ApiContent";
import { assistantHref } from "@/features/overview/overview";
import { Disputes } from "@/features/portal/Disputes";
import { Requests } from "@/features/portal/Requests";
import { isPartial, type ReplyDetails } from "@/features/requests/replies";
import { useSupplierArea } from "@/features/supplier-area/SupplierContext";
import { SupplierDetail } from "@/features/suppliers/SupplierDetailPage";
import type { BuyerRequestsResponse, OverviewResponse, SupplierDetailResponse } from "@/lib/api-types";
import { formatDate, formatQty } from "@/lib/format";
import { messages as m } from "./messages";

type Props = { path: string; id: string };
const missing = <InfoNote>{m.missing}</InfoNote>;

function Incoming({ path, id }: Props) {
  const { portal, reload, error, loading } = useSupplierArea();
  // A poll can discover a new request before the shared supplier snapshot does.
  useEffect(() => { reload(); }, [reload, id]);
  if (error) return <RetryNote error={error} retry={reload} />;
  const wait = loading || !portal ? <Spinner /> : missing;
  if (!portal) return wait;
  if (path === "/tedarikci/talepler") {
    const requests = portal.requests.filter(r => r.id === id);
    return requests.length
      ? <Requests requests={requests} today={portal.today} reload={reload} scoreHref="/tedarikci/puan" />
      : wait;
  }
  const disputes = portal.disputes.filter(d => d.id === id);
  return disputes.length ? <Disputes disputes={disputes} basisHref="/tedarikci/puan#dayanak" /> : wait;
}

function Answer({ request }: { request: BuyerRequestsResponse["requests"][number] & ReplyDetails }) {
  if (request.status === "pending") return missing;
  const status = isPartial(request) ? m.partial : m[request.status];
  return (
    <Card title={request.supplierName}>
      <div className="space-y-2 text-sm">
        <p>{request.materialName} · {formatQty(request.qty, request.unit)}</p>
        <p className="text-muted">{m.sent} {formatDate(request.createdAt)} · {m.needed} {formatDate(request.neededBy)}</p>
        <p className="font-semibold">
          {status}
          {request.confirmedQty !== undefined && ` · ${formatQty(request.confirmedQty, request.unit)}`}
          {request.confirmedDispatchDate && ` · ${m.dispatch} ${formatDate(request.confirmedDispatchDate)}`}
          {request.reason && ` · ${request.reason}`}
        </p>
      </div>
    </Card>
  );
}

// The list pages have no row anchors. Resolve the record ID against their own scoped
// endpoints so the link works even after navigation, filtering, or a hard reload.
export default function NotificationTarget({ path, id }: Props) {
  const all = <Link href={path} className={buttonClass("secondary", "sm")}>{m.back}</Link>;
  if (path.startsWith("/suppliers/")) {
    return (
      <ApiContent<SupplierDetailResponse> path={`/api${path}`}>
        {(data, reload) => {
          const disputes = data.disputes.filter(d => d.id === id);
          return <>
            <div className="mb-4">{all}</div>
            {disputes.length ? <SupplierDetail {...data} disputes={disputes} reload={reload} /> : missing}
          </>;
        }}
      </ApiContent>
    );
  }
  const risk = path === "/uretici";
  return (
    <>
      <PageHeader title={risk ? m.risk : path.endsWith("/talepler") ? m.request : m.dispute} actions={all} />
      {path.startsWith("/tedarikci/") ? <Incoming path={path} id={id} /> : risk ? (
        <ApiContent<OverviewResponse> path="/api/overview">
          {data => {
            const row = data.risks.find(r => r.orderId === id);
            return row ? (
              <Card id="uyarilar" title={row.supplierName}>
                <div className="space-y-3 text-sm">
                  <p>{row.materialName} · {formatQty(row.qty, row.unit)}</p>
                  <p>{row.reason}</p>
                  <p className="text-muted">{m.expected} {formatDate(row.expectedArrival)}</p>
                  <Link href={assistantHref(row.prefill)} className={buttonClass("accent", "sm")}>{m.plan}</Link>
                </div>
              </Card>
            ) : missing;
          }}
        </ApiContent>
      ) : (
        <ApiContent<BuyerRequestsResponse> path="/api/availability-requests">
          {data => {
            const request = data.requests.find(r => r.id === id);
            return request ? <Answer request={request} /> : missing;
          }}
        </ApiContent>
      )}
    </>
  );
}
