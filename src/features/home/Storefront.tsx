"use client";

import { ArrowUpRight, ChartNoAxesColumn, Cog, Droplets, Flame, Nut, Package, SprayCan, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { RequestArt, ScoreArt } from "@/components/art";
import { buttonClass, EmptyState, QuickLinks, SectionTitle, Spinner } from "@/components/ui";
import type { MaterialCategory } from "@/domain/types";
import { messages as impact } from "@/features/impact/messages";
import { useImpact } from "@/features/impact/useImpact";
import { RetryNote } from "@/features/overview/ApiContent";
import type { MaterialsResponse } from "@/lib/api-types";
import { useApi } from "@/lib/client";
import { formatTry } from "@/lib/format";
import { categoryTiles } from "./home";
import { messages as m } from "./messages";

const icons: Record<MaterialCategory, LucideIcon> = {
  packaging: Package,
  fasteners: Nut,
  consumables: Droplets,
  "spare-parts": Cog,
  coating: SprayCan,
  "heat-treatment": Flame,
};

function CategoryTiles() {
  const { data, loading, error, reload } = useApi<MaterialsResponse>("/api/materials");
  if (loading) return <div className="grid place-items-center py-8"><Spinner /></div>;
  if (error) return <RetryNote error={error} retry={reload} />;
  const tiles = categoryTiles(data?.materials ?? []);
  if (!tiles.length) {
    return (
      <EmptyState
        icon={<Package size={32} />}
        title={m.noMaterials}
        text={m.noMaterialsText}
        action={<Link className={buttonClass("secondary", "sm")} href="/suppliers">{m.suppliers}</Link>}
      />
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {tiles.map(({ category, label, count, href }) => {
        const Icon = icons[category];
        return (
          <li key={category}>
            <Link
              href={href}
              className="flex h-full flex-col items-center rounded-xl border border-line px-2 py-6 text-center transition-colors hover:border-ink"
            >
              <Icon aria-hidden size={30} strokeWidth={1.4} />
              <span className="mt-4 mb-1 text-sm font-medium">{label}</span>
              <span className="mt-auto text-xs text-muted">{count} {m.material}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ImpactShortcut() {
  const { data, loading, error, reload } = useImpact();
  return (
    <div className="flex items-center gap-4 sm:gap-8">
      <div className="[&>ul]:grid-cols-1">
        <QuickLinks items={[{ href: "/kazanim", label: impact.link, icon: <ChartNoAxesColumn /> }]} />
      </div>
      {error ? <RetryNote error={error} retry={reload} /> : (
        <Link href="/kazanim" className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-line p-4 hover:border-ink sm:p-5">
          <span className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="text-sm text-muted">{impact.headline}</span>
            {loading && !data ? <Spinner /> : (
              <span className="text-2xl font-light tracking-tight tabular-nums">{data && formatTry(data.avoidedTry)}</span>
            )}
          </span>
          <ArrowUpRight aria-hidden size={18} className="shrink-0" />
        </Link>
      )}
    </div>
  );
}

export function Categories() {
  return (
    <>
      <ImpactShortcut />
      <section>
        <SectionTitle title={m.categories} subtitle={m.categoryText} action={{ href: "/malzemeler", label: m.all }} />
        <CategoryTiles />
      </section>
    </>
  );
}

const features = [
  { href: "/assistant", title: m.assistant, caption: m.assistantCaption, Art: RequestArt },
  { href: "/suppliers", title: m.scores, caption: m.scoresCaption, Art: ScoreArt },
];

export function Editorial() {
  return (
    <div className="grid gap-8 sm:grid-cols-2 sm:gap-5">
      {features.map(({ href, title, caption, Art }) => (
        <Link className="group flex flex-col items-center text-center" href={href} key={href}>
          <div className="grid w-full place-items-center rounded-xl border border-line bg-paper p-6 transition-colors group-hover:border-ink">
            <Art className="w-full max-w-80" />
          </div>
          <h2 className="mt-5 text-base font-semibold tracking-[0.1em] uppercase">{title}</h2>
          <p className="mt-1.5 mb-3 text-sm/6 text-muted">{caption}</p>
          <span className="mt-auto text-[13px] font-medium underline underline-offset-4">{m.discover}</span>
        </Link>
      ))}
    </div>
  );
}
