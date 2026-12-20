"use client";

import { type ReactNode, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import { Badge, Button, buttonClass, ScoreBadge } from "@/components/ui";
import type { Candidate, CandidateFlag, IsoDate, Material, ProfileWarning, RecommendationRequest } from "@/domain/types";
import { isExampleAccount } from "@/features/auth/exampleAccounts";
import { cart, itemKey, useCart } from "@/features/cart/store";
import { RetryNote } from "@/features/overview/ApiContent";
import { useMember } from "@/features/session/SessionProvider";
import { companyTypes } from "@/features/suppliers/messages";
import { requirementWarnings } from "@/domain/trust";
import { TrustBadge } from "@/features/trust/TrustBadge";
import type { SupplierListItem } from "@/lib/api-types";
import { formatDate, formatDayRange, formatQty, formatTry } from "@/lib/format";
import { arrivalDate, extraFacts } from "./helpers";
import { availabilityLabels, flagHints, flagLabels, messages as m, sortLabels, unitPrice } from "./messages";
import { sendRequest, supplierInbox } from "./requests";

type OfferProps = {
  candidate: Candidate;
  companyType?: SupplierListItem["companyType"];
  certificates?: SupplierListItem["certificates"];
  request: RecommendationRequest;
  material: Material;
  today: IsoDate;
  recommended?: boolean;
  rank?: number;
  freightDetails?: ReactNode;
};

const capacityColors = {
  confirmed: "good", declared: "info", unknown: "neutral", insufficient: "bad",
} as const;

export function RelationBadge({ relation }: Pick<Candidate, "relation">) {
  return relation === "own" ? <Badge variant="info">{m.own}</Badge> : <Badge>{m.fromNetwork}</Badge>;
}

export function SupplierDemoLink({ supplierId, supplierName }: Pick<Candidate, "supplierId" | "supplierName">) {
  const { me } = useMember();
  if (!me.organization.isDemo || !isExampleAccount(supplierId)) return null;
  return <Link href={supplierInbox(supplierId)} className="text-xs font-medium underline underline-offset-4">
    {m.seeAsSupplier(supplierName)}
  </Link>;
}

function OfferActions({ candidate, request, material }: Pick<OfferProps, "candidate" | "request" | "material">) {
  const { supplierId, supplierName, city, relation, expectedTotalCostTry, onTimeProbability } = candidate;
  const { materialId, qty, neededBy } = request;
  const line = { supplierId, materialId, qty, neededBy };
  const inBasket = useCart().some((item) => itemKey(item) === itemKey(line));
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setPending(true);
    setError(null);
    const failure = await sendRequest(line);
    setError(failure);
    setSent(failure === null);
    setPending(false);
  }

  return (
    <div className="mt-auto grid gap-2 pt-1 text-center">
      {inBasket ? (
        <Link href="/sepet" className={buttonClass("secondary")}><Check aria-hidden size={16} className="icon-pop" />{m.inBasket}</Link>
      ) : (
        <Button variant="accent" onClick={() => cart.add({
          ...line, supplierName, city, relation, materialName: material.name, unit: material.unit,
          expectedTotalTry: expectedTotalCostTry, onTimeProbability, addedAt: new Date().toISOString(),
        })}>{m.add}</Button>
      )}
      {sent ? (
        <div className="grid justify-items-center gap-2 py-1">
          <Badge role="status" variant="good"><Check aria-hidden size={14} className="icon-pop" />{m.sent}</Badge>
          <SupplierDemoLink supplierId={supplierId} supplierName={supplierName} />
        </div>
      ) : error ? (
        <RetryNote error={error} retry={ask} />
      ) : (
        <Button variant="ghost" loading={pending} onClick={ask}>{m.ask}</Button>
      )}
    </div>
  );
}

/** The first warning, with a "+N" that opens every warning and what it means. */
export function Warnings({ flags, profile = [], requirements = [] }: {
  flags: CandidateFlag[]; profile?: ProfileWarning[]; requirements?: string[];
}) {
  const [open, setOpen] = useState(false);
  const items = [
    ...requirements.map(label => ({ key: label, label, hint: null })),
    ...profile.map((warning, i) => ({ key: warning.kind + i, label: m.profileWarning(warning.message), hint: null })),
    ...flags.map((flag) => ({ key: flag, label: flagLabels[flag], hint: flagHints[flag] })),
  ];
  if (items.length === 0) return null;
  return (
    <div className="grid gap-2">
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? m.warningsHide : m.warningsShow}
        onClick={() => setOpen(!open)}
        className="flex w-fit cursor-pointer flex-wrap items-center gap-1.5 rounded-full text-left"
      >
        <Badge variant="warn">{items[0].label}</Badge>
        {items.length > 1 && <Badge variant="warn">{m.warningMore(items.length - 1)}</Badge>}
        <ChevronDown aria-hidden size={14} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul className="grid gap-2 rounded-lg bg-paper p-3 text-xs/5">
          {items.map(({ key, label, hint }) => (
            <li key={key}>
              <span className="font-medium text-ink">{label}</span>
              {hint && <span className="text-muted"> · {hint}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function OfferCard({ candidate, companyType, certificates, request, material, today, recommended, rank, freightDetails }: OfferProps) {
  const { supplierName, supplierId, city, score, availability, freight, leadTime, flags,
    unitPriceTry, expectedTotalCostTry, expectedDowntimeCostTry } = candidate;
  const initials = supplierName.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toLocaleUpperCase("tr-TR");
  const warningOrder = ["capacity-insufficient", "misses-date", "capacity-unconfirmed", "price-unknown", "low-data"] as const;
  const orderedFlags = [...flags].sort((a, b) => warningOrder.indexOf(a as typeof warningOrder[number]) - warningOrder.indexOf(b as typeof warningOrder[number]));

  return (
    <article className="relative flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-white px-4 pt-7 pb-4 text-sm text-ink">
      {(recommended || rank === 1) && (
        <span className="absolute -top-2.5 left-4 rounded-md bg-ink px-2.5 py-1 text-xs font-medium text-white">
          {sortLabels.recommended}
        </span>
      )}
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-paper font-semibold">
          {initials}
        </span>
        <div className="min-w-0">
          <h3 className="text-[15px]/5 font-semibold wrap-anywhere">
            {rank && <span className="mr-1.5 font-normal text-muted">{rank}.</span>}
            <Link className="underline-offset-4 hover:underline" href={`/suppliers/${encodeURIComponent(supplierId)}`}>
              {supplierName}
            </Link>
          </h3>
          <p className="mt-1 text-xs text-muted">
            {city} · {m.distance(freight.distanceKm)}{companyType && ` · ${companyTypes[companyType]}`}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <RelationBadge relation={candidate.relation} />
        {candidate.approval === "approved" && <Badge variant="good">{m.approved}</Badge>}
        {certificates && <TrustBadge certificates={certificates} today={today} />}
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          {score.scope === "network" ? m.networkScore : m.score}
          <ScoreBadge score={score.score} />
          {score.score !== null ? m.deliveries(score.deliveries)
            : score.hiddenReason === "too-few-buyers" ? m.tooFewBuyers : m.noDeliveries}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 border-y border-line py-3 tabular-nums">
        <div className="min-w-0"><p className="text-[11px] text-muted">{m.arrival}</p><p className="mt-1 text-sm font-medium">{formatDate(arrivalDate(today, leadTime))}</p><p className="text-[11px] text-muted">{m.timely(candidate.onTimeProbability)}</p></div>
        <div className="min-w-0"><p className="text-[11px] text-muted">{m.total}</p><p className="mt-1 text-sm font-medium">{expectedTotalCostTry === null ? m.quoteRequired : formatTry(expectedTotalCostTry)}</p></div>
        <div className="min-w-0"><p className="text-[11px] text-muted">{m.downtimeTile}</p><p className={`mt-1 text-sm font-medium ${expectedDowntimeCostTry === 0 ? "text-emerald-700" : expectedDowntimeCostTry > 0 ? "text-amber-800" : ""}`}>{expectedDowntimeCostTry === 0 ? m.zeroDowntime : expectedDowntimeCostTry > 0 ? formatTry(expectedDowntimeCostTry) : "—"}</p></div>
      </div>
      <div className="grid gap-1 text-xs/5">
        <p className="tabular-nums">{m.freight(freight)}</p>
        {freightDetails}
      </div>
      {!!candidate.matchedCapabilities?.length && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">{m.matchedCapabilities}</span>
          {candidate.matchedCapabilities.map(capability => (
            <Badge key={capability} variant="good">✓ {m.capabilities[capability] ?? capability}</Badge>
          ))}
        </div>
      )}
      {/* A card without warnings keeps the same row height, so the rows line up across cards. */}
      <div className="min-h-6">
        <Warnings flags={orderedFlags} profile={candidate.profileWarnings}
          requirements={certificates && requirementWarnings(certificates, material, request.neededBy, today, candidate.profileWarnings ?? [])} />
      </div>
      <details className="text-xs/5 text-muted">
          <summary className="cursor-pointer font-medium text-ink">{m.details}</summary>
          <ul className="mt-2 list-disc pl-4">
            {unitPriceTry !== null && <li>{unitPrice(unitPriceTry, material.unit)}</li>}
            <li>{formatDayRange(leadTime.totalDaysP50, leadTime.totalDaysP80)}</li>
            <li className="flex flex-wrap items-center gap-1.5">
              {m.capacity}
              <Badge variant={capacityColors[availability.status]}>{availabilityLabels[availability.status]}</Badge>
              {availability.availableQty !== null && formatQty(availability.availableQty, material.unit)}
            </li>
            {candidate.materialCostTry !== null && <li>{m.materialCost} · {formatTry(candidate.materialCostTry)}</li>}
            {extraFacts(candidate).map((fact) => <li key={fact}>{fact}</li>)}
            {availability.updatedAt && <li>{m.updated} · {formatDate(availability.updatedAt)}</li>}
          </ul>
        </details>
      <OfferActions candidate={candidate} request={request} material={material}
        key={`${supplierId}-${material.id}-${request.qty}-${request.neededBy}`} />
    </article>
  );
}
