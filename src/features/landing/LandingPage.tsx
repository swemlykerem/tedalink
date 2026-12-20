import { ArrowRight, Calculator, Check, Database, LockKeyhole, ScanLine } from "lucide-react";
import Link from "next/link";
import { FactoryArt, WarehouseArt } from "@/components/art";
import { LogoMark } from "@/components/shell/Logo";
import { SiteFooter, Wordmark } from "@/components/shell/parts";
import { buttonClass } from "@/components/ui";
import { signupEnabled } from "@/features/auth/availability";
import { Entrance } from "./Entrance";
import { Highlights } from "./Highlights";
import { audiences, copy, sections, steps, trust } from "./messages";
import { TileWall } from "./TileWall";

function Actions({ compact = false }: { compact?: boolean }) {
  const open = signupEnabled();
  return (
    <div className={`flex shrink-0 items-center justify-center whitespace-nowrap ${compact ? "gap-3 sm:gap-5" : "flex-wrap gap-3"}`}>
      <Link href="/giris" className={compact ? "py-2 text-xs hover:underline sm:text-sm" : `${buttonClass("secondary")} min-h-12! rounded-full! px-6!`}>
        {copy.signIn}
      </Link>
      <Link href={open ? "/kayit" : "/giris#ornek"} className={`${buttonClass("accent", compact ? "sm" : "md")} rounded-full! ${compact ? "min-h-9! sm:px-5!" : "min-h-12! px-6!"}`}>
        {open ? copy.signUp : copy.tryExample}
        {!compact && <ArrowRight aria-hidden size={17} />}
      </Link>
    </div>
  );
}

function Navigation() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-lg">
      <div className="landing-width flex flex-wrap items-center justify-between gap-x-2 pt-3 lg:flex-nowrap lg:py-4">
        <a href="#main" className="landing-brand" aria-label={copy.home}><Wordmark /></a>
        <nav aria-label={copy.nav} className="order-last flex w-full justify-between gap-3 overflow-x-auto sm:justify-center sm:gap-7 lg:order-none lg:w-auto">
          {Object.values(sections).map(({ id, label }) => (
            <a key={id} href={`#${id}`} className="py-3 text-[11px] whitespace-nowrap hover:underline focus-visible:outline-offset-[-2px] sm:text-[13px]">
              {label}
            </a>
          ))}
        </nav>
        <Actions compact />
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="pb-16 text-center sm:pb-22">
      <TileWall />
      <div className="landing-width relative mt-2 sm:mt-4">
        <div className="relative isolate mx-auto size-21 sm:size-27">
          <div
            aria-hidden
            className="absolute -inset-8 -z-10 rounded-full bg-accent/20 blur-2xl sm:-inset-12"
          />
          <div
            className="relative size-full rounded-[30%] border border-white/70 bg-white/60 p-2.5
              shadow-[0_8px_30px_-12px_color-mix(in_srgb,var(--color-accent)_35%,transparent)]
              backdrop-blur-md [&>svg]:size-full"
          >
            <LogoMark />
          </div>
        </div>
        <p className="mt-5 font-display text-lg tracking-tight sm:text-[22px]">{copy.product}</p>
        <h1 className="mt-3 font-display text-[clamp(2.5rem,12.6vw,7.5rem)]/[1.08] tracking-[-0.06em]">{copy.headline}</h1>
        <p className="mt-5 text-base font-medium text-balance sm:text-xl">{copy.focus}</p>
        <p className="mx-auto mt-2 max-w-2xl text-[17px]/[1.55] text-balance text-muted sm:text-[21px]">{copy.intro}</p>
        <div className="mt-7"><Actions /></div>
      </div>
    </section>
  );
}

function Steps() {
  return (
    <section data-reveal id={sections.steps.id} className="landing-width py-16 sm:py-24">
      <h2 className="landing-title">{sections.steps.label}</h2>
      <ol
        aria-label={sections.steps.label}
        tabIndex={0}
        className="mt-10 flex snap-x gap-6 overflow-x-auto pb-4 md:gap-10"
      >
        {steps.map(({ title, text }, index) => (
          <li key={title} className="w-[82%] shrink-0 snap-start border-t border-line pt-5 md:w-auto md:flex-1">
            <span aria-hidden className="font-display text-4xl tracking-tight text-accent">0{index + 1}</span>
            <h3 className="mt-4 font-display text-[21px] tracking-tight">{title}</h3>
            <p className="mt-2 text-[15px]/6 text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Audience({ kind }: { kind: keyof typeof audiences }) {
  const { title, points } = audiences[kind];
  const { id, label } = sections[kind];
  const Art = kind === "buyer" ? FactoryArt : WarehouseArt;
  return (
    <section data-reveal id={id} className="landing-width grid items-center gap-6 border-t border-line py-12 md:grid-cols-2 md:gap-16 md:py-16">
      <div>
        <h2 className="landing-label">{label}</h2>
        <p className="landing-title mt-4">{title}</p>
        <ul className="mt-6 space-y-3">
          {points.map((point) => (
            <li key={point} className="flex gap-3 text-[15px]/6">
              <Check aria-hidden size={18} className="mt-0.5 shrink-0 text-accent" />
              {point}
            </li>
          ))}
        </ul>
      </div>
      <div className={`rounded-[1.75rem] bg-paper px-6 py-4 ${kind === "supplier" ? "md:order-first" : ""}`}>
        <Art className="mx-auto w-full max-w-md" />
      </div>
    </section>
  );
}

const trustIcons = [LockKeyhole, ScanLine, Database, Calculator];

function Trust() {
  return (
    <section data-reveal id={sections.trust.id} className="bg-paper py-16 sm:py-24">
      <div className="landing-width">
        <h2 className="landing-label">{sections.trust.label}</h2>
        <p className="landing-title mt-4">{copy.trustTitle}</p>
        <ul className="mt-12 grid gap-9 sm:grid-cols-2 lg:grid-cols-4">
          {trust.map(({ title, text }, i) => {
            const Icon = trustIcons[i];
            return (
              <li key={title}>
                <Icon aria-hidden size={32} strokeWidth={1.5} />
                <h3 className="mt-4 font-display text-lg tracking-tight">{title}</h3>
                <p className="mt-2 text-[15px]/6 text-muted">{text}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function LandingPage() {
  const open = signupEnabled();
  return (
    <div className="landing">
      <Navigation />
      <Entrance>
        <Hero />
        <Highlights />
        <Steps />
        <Audience kind="buyer" />
        <Audience kind="supplier" />
        <Trust />
        <section data-reveal className="landing-width pt-20 text-center">
          <h2 className="landing-title">{open ? copy.start : copy.tryTitle}</h2>
          <p className="mt-4 mb-7 text-[15px]/6 text-muted">{open ? copy.startText : copy.tryText}</p>
          <Actions />
        </section>
      </Entrance>
      <SiteFooter />
    </div>
  );
}
