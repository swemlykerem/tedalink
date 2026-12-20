import { PackageCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, ScoreBar } from "@/components/ui";
import { Details } from "./Details";
import { cards, copy, example } from "./messages";

function Highlight({ name, className, children }: {
  name: keyof typeof cards;
  className: string;
  children?: ReactNode;
}) {
  const card = cards[name];
  return (
    <article data-reveal className={`relative flex min-h-72 flex-col rounded-[1.75rem] p-6 pb-20 sm:p-8 sm:pb-22 ${className}`}>
      {children ? (
        <>
          <h3 className="font-display text-2xl tracking-tight">{card.title}</h3>
          <p className="mt-1 text-[13px] text-muted">{name === "cost" ? example.daily : example.label}</p>
          <div className="mt-auto pt-7">{children}</div>
        </>
      ) : (
        <h3 className="my-auto font-display text-[clamp(2rem,3.25vw,2.625rem)]/tight tracking-[-0.04em] text-balance">
          {card.title}
        </h3>
      )}
      <Details {...card} />
    </article>
  );
}

function Downtime() {
  return (
    <div className="rounded-2xl bg-paper p-5">
      <p className="text-[13px] text-muted">{example.downtime}</p>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
        {[[example.wait, example.waitCost], [example.backup, example.backupCost]].map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm">{label}</dt>
            <dd className="mt-1 text-2xl font-light tracking-tight tabular-nums sm:text-[26px]">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Offer() {
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-dark">
          <PackageCheck aria-hidden size={23} strokeWidth={1.6} />
        </span>
        <div>
          <p className="font-display text-[15px]">{example.supplier}</p>
          <p className="text-xs text-muted">{example.order}</p>
        </div>
      </div>
      <p className="mt-5 border-t border-line pt-4 text-xs text-muted">{example.totalLabel}</p>
      <p className="text-3xl font-light tracking-tight tabular-nums">{example.total}</p>
      <p className="mt-2 text-xs">{example.arrival}</p>
    </div>
  );
}

function Score() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-display text-[15px]">{example.supplier}</p>
          <p className="text-xs text-muted">{example.deliveries}</p>
        </div>
        <Badge variant="good" className="text-2xl! font-light tabular-nums">{example.score}</Badge>
      </div>
      {example.rates.map((rate) => <ScoreBar key={rate.label} {...rate} />)}
    </div>
  );
}

export function Highlights() {
  return (
    <section className="bg-paper py-16 sm:py-24">
      <div className="landing-width">
        <h2 data-reveal className="max-w-5xl font-display text-[clamp(1.7rem,3.3vw,2.875rem)]/[1.22] tracking-[-0.035em] text-pretty">
          {copy.statement} <span className="text-muted">{copy.explanation}</span>
        </h2>
        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-6 lg:gap-5">
          <Highlight name="risk" className="bg-accent text-white lg:col-span-3" />
          <Highlight name="cost" className="bg-white lg:col-span-3"><Downtime /></Highlight>
          <Highlight name="offer" className="bg-white lg:col-span-2"><Offer /></Highlight>
          <Highlight name="score" className="bg-white lg:col-span-2"><Score /></Highlight>
          <Highlight name="request" className="bg-ink text-white md:col-span-2" />
        </div>
      </div>
    </section>
  );
}
