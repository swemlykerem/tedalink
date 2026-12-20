"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { AlarmClock, LayoutGrid, Settings, ShoppingBag, Sparkles, Users } from "lucide-react";
import Link from "next/link";
import { Card, QuickLinks, Spinner, Stat } from "@/components/ui";
import { useCart } from "@/features/cart/store";
import { Categories, Editorial } from "@/features/home/Storefront";
import { formatLongDate } from "@/features/home/home";
import { messages as m } from "@/features/home/messages";
import { RetryNote } from "@/features/overview/ApiContent";
import { MonthlyChart } from "@/features/overview/MonthlyChart";
import { RiskCentre } from "@/features/risk/RiskCentre";
import type { OverviewResponse } from "@/lib/api-types";
import { useApi } from "@/lib/client";
import { formatPercent, formatTry } from "@/lib/format";

const lateHref = "/deliveries?durum=gecikti";

function Dashboard({ company, today, kpis, risks, onTimeTrend }: OverviewResponse) {
  const cart = useCart();
  const { onTimeRate90d, lateOpenOrders, openOrders, atRiskValueTry } = kpis;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-medium tracking-tight sm:text-2xl">{m.greeting}, {company.name}</h1>
        <time dateTime={today} className="text-sm text-muted">{formatLongDate(today)}</time>
      </div>
      <QuickLinks items={[
        { href: "/assistant", label: m.plan, icon: <Sparkles /> },
        { href: "/malzemeler", label: m.materials, icon: <LayoutGrid /> },
        { href: lateHref, label: m.late, icon: <AlarmClock />, count: lateOpenOrders },
        { href: "/sepet", label: m.basket, icon: <ShoppingBag />, count: cart.length },
        { href: "/suppliers", label: m.suppliers, icon: <Users /> },
        { href: "/settings", label: m.settings, icon: <Settings /> },
      ]} />
      <RiskCentre risks={risks} company={company} kpis={kpis} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={m.rate} value={onTimeRate90d === null ? "—" : formatPercent(onTimeRate90d)}
          hint={onTimeRate90d === null && m.noRate} spark={onTimeTrend.map((point) => point.onTimeRate)} />
        <Stat label={m.open} value={openOrders.toLocaleString("tr-TR")} />
        <Stat label={m.lateOpen} value={lateOpenOrders.toLocaleString("tr-TR")}
          trend={lateOpenOrders > 0 ? "bad" : "neutral"}
          hint={lateOpenOrders > 0 && <Link className="underline underline-offset-4" href={lateHref}>{m.viewLate}</Link>} />
        <Stat label={m.atRisk} value={formatTry(atRiskValueTry)} />
      </div>
    </div>
  );
}

export default function HomePage() {
  return <SessionPage><HomeContent /></SessionPage>;
}

function HomeContent() {
  const { data, loading, error, reload } = useApi<OverviewResponse>("/api/overview");
  return (
    <div className="space-y-12">
      {loading ? (
        <div className="grid min-h-96 place-items-center"><Spinner /></div>
      ) : error || !data ? (
        <RetryNote error={error ?? m.overviewError} retry={reload} />
      ) : (
        <Dashboard {...data} />
      )}
      <Categories />
      <Editorial />
      {data && !loading && !error && (
        <Card title={m.chart}><MonthlyChart months={data.onTimeTrend} showCounts /></Card>
      )}
    </div>
  );
}
