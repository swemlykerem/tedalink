"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PackageSearch, SearchX } from "lucide-react";
import {
  Breadcrumbs, Button, buttonClass, Card, EmptyState, InfoNote, Input, PageHeader, Select, Spinner,
} from "@/components/ui";
import { addDays } from "@/domain/dates";
import type { IsoDate, Material, Recommendation, RecommendationRequest, SupplierCertificate } from "@/domain/types";
import { ApiContent, RetryNote } from "@/features/overview/ApiContent";
import type { MaterialsResponse, RecommendResponse } from "@/lib/api-types";
import { apiJson, ApiRequestError, useApi } from "@/lib/client";
import { categoryLabels } from "@/lib/labels";
import { defaultFilters, filterOffers, sortOffers, type OfferFilters, type OfferSort } from "./helpers";
import { home, materials, messages as m, sortLabels } from "./messages";
import { OfferCard } from "./OfferCard";
import { QuantityField } from "./QuantityField";

const relations = [["all", m.all], ["own", m.ownFilter], ["network", m.fromNetwork]] as const;
const checks = [
  ["approved", m.approvedFilter], ["confirmed", m.confirmedFilter],
  ["onTime", m.onTimeFilter], ["priced", m.pricedFilter],
] as const;

function Filters({ filters, change }: { filters: OfferFilters; change: (filters: OfferFilters) => void }) {
  return (
    <aside className="lg:sticky lg:top-6 lg:w-64 lg:shrink-0 lg:self-start">
      <Card title={m.filters}>
        <div className="space-y-5 text-sm">
          <fieldset className="flex flex-wrap gap-3 lg:flex-col">
            <legend className="mb-3 font-medium">{m.relation}</legend>
            {relations.map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input type="radio" name="relation" value={key} checked={filters.relation === key}
                  className="size-4 accent-ink" onChange={() => change({ ...filters, relation: key })} />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-3 border-t border-line pt-5 lg:flex-col">
            {checks.map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input type="checkbox" checked={filters[key]} className="size-4 accent-ink"
                  onChange={(event) => change({ ...filters, [key]: event.target.checked })} />
                {label}
              </label>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={() => change(defaultFilters)}>{m.clear}</Button>
        </div>
      </Card>
    </aside>
  );
}

type MaterialProps = { material: Material; today: IsoDate };

function Listing({ material, today, quantity }: MaterialProps & { quantity: number }) {
  const trust = useApi<{ id: string; certificates: SupplierCertificate[] }[]>("/api/certificates");
  const certificates = new Map(trust.data?.map(row => [row.id, row.certificates]));
  const [request, setRequest] = useState<RecommendationRequest>({
    materialId: material.id, qty: quantity, neededBy: addDays(today, 5), includeNetwork: true,
  });
  const [result, setResult] = useState<Recommendation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const [filters, setFilters] = useState(defaultFilters);
  const [sort, setSort] = useState<OfferSort>("recommended");

  useEffect(() => {
    let active = true;
    queueMicrotask(async () => {
      if (!active) return;
      try {
        const response = await apiJson<RecommendResponse>("/api/recommend", { body: { ...request, explain: false } });
        if (!active) return;
        if (response.recommendation) setResult(response.recommendation);
        else setError(m.offersError);
      } catch (cause) {
        if (active) setError(cause instanceof ApiRequestError ? cause.message : m.offersError);
      }
    });
    return () => { active = false; };
  }, [request]);

  function readRequest(form: HTMLFormElement): RecommendationRequest {
    const fields = new FormData(form);
    return {
      materialId: material.id, qty: Number(fields.get("qty")),
      neededBy: String(fields.get("neededBy")), includeNetwork: fields.has("includeNetwork"),
    };
  }

  function update(next: RecommendationRequest) {
    setChanged(false);
    setError(null);
    setResult(null);
    setRequest(next);
  }

  const loading = !error && !result;
  const candidates = result?.candidates ?? [];
  const offers = sortOffers(filterOffers(candidates, filters), sort);
  const category = categoryLabels[material.category];

  return (
    <>
      <PageHeader title={material.name} subtitle={`${category} · ${material.unit}`}
        trail={<Breadcrumbs items={[
          home, materials, { label: category, href: `/malzemeler?kategori=${material.category}` }, { label: material.name },
        ]} />} />
      <div className="space-y-5">
        {material.requiresApproval && <InfoNote>{m.approval}</InfoNote>}
        <Card>
          <form className="grid items-end gap-4 text-sm sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto]"
            onChange={(event) => {
              const draft = readRequest(event.currentTarget);
              setChanged(draft.qty !== request.qty || draft.neededBy !== request.neededBy
                || draft.includeNetwork !== request.includeNetwork);
            }}
            onSubmit={(event) => {
              event.preventDefault();
              update(readRequest(event.currentTarget));
            }}>
            <QuantityField qty={request.qty} unit={material.unit} disabled={loading} />
            <label className="grid min-w-0 gap-1.5 font-medium">
              {m.date}
              <Input name="neededBy" type="date" required min={today} defaultValue={request.neededBy} disabled={loading} />
            </label>
            <label className="flex min-h-10 items-center gap-2">
              <input name="includeNetwork" type="checkbox" defaultChecked={request.includeNetwork}
                className="size-4 accent-ink" disabled={loading} />
              {m.network}
            </label>
            <Button type="submit" loading={loading}>{m.update}</Button>
          </form>
        </Card>
      </div>
      <div className="mt-7 flex flex-col gap-6 lg:flex-row">
        <Filters filters={filters} change={setFilters} />
        <div className="min-w-0 flex-1">
          {changed ? (
            <InfoNote>{m.changed}</InfoNote>
          ) : loading ? (
            <div className="grid place-items-center py-12"><Spinner /></div>
          ) : error ? (
            <RetryNote error={error} retry={() => update({ ...request })} />
          ) : result && (
            <>
              <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
                <h2 aria-live="polite" className="text-sm font-semibold">{m.count(offers.length)}</h2>
                <Select aria-label={m.sort} className="max-w-full sm:w-auto" value={sort}
                  onChange={(event) => setSort(event.target.value as OfferSort)}>
                  {Object.entries(sortLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </Select>
              </div>
              {trust.error && <RetryNote error={trust.error} retry={trust.reload} />}
              {offers.length ? (
                <div className="grid items-start gap-x-4 gap-y-7 sm:grid-cols-2 xl:grid-cols-3">
                  {offers.map((candidate) => (
                    <OfferCard key={candidate.supplierId} candidate={candidate} material={material}
                      certificates={certificates.get(candidate.supplierId)}
                      request={result.request} today={today} recommended={candidate === candidates[0]} />
                  ))}
                </div>
              ) : (
                <EmptyState icon={<SearchX size={40} />} title={m.noResults}
                  text={candidates.length ? m.broaden : m.revise}
                  action={candidates.length ? (
                    <Button variant="secondary" onClick={() => setFilters(defaultFilters)}>{m.clear}</Button>
                  ) : <Link href={materials.href} className={buttonClass("secondary")}>{m.back}</Link>} />
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

export function MaterialListing({ id }: { id: string }) {
  return (
    <ApiContent<MaterialsResponse> path="/api/materials">
      {({ materials: items, summaries, today }) => {
        const material = items.find((item) => item.id === id);
        if (!material) {
          return <EmptyState icon={<PackageSearch size={40} />} title={m.missing} text={m.missingText}
            action={<Link href={materials.href} className={buttonClass()}>{m.back}</Link>} />;
        }
        const summary = summaries.find((item) => item.materialId === id);
        return <Listing material={material} today={today} quantity={summary?.typicalQty ?? 100} />;
      }}
    </ApiContent>
  );
}
