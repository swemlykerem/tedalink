"use client";

import { SearchX } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge, buttonClass, Card, EmptyState, InfoNote } from "@/components/ui";
import { compareWithWaiting } from "@/domain/plan-b";
import type { Baseline, Candidate, IsoDate, Material, Recommendation } from "@/domain/types";
import { OfferCard } from "@/features/store/OfferCard";
import { formatDate, formatDays, formatPercent, formatTry } from "@/lib/format";
import { comparisonBars, isTruePlan, savingTry } from "./helpers";
import { messages as m } from "./messages";

function CostBar({ label, detail, value, share, tone, grown }: {
  label: string; detail: string; value: number; share: number; tone: "bad" | "good"; grown: boolean;
}) {
  const fill = tone === "bad" ? "bg-rose-400" : "bg-emerald-500";
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-semibold">{label}</span>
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
            detail={`${formatDays(Math.round(baseline.expectedDelayDays * 10) / 10)} ${m.delay} · ${m.risk}`} />
          <CostBar label={`${best.supplierName} ${m.with}`} tone={wait ? "bad" : "good"} grown={grown}
            value={bars.plan} share={bars.planShare}
            detail={`${formatPercent(best.onTimeProbability)} ${m.timely}${best.expectedTotalCostTry === null
              ? ` · ${m.quoteRequired}` : ` · ${m.withMaterial} ${formatTry(best.expectedTotalCostTry)}`}`} />
          <p className="border-t border-line pt-3 text-xs text-muted">{m.costNote}</p>
        </div>
      </div>
    </section>
  );
}

type ResultsProps = { recommendation: Recommendation | null; today: IsoDate; material: Material };
// items-start: opening one card's details must not stretch the other cards in its row.
const grid = "grid items-start gap-x-4 gap-y-7 pt-3 md:grid-cols-2 lg:grid-cols-3";

export function Results({ recommendation, today, material }: ResultsProps) {
  const stock = recommendation && recommendation.stockCoverDays !== null && (
    <InfoNote>{m.stock(formatDays(recommendation.stockCoverDays), formatDate(recommendation.downtimeFrom))}</InfoNote>
  );
  if (!recommendation?.candidates.length) {
    return (
      <Card>
        {stock}
        <EmptyState icon={<SearchX size={36} />} title={m.noCandidates} text={m.tryAgain}
          action={<a href="#ihtiyac" className={buttonClass("secondary")}>{m.edit}</a>} />
      </Card>
    );
  }

  const { baseline, candidates, request, rationale, aiUsed } = recommendation;
  const comparison = compareWithWaiting(recommendation);
  function offer(candidate: Candidate, index: number) {
    // Cards come in one after another, 100 ms apart, the first time the result appears.
    return (
      <div key={candidate.supplierId} className="enter-up grid" style={{ animationDelay: `${(index % 3) * 100 + 100}ms` }}>
        <OfferCard candidate={candidate} request={request} rank={comparison?.wait ? undefined : index + 1}
          today={today} material={material} />
      </div>
    );
  }

  return (
    <>
      {stock}
      {baseline && comparison && <Comparison baseline={baseline} best={comparison.alternative} wait={comparison.wait} />}
      {rationale && (
        <Card title={m.rationale} actions={
          <Badge variant={aiUsed ? "info" : "neutral"}>{aiUsed ? m.writtenAi : m.template}</Badge>
        }>
          <p className="text-sm/6 text-ink">{rationale}</p>
        </Card>
      )}
      <p className="text-sm font-medium text-accent">
        {m.planCount(candidates.length, candidates.filter(candidate =>
          isTruePlan(candidate, request.qty, request.neededBy, today),
        ).length)}
      </p>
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
      <InfoNote><strong>{m.how}</strong> {m.method}</InfoNote>
    </>
  );
}
