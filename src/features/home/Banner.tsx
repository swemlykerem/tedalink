"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FactoryArt, RequestArt, TruckArt } from "@/components/art";
import { Button, buttonClass, Spinner } from "@/components/ui";
import { compareWithWaiting } from "@/domain/plan-b";
import { orderHref } from "@/features/deliveries/stages";
import { RetryNote } from "@/features/overview/ApiContent";
import { assistantHref } from "@/features/overview/overview";
import { messages as risk } from "@/features/risk/messages";
import type { OrderRisk, RecommendResponse } from "@/lib/api-types";
import { apiJson, ApiRequestError } from "@/lib/client";
import { formatDate, formatQty, formatTry } from "@/lib/format";
import { planText, wrapIndex } from "./home";
import { messages as m } from "./messages";

function PlanSummary({ alert }: { alert: OrderRisk }) {
  const { prefill } = alert;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<RecommendResponse | string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiJson<RecommendResponse>("/api/recommend", { body: { ...prefill, explain: false } })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((error: unknown) => {
        if (!cancelled) setResult(error instanceof ApiRequestError ? error.message : m.planError);
      });
    return () => { cancelled = true; };
  }, [prefill, attempt]);

  if (result === null) return <Spinner />;
  if (typeof result === "string") {
    return <RetryNote error={result} retry={() => {
      setResult(null);
      setAttempt((value) => value + 1);
    }} />;
  }

  const plan = result.recommendation;
  if (plan && compareWithWaiting(plan)?.wait) return plan.rationale;
  return planText(alert, plan?.candidates[0]);
}

function riskAction(alert: OrderRisk | undefined, hasOrders: boolean) {
  if (alert?.planOrders?.length) return { label: m.trackOrder, href: orderHref(alert.planOrders[0].orderId) };
  if (alert) return { label: m.planLink, href: assistantHref(alert.prefill) };
  if (hasOrders) return { label: m.allOrders, href: "/deliveries" };
  return { label: risk.import, href: "/ice-aktar" };
}

function PlacedOrders({ risk }: { risk: OrderRisk }) {
  return risk.planOrders?.map(order => (
    <p key={order.orderId} className="mt-2 font-medium text-ink">
      <Link href={orderHref(order.orderId)} className="hover:underline">
        {m.planPlaced(order.supplierName, formatQty(order.qty, risk.unit),
          formatDate(order.deliveryDate ?? order.expectedArrival).slice(0, -5), !!order.deliveryDate)}
      </Link>
    </p>
  ));
}

export function Banner({ risks, total, hasOrders }: { risks: OrderRisk[]; total: number | null; hasOrders: boolean }) {
  const covered = risks.filter(row => row.covered);
  const alert = risks.find(row => !row.covered);
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const slides = [
    {
      eyebrow: risk.title,
      title: alert ? risk.headline(risks.length - covered.length) : hasOrders ? m.noAlerts : risk.noOrders,
      text: risks.length ? (
        <>
          {total !== null && <p className="mb-3 text-lg font-medium text-ink tabular-nums">
            {total === 0 ? risk.noDowntime : risk.total(formatTry(total))}
          </p>}
          {alert && <>
            <p>{alert.supplierName} · {alert.materialName} · {formatQty(alert.qty, alert.unit)} · {formatDate(alert.prefill.neededBy)}</p>
            {alert.planOrders?.length ? <PlacedOrders risk={alert} />
              : total === null ? alert.reason : <PlanSummary key={alert.orderId} alert={alert} />}
          </>}
          {covered.length > 0 && <p className="mt-3">{m.coveredCount(covered.length)}</p>}
          {covered.map(row => <PlacedOrders key={row.orderId} risk={row} />)}
        </>
      ) : hasOrders ? m.noAlertsText : risk.importText,
      ...riskAction(alert ?? covered[0], hasOrders),
      accent: !!alert,
      Art: TruckArt,
    },
    {
      eyebrow: m.assistant, title: m.assistantTitle, text: m.assistantText,
      label: m.plan, href: "/assistant", accent: true, Art: RequestArt,
    },
    {
      eyebrow: m.materials, title: m.compareTitle, text: m.compareText,
      label: m.compare, href: "/malzemeler", accent: false, Art: FactoryArt,
    },
  ];
  const count = slides.length;

  useEffect(() => {
    if (hovered || focused) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number | undefined;
    function schedule() {
      window.clearInterval(timer);
      if (!reducedMotion.matches) {
        timer = window.setInterval(() => setIndex((value) => wrapIndex(value + 1, count)), 7000);
      }
    }
    schedule();
    reducedMotion.addEventListener("change", schedule);
    return () => {
      window.clearInterval(timer);
      reducedMotion.removeEventListener("change", schedule);
    };
  }, [count, hovered, focused]);

  return (
    <section
      aria-label={m.carousel}
      className="banner-grid flex min-w-0 flex-col rounded-2xl border border-line bg-paper px-5 pt-7 pb-4 sm:px-8 sm:pt-9"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div className="grid flex-1">
        {slides.map(({ eyebrow, title, text, label, href, accent, Art }, i) => (
          <div
            key={eyebrow}
            className={`col-start-1 row-start-1 grid items-center gap-3 sm:grid-cols-[1.6fr_1fr] transition-[opacity,visibility] duration-300 ease-out ${i === index ? "opacity-100" : "invisible opacity-0"}`}
            aria-hidden={i !== index}
            inert={i !== index}
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.16em] text-accent uppercase">{eyebrow}</p>
              <h2 className="mt-3 font-display text-[28px]/[1.12] text-balance wrap-anywhere sm:text-[34px] xl:text-[40px]">{title}</h2>
              <div className="mt-4 text-[15px]/6 wrap-anywhere text-muted">{text}</div>
              <Link href={href} className={`${buttonClass(accent ? "accent" : "primary")} mt-6`}>
                {label}
              </Link>
            </div>
            <Art className="mx-auto w-full max-w-48 sm:max-w-80" />
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 sm:mt-7">
        <div className="flex">
          {slides.map(({ eyebrow }, i) => (
            <button
              key={eyebrow}
              type="button"
              aria-label={m.slide(i + 1)}
              aria-current={i === index ? "true" : undefined}
              onClick={() => setIndex(i)}
              className="grid size-8 cursor-pointer place-items-center rounded-full hover:bg-white"
            >
              <span className={`size-2 rounded-full ${i === index ? "bg-ink" : "bg-ink/25"}`} />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" aria-label={m.previous} onClick={() => setIndex(wrapIndex(index - 1, count))}>
            <ChevronLeft aria-hidden size={18} />
          </Button>
          <span className="text-xs tabular-nums">{index + 1} / {count}</span>
          <Button variant="ghost" size="sm" aria-label={m.next} onClick={() => setIndex(wrapIndex(index + 1, count))}>
            <ChevronRight aria-hidden size={18} />
          </Button>
        </div>
      </div>
    </section>
  );
}
