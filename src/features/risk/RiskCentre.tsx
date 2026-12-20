"use client";

import { CircleCheck, ClipboardList } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { buttonClass, Card, EmptyState, InfoNote } from "@/components/ui";
import { Banner } from "@/features/home/Banner";
import { orderHref } from "@/features/deliveries/stages";
import { StageLabel, useTracking } from "@/features/deliveries/Tracking";
import { messages as home } from "@/features/home/messages";
import { assistantHref } from "@/features/overview/overview";
import { SupplierLink } from "@/features/suppliers/SupplierLink";
import type { OverviewResponse } from "@/lib/api-types";
import { formatDate, formatDays, formatQty, formatTry } from "@/lib/format";
import { messages as m } from "./messages";

export function downtimeLabel(costTry: number) {
  return costTry === 0 ? m.noDowntime : formatTry(costTry);
}

export function RiskCentre({ company, risks, kpis }: Pick<OverviewResponse, "company" | "risks" | "kpis">) {
  const hasCost = company.downtimeCostPerDayTry > 0;
  const { byId } = useTracking();
  const hasOrders = kpis.suppliersTracked > 0;
  const total = risks.reduce((sum, row) => row.covered ? sum : sum + row.expectedDowntimeCostTry, 0);

  // The header bell may navigate here before the overview finishes loading.
  useEffect(() => {
    if (window.location.hash === "#uyarilar") document.getElementById("uyarilar")?.scrollIntoView();
  }, []);

  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <Banner risks={risks} total={hasCost ? total : null} hasOrders={hasOrders} />
      <Card id="uyarilar" title={m.title} tone="plain" actions={
        <Link className="text-xs font-medium underline underline-offset-4" href="/stok">{m.stock}</Link>
      }>
        {!hasCost && (
          <div className="mx-5 mb-4 sm:mx-6">
            <InfoNote>
              {m.costPrompt}{" "}
              <Link className="font-medium underline underline-offset-4" href="/hesabim/ayarlar">{m.settings}</Link>
            </InfoNote>
          </div>
        )}
        {risks.length ? (
          <ul className="divide-y divide-line px-5 pb-5 sm:px-6 lg:max-h-[26rem] lg:overflow-y-auto lg:[scrollbar-width:thin]">
            {risks.map(row => {
              const plan = row.covered && row.planOrders?.[0];
              const stage = !row.covered && byId.get(row.orderId)?.history.at(-1);
              return (
                <li key={row.orderId} className="space-y-2 py-5 text-sm wrap-anywhere first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <SupplierLink id={row.supplierId} name={row.supplierName} />
                    {row.covered ? <span className="text-sm font-medium">{m.planCovered}</span> : row.expectedDelayDays === 0 ? (
                      <span className="text-sm text-muted">{m.noDowntime}</span>
                    ) : hasCost && <span className="text-lg font-light tabular-nums">
                      <span className="mr-2 text-xs text-muted">{m.estimate}</span>{formatTry(row.expectedDowntimeCostTry)}
                    </span>}
                  </div>
                  <p>{row.materialName} · {formatQty(row.qty, row.unit)}</p>
                  {stage && <p className="text-muted"><StageLabel event={stage} /></p>}
                  <p className="text-[13px]/5 text-muted">
                    {row.reason}
                    {!row.covered && row.expectedDelayDays === 0 && row.stockCoverDays !== null && ` ${m.covered(formatDate(row.downtimeFrom))}`}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {!row.covered && <div className="space-y-1 text-xs tabular-nums">
                      {row.stockCoverDays !== null && <p className="font-semibold">{m.lineStops(formatDate(row.downtimeFrom))}</p>}
                      {row.stockCoverDays !== null && row.source && <p className="text-muted">{m[row.source]}</p>}
                      {row.expectedDelayDays > 0 && <p className="text-muted">{m.delay(formatDays(row.expectedDelayDays))}</p>}
                    </div>}
                    <Link href={plan ? orderHref(plan.orderId) : assistantHref(row.prefill)} className={buttonClass("accent", "sm")}>
                      {plan ? home.trackOrder : home.plan}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={hasOrders ? <CircleCheck size={32} /> : <ClipboardList size={32} />}
            title={hasOrders ? home.noAlerts : m.noOrders}
            text={hasOrders ? home.noAlertsText : m.importText}
            action={<Link href={hasOrders ? "/deliveries" : "/ice-aktar"} className={buttonClass("secondary", "sm")}>
              {hasOrders ? home.allOrders : m.import}
            </Link>}
          />
        )}
      </Card>
    </div>
  );
}
