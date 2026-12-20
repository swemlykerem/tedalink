"use client";
// One supplier in the list, in the storefront's card style (as the offer cards): initials,
// name and city, the two scores side by side, the materials as chips and a link to the detail.
import { ArrowRight, MapPin } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui";
import type { SupplierScore } from "@/domain/types";
import type { SupplierListItem } from "@/lib/api-types";
import { TrustBadge } from "@/features/trust/TrustBadge";
import { BuyerDate } from "./BuyerTrust";
import { RelationBadge } from "./Scores";
import { companyTypes, hiddenReasons, messages as m } from "./messages";

function initialsOf(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toLocaleUpperCase("tr-TR");
}

function tone(score: number) {
  return score >= 85 ? "text-emerald-700" : score >= 70 ? "text-amber-700" : "text-rose-700";
}

function ScoreBlock({ label, score, showCount }: { label: string; score: SupplierScore | null; showCount: boolean }) {
  const value = score?.score ?? null;
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">{label}</p>
      {value === null ? (
        <>
          <p className="mt-1 text-2xl font-light text-muted">—</p>
          <p className="text-xs/4 text-muted">{hiddenReasons[score?.hiddenReason ?? "no-deliveries"]}</p>
        </>
      ) : (
        <>
          <p className="mt-1 text-2xl font-light tabular-nums">
            <span className={tone(value)}>{value.toLocaleString("tr-TR")}</span>
            <span className="text-sm text-muted">/100</span>
          </p>
          {showCount && score && (
            <p className="text-xs text-muted">{score.deliveries.toLocaleString("tr-TR")} {m.deliveries}</p>
          )}
        </>
      )}
    </div>
  );
}

export function SupplierCard({ supplier, today }: { supplier: SupplierListItem; today?: string }) {
  const href = `/suppliers/${encodeURIComponent(supplier.id)}${supplier.openDisputes ? "#itirazlar" : ""}`;
  return (
    <article className="group relative flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-white p-5 text-sm text-ink transition-colors hover:border-ink">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-paper font-semibold">
          {initialsOf(supplier.name)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px]/5 font-semibold wrap-anywhere">
            {/* The whole card is clickable through this link's overlay. */}
            <Link href={href} className="after:absolute after:inset-0 after:rounded-xl">
              {supplier.name}
            </Link>
          </h2>
          <p className="mt-1 flex items-center gap-1 text-xs text-muted">
            <MapPin aria-hidden className="size-3.5" />
            {supplier.city}
          </p>
          <p className="mt-1 text-xs text-muted">
            {[supplier.employeeRange, supplier.foundedYear && m.founded(supplier.foundedYear),
              supplier.companyType && companyTypes[supplier.companyType]]
              .filter(Boolean).join(" · ")}
          </p>
        </div>
        <RelationBadge relation={supplier.relation} />
      </div>

      <BuyerDate today={today}>
        {date => <div><TrustBadge certificates={supplier.certificates ?? []} today={date} /></div>}
      </BuyerDate>
      {!!supplier.capabilities?.length && (
        <div className="flex flex-wrap gap-1.5">
          {supplier.capabilities.map(capability => (
            <Badge key={capability}>{m.capabilities[capability] ?? capability}</Badge>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 border-y border-line py-4">
        <ScoreBlock label={m.companyScore} score={supplier.companyScore} showCount />
        <ScoreBlock label={m.networkScore} score={supplier.networkScore} showCount={false} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {supplier.materials.length ? (
          supplier.materials.map((material) => (
            <span key={material.id} className="rounded-full bg-paper px-2.5 py-1 text-xs">
              {material.name}
            </span>
          ))
        ) : (
          <span className="text-xs text-muted">{m.noMaterials}</span>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 pt-1">
        {supplier.openDisputes > 0 ? (
          <Badge variant="warn">
            {supplier.openDisputes.toLocaleString("tr-TR")} {m.openDisputes.toLocaleLowerCase("tr-TR")}
          </Badge>
        ) : (
          <span className="text-xs text-muted">{m.noOpenDisputes}</span>
        )}
        <span className="inline-flex items-center gap-1 text-[13px] font-semibold">
          {m.view}
          <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </article>
  );
}
