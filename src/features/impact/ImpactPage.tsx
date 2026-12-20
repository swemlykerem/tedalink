"use client";

import { ArrowUpRight, ChartNoAxesColumn, ChevronDown } from "lucide-react";
import Link from "next/link";
import { Badge, Breadcrumbs, Button, Card, EmptyState, PageHeader, Spinner, Stat, buttonClass } from "@/components/ui";
import type { Impact } from "@/domain/impact";
import { RetryNote } from "@/features/overview/ApiContent";
import { formatDate, formatPercent, formatQty, formatTry } from "@/lib/format";
import { messages as m } from "./messages";
import { MonthlyImpact } from "./MonthlyImpact";
import { useImpact } from "./useImpact";

function RecentPlans({ recent }: Pick<Impact, "recent">) {
  return (
    <Card id="planlar" title={m.recent}
      actions={<Link href="/talepler" className={buttonClass("secondary", "sm")}>{m.allRequests}</Link>}>
      {!recent.length ? (
        <EmptyState icon={<ChartNoAxesColumn size={40} strokeWidth={1.3} />} title={m.empty} text={m.next}
          action={<Link href="/assistant" className={buttonClass("accent")}>{m.find}</Link>} />
      ) : (
        <ul className="divide-y divide-line">
          {recent.map(plan => {
            const anchor = "talep-" + plan.id;
            const fields = [
              [m.sent, formatDate(plan.createdAt)],
              [m.requested, formatQty(plan.qty, plan.unit)],
              [m.needed, formatDate(plan.neededBy)],
              [m.dispatch, plan.dispatch ? formatDate(plan.dispatch) : "—"],
              [m.original, formatTry(plan.riskCostTry)],
              [m.plan, formatTry(plan.planCostTry)],
            ];
            return (
              <li key={plan.id} id={anchor} className="group scroll-mt-24">
                <a href={"#" + anchor} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-4 text-sm hover:text-accent sm:grid-cols-[7rem_1fr_auto_auto]">
                  <time dateTime={plan.date} className="text-xs text-muted">
                    <span className="sr-only">{m.confirmation} </span>{formatDate(plan.date)}
                  </time>
                  <span className="row-start-2 min-w-0 sm:row-start-auto">
                    <span className="block font-medium">{plan.materialName}</span>
                    <span className="text-[13px] text-muted">{plan.supplierName}</span>
                  </span>
                  <span className="flex flex-wrap items-center justify-end gap-2 text-right tabular-nums">
                    {plan.partial && <Badge variant="warn">{m.partial}</Badge>}
                    <span>{formatQty(plan.confirmedQty, plan.unit)}</span>
                  </span>
                  <span className="flex items-center justify-end gap-2 font-medium tabular-nums sm:min-w-36">
                    {formatTry(plan.avoidedTry)} <ArrowUpRight aria-hidden size={16} />
                  </span>
                </a>
                <div className="mb-4 hidden rounded-lg bg-paper p-4 group-target:block">
                  <dl className="grid gap-4 text-sm sm:grid-cols-3">
                    {fields.map(([label, value]) => (
                      <div key={label}><dt className="mb-1 text-xs text-muted">{label}</dt><dd>{value}</dd></div>
                    ))}
                  </dl>
                  <a href="#planlar" className="mt-4 inline-block text-xs underline underline-offset-4">{m.close}</a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Results({ data }: { data: Impact }) {
  const { medianReplyHours, onTimeRate, previousOnTimeRate } = data;
  return (
    <div className="space-y-5">
      <section className="grid items-center gap-7 rounded-2xl border border-line bg-paper p-5 sm:p-8 lg:grid-cols-2">
        <div>
          <p className="mb-4 text-xs font-medium tracking-wider text-muted">
            {formatDate(data.start)} – {formatDate(data.today)}
          </p>
          <h2 className="text-base font-medium">{m.headline}{" "}
            <span aria-live="polite" className="mt-2 block text-4xl font-light tracking-tight text-accent tabular-nums sm:text-5xl">
              {formatTry(data.avoidedTry)}
            </span>
          </h2>
          <p className="mt-4 max-w-md text-sm/6 text-muted">{m.summary}</p>
          <a className="mt-3 inline-flex items-center gap-1 text-[13px] underline underline-offset-4" href="#hesap">
            {m.how}<ChevronDown aria-hidden size={14} />
          </a>
        </div>
        <MonthlyImpact monthly={data.monthly} />
      </section>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={m.requests} value={`${data.sent} / ${data.confirmed}`} hint={m.requestHint} />
        <Stat label={m.duration} value={medianReplyHours === null ? "—" : m.hours(medianReplyHours)}
          hint={medianReplyHours === null ? m.noReply : m.durationHint} />
        <Stat label={m.rate} value={onTimeRate === null ? "—" : formatPercent(onTimeRate)}
          hint={previousOnTimeRate === null ? m.noPrevious : m.previous(formatPercent(previousOnTimeRate))} />
        <Stat label={m.corrections} value={data.corrected.toLocaleString("tr-TR")} hint={m.accepted} />
      </div>
      <RecentPlans recent={data.recent} />
      <Card id="hesap" title={m.how} tone="muted">
        <div className="max-w-4xl space-y-2 text-sm/6 text-muted">
          {m.method.map(text => <p key={text}>{text}</p>)}
        </div>
      </Card>
    </div>
  );
}

export function ImpactPage() {
  const { data, loading, error, reload } = useImpact();
  return (
    <>
      <PageHeader title={m.title} trail={<Breadcrumbs items={[{ href: "/uretici", label: m.home }, { label: m.link }]} />}
        actions={<Button variant="secondary" size="sm" loading={loading} onClick={reload}>{m.refresh}</Button>} />
      {loading && !data && <div className="grid min-h-64 place-items-center"><Spinner /></div>}
      {error && <RetryNote error={error} retry={reload} />}
      {data && <Results data={data} />}
    </>
  );
}
