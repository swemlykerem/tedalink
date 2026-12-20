"use client";

import { ArrowRight, Award, Inbox, ListChecks, MessageSquareWarning, Package, ShieldCheck } from "lucide-react";
import { m as trust } from "@/features/trust/messages";
import { stageCopy } from "@/features/deliveries/messages";
import Link from "next/link";
import { RequestArt, ScoreArt, WarehouseArt } from "@/components/art";
import { buttonClass, Card, PageHeader, QuickLinks, Stat } from "@/components/ui";
import { daysLeft, formatLongDate, mostUrgent, requestCounts } from "@/features/portal/helpers";
import { messages as m } from "@/features/portal/messages";
import type { PortalResponse } from "@/lib/api-types";
import { formatPercent, formatQty } from "@/lib/format";

const copy = {
  greeting: (name: string) => `Hoş geldin, ${name}`,
  pending: (count: number) => `${count} yeni talep`,
  title: (buyer: string, amount: string) => `${buyer} ${amount} soruyor`,
  reply: "Hemen yanıtla",
  caughtUp: "Yeni talep yok",
  calm: "Yeni bir talep geldiğinde burada göreceksin.",
  basis: (buyers: number, deliveries: number) =>
    `${buyers.toLocaleString("tr-TR")} alıcının ${deliveries.toLocaleString("tr-TR")} teslimatından`,
  waiting: "Yanıt bekleyen talep",
  confirmed: "Onayladığın talep",
  completed: (count: number) => `${count.toLocaleString("tr-TR")} teslimat`,
  open: "Açık itiraz",
  dispute: "Yanlış kayda itiraz et",
};

type HomeProps = { portal: PortalResponse; link: (path: string) => string };

export function SupplierHome({ portal, link }: HomeProps) {
  const { today, supplier, requests, disputes, networkScore: score } = portal;
  const completed = portal.scoreBasis.filter(row => row.deliveryDate && row.supplierId === supplier.id);
  const onTime = completed.filter(row => row.lateDays === 0).length;
  const counts = requestCounts(requests);
  const urgent = mostUrgent(requests);
  const open = disputes.filter((item) => item.status === "open").length;
  const inbox = link("/tedarikci/talepler");
  const scorePage = link("/tedarikci/puan");
  const basis = scorePage + "#dayanak";

  return (
    <>
      <PageHeader title={copy.greeting(supplier.name)} subtitle={<time dateTime={today}>{formatLongDate(today)}</time>} />
      <div className="space-y-6 lg:space-y-8">
        <div className="mx-auto max-w-4xl [&>ul]:grid [&>ul]:grid-cols-2 sm:[&>ul]:grid-cols-3 md:[&>ul]:grid-cols-6">
          <QuickLinks items={[
            { label: m.requests, href: inbox, icon: <Inbox aria-hidden />, count: counts.pending },
            { label: stageCopy.title, href: link("/tedarikci/siparisler"), icon: <Package aria-hidden /> },
            { label: m.score, href: scorePage, icon: <Award aria-hidden /> },
            { label: trust.title, href: link("/tedarikci/sertifikalar"), icon: <ShieldCheck aria-hidden /> },
            { label: m.scoreBasis, href: basis, icon: <ListChecks aria-hidden /> },
            { label: m.disputes, href: link("/tedarikci/itirazlar"), icon: <MessageSquareWarning aria-hidden />, count: open },
          ]} />
        </div>

        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <section className="grid items-center gap-4 rounded-2xl border border-line bg-paper p-6 sm:grid-cols-[3fr_2fr] sm:p-8">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-accent uppercase">
                {urgent ? copy.pending(counts.pending) : m.requests}
              </p>
              <h2 className="mt-3 font-display text-[32px]/tight text-balance xl:text-[38px]/tight">
                {urgent ? copy.title(urgent.companyName, formatQty(urgent.qty, urgent.unit)) : copy.caughtUp}
              </h2>
              <p className="mt-3 text-sm/6 text-muted">
                {urgent
                  ? [urgent.materialName, m.neededBy(urgent.neededBy), m.remaining(daysLeft(today, urgent.neededBy))].join(" · ")
                  : copy.calm}
              </p>
              <Link href={urgent ? inbox : scorePage} className={`mt-6 ${buttonClass(urgent ? "accent" : "primary")}`}>
                {urgent ? copy.reply : m.viewScore} <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
            <WarehouseArt className="mx-auto w-full max-w-64 sm:max-w-sm" />
          </section>
          <Card title={m.network} actions={<Award aria-hidden strokeWidth={1.5} />}>
            <p className="mt-6 text-5xl font-light tracking-tight tabular-nums">
              {score.score ?? "—"}
              {score.score !== null && <span className="text-base text-muted"> / 100</span>}
            </p>
            <p className="mt-2 text-sm/6 text-muted">
              {score.score === null ? m.hidden : copy.basis(score.distinctBuyers, score.deliveries)}
            </p>
            <Link href={scorePage} className={`mt-6 ${buttonClass("secondary")}`}>
              {m.viewScore} <ArrowRight size={16} aria-hidden />
            </Link>
          </Card>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label={copy.waiting} value={counts.pending} />
          <Stat label={copy.confirmed} value={counts.confirmed} />
          <Stat label={m.onTime} value={completed.length ? formatPercent(onTime / completed.length) : "—"}
            hint={score.deliveries > completed.length ? m.latest(completed.length) : copy.completed(completed.length)} />
          <Stat label={copy.open} value={open} />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {[
            { href: "/yardim#puan", title: m.how, Art: ScoreArt },
            { href: basis, title: copy.dispute, Art: RequestArt },
          ].map(({ href, title, Art }) => (
            <Link key={href} href={href} className="group overflow-hidden rounded-xl border border-line transition-colors hover:border-ink">
              <div className="bg-paper py-3"><Art className="mx-auto h-36" /></div>
              <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-4 text-sm font-semibold">
                {title} <ArrowRight aria-hidden size={18} className="shrink-0 motion-safe:transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
