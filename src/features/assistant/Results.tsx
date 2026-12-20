"use client";

import { SearchX } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { addDays } from "@/domain/dates";
import { Badge, buttonClass, Card, EmptyState, InfoNote } from "@/components/ui";
import { compareWithWaiting } from "@/domain/plan-b";
import type { Baseline, Candidate, IsoDate, Material } from "@/domain/types";
import { orderHref } from "@/features/deliveries/stages";
import { OfferCard } from "@/features/store/OfferCard";
import { freightMinimum } from "@/features/store/messages";
import type { RecommendResponse, SupplierListItem } from "@/lib/api-types";
import { formatDate, formatDays, formatPercent, formatQty, formatTry } from "@/lib/format";
import { comparisonBars, matchingPlans, savingTry } from "./helpers";
import { messages as m } from "./messages";

function Calculation({ candidate, today }: { candidate: Candidate; today: IsoDate }) {
  const { leadTime, freight, supplierName } = candidate;
  const { prepDaysP50, prepDaysP80, transitDays, transitSamples, totalDaysP50, totalDaysP80 } = leadTime;
  const { confirmedDispatchDate, samples, basis } = leadTime;
  const { breakdown, costTry, returnLoad, loadShare, trips } = freight;
  const minimum = freightMinimum(freight);
  const arrival = formatDate(addDays(today, totalDaysP50));
  const range = totalDaysP80 === totalDaysP50 ? arrival : `${arrival} – ${formatDate(addDays(today, totalDaysP80))}`;
  const lines = Object.keys(m.costs) as (keyof typeof m.costs)[];
  return (
    <details>
      <summary className="cursor-pointer font-medium text-ink">
        {m.how}<span className="sr-only"> · {supplierName}</span>
      </summary>
      <div className="mt-2 grid gap-3 rounded-lg bg-paper p-3 tabular-nums">
        <div>
          <p className="font-semibold">{m.arrival} · {range}</p>
          <p>{m.preparation} · {m.workingDays(prepDaysP50, prepDaysP80)}</p>
          <p className="text-muted">{m.percentiles}</p>
          <p className="text-muted">
            {confirmedDispatchDate
              ? m.confirmedPrep(formatDate(confirmedDispatchDate), basis === "history" ? samples : 0)
              : basis === "history" ? m.history(samples) : m.stated}
          </p>
          <p className="mt-1">{m.transit} · {formatDays(transitDays)} · {m.route(transitSamples ?? 0)}</p>
        </div>
        {breakdown && (
          <div className="border-t border-line pt-2">
            <p className="font-semibold">{m.cost}</p>
            {minimum && <p>{minimum}</p>}
            <p className="text-muted">
              {returnLoad ? m.loadedReturn : m.emptyReturn} · {loadShare !== undefined && loadShare < 1
                ? m.share(loadShare < 0.01 ? `<${formatPercent(0.01)}` : formatPercent(loadShare)) : m.trips(trips ?? 1)}
            </p>
            <dl className="mt-2 grid gap-1">
              {lines.map(key => key === "minimumAdjustment" && !breakdown[key] ? null : (
                <div key={key} className="flex justify-between gap-3">
                  <dt>{m.costs[key]}</dt>
                  <dd className="whitespace-nowrap">{formatTry(breakdown[key])}</dd>
                </div>
              ))}
              <div className="mt-1 flex justify-between gap-3 border-t border-line pt-2 font-semibold">
                <dt>{m.sum}</dt>
                <dd>{formatTry(costTry)}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </details>
  );
}

function CostBar({ label, detail, value, share, tone, grown }: {
  label: string; detail: string; value: number; share: number; tone: "bad" | "good"; grown: boolean;
}) {
  const fill = tone === "bad" ? "bg-rose-400" : "bg-emerald-500";
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <div>
          <p className="font-semibold">{label}</p>
          <p className="text-xs text-muted">{m.barCost}</p>
        </div>
        <span className="font-light tabular-nums text-[18px]">{formatTry(value)}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-white ring-1 ring-line ring-inset">
        <div
          className={`h-full rounded-full ${fill} origin-left transition-[scale] duration-700 ease-[cubic-bezier(0.2,0,0,1)]`}
          style={{ width: `${Math.max(share * 100, 2)}%`, scale: grown ? "1 1" : "0 1" }}
        />
      </div>
      <p className="text-xs text-muted">{detail}</p>
    </div>
  );
}

function Comparison({ baseline, best, wait }: { baseline: Baseline; best: Candidate; wait: boolean }) {
  const saving = savingTry(baseline.expectedDowntimeCostTry, best.expectedDowntimeCostTry, best.freight.costTry);
  const bars = comparisonBars(baseline.expectedDowntimeCostTry, best.expectedDowntimeCostTry, best.freight.costTry);
  // Bars grow once after mount; with reduced motion they are drawn at full length at once.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <section className="banner-grid enter-up rounded-2xl border border-line bg-paper p-5 sm:px-8 sm:py-7">
      <div className="grid items-center gap-6 lg:grid-cols-[1fr_1.4fr] lg:gap-10">
        {wait ? (
          <div>
            <h2 className="font-display text-2xl">{bars.wait === bars.plan ? m.equal : m.cheaper}</h2>
            <p className="mt-2 text-sm tabular-nums">
              {m.comparison(baseline.supplierName, formatTry(bars.wait), formatTry(bars.plan))}
            </p>
          </div>
        ) : (
          <div>
            <h2 className="text-xs font-semibold tracking-[0.12em] text-accent uppercase">{m.saving}</h2>
            <p className="my-1 font-display text-[34px] tracking-tight tabular-nums sm:text-[44px]">
              ≈ {formatTry(saving)}
            </p>
            <p className="text-sm text-muted">{m.difference}</p>
          </div>
        )}
        <div className="grid gap-4 rounded-xl border border-line bg-white/80 p-4 sm:p-5">
          <CostBar label={`${baseline.supplierName} ${m.waiting}`} tone={wait ? "good" : "bad"} grown={grown}
            value={bars.wait} share={bars.waitShare}
            detail={`${formatDays(Math.round(baseline.expectedDelayDays * 10) / 10)} ${m.delay} · ${m.noFreight}`} />
          <CostBar label={`${best.supplierName} ${m.with}`} tone={wait ? "bad" : "good"} grown={grown}
            value={bars.plan} share={bars.planShare}
            detail={`${formatPercent(best.onTimeProbability)} ${m.timely}`} />
          <dl className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-line pt-3 text-sm">
            <dt className="text-muted">{m.totalCost(best.supplierName)}</dt>
            <dd className="font-semibold tabular-nums">
              {best.expectedTotalCostTry === null ? m.quoteRequired : formatTry(best.expectedTotalCostTry)}
            </dd>
          </dl>
        </div>
      </div>
    </section>
  );
}

type ResultsProps = {
  recommendation: RecommendResponse["recommendation"];
  today: IsoDate;
  material: Material;
  suppliers?: Pick<SupplierListItem, "id" | "companyType" | "certificates">[];
};
// items-start: opening one card's details must not stretch the other cards in its row.
const grid = "grid items-start gap-x-4 gap-y-7 pt-3 md:grid-cols-2 lg:grid-cols-3";

export function Results({ recommendation, today, material, suppliers }: ResultsProps) {
  const placed = !!recommendation?.planOrders?.length && (
    <InfoNote>
      {m.placed} {recommendation.planOrders.map(order => (
        <Link key={order.orderId} href={orderHref(order.orderId)} className="mr-1 font-medium underline underline-offset-4">
          {m.order(order.supplierName, formatQty(order.qty, material.unit), order.orderId)}
        </Link>
      ))}
    </InfoNote>
  );
  const stock = recommendation && recommendation.stockCoverDays !== null && (
    <InfoNote>{m.stock(formatDays(recommendation.stockCoverDays), formatDate(recommendation.downtimeFrom))}</InfoNote>
  );
  if (!recommendation?.candidates.length) {
    return (
      <Card>
        {placed}
        {stock}
        <EmptyState icon={<SearchX size={36} />} title={m.noCandidates} text={m.tryAgain}
          action={<a href="#ihtiyac" className={buttonClass("secondary")}>{m.edit}</a>} />
      </Card>
    );
  }

  const { baseline, candidates, request, rationale, aiUsed } = recommendation;
  const comparison = compareWithWaiting(recommendation);
  const plans = matchingPlans(recommendation, today);
  const firstMatches = plans.includes(candidates[0]);
  const profiles = new Map(suppliers?.map(supplier => [supplier.id, supplier]));
  function offer(candidate: Candidate, index: number) {
    // Cards come in one after another, 100 ms apart, the first time the result appears.
    return (
      <div key={candidate.supplierId} className="enter-up relative grid" style={{ animationDelay: `${(index % 3) * 100 + 100}ms` }}>
        <OfferCard candidate={candidate} request={request} companyType={profiles.get(candidate.supplierId)?.companyType}
          certificates={profiles.get(candidate.supplierId)?.certificates}
          rank={comparison?.wait || !firstMatches ? undefined : index + 1}
          freightDetails={<Calculation candidate={candidate} today={today} />}
          today={today} material={material} />
        {!comparison?.wait && !plans.length && index === 0 && (
          <span className="absolute -top-2.5 left-4 rounded-md bg-ink px-2.5 py-1 text-xs font-medium text-white">
            {m.bestOption}
          </span>
        )}
      </div>
    );
  }

  return (
    <>
      {placed}
      {stock}
      {baseline && comparison && <Comparison baseline={baseline} best={comparison.alternative} wait={comparison.wait} />}
      {rationale && (
        <Card title={firstMatches && !comparison?.wait ? m.rationale : m.assessment} actions={
          <Badge variant={aiUsed ? "info" : "neutral"}>{aiUsed ? m.writtenAi : m.template}</Badge>
        }>
          <p className="text-sm/6 text-ink">{rationale}</p>
        </Card>
      )}
      {plans.length === 0 && (
        <InfoNote>
          {m.noPlan} {!comparison?.wait && m.checkOption(candidates[0].supplierName)}
        </InfoNote>
      )}
      <p className="text-sm font-medium text-accent">{m.planCount(candidates.length, plans.length)}</p>
      {comparison?.wait && <h2 className="font-semibold tracking-widest uppercase">{m.alternatives}</h2>}
      <div className={grid}>{candidates.slice(0, 3).map(offer)}</div>
      {candidates.length > 3 && (
        <details className="border-y border-line py-5">
          <summary className="cursor-pointer text-[13px] font-semibold tracking-[0.12em] uppercase">
            {m.others} ({candidates.length - 3})
          </summary>
          <div className={`mt-4 ${grid}`}>
            {candidates.slice(3).map((candidate, index) => offer(candidate, index + 3))}
          </div>
        </details>
      )}
      <InfoNote><strong>{m.ranking}</strong> {m.method}</InfoNote>
    </>
  );
}
