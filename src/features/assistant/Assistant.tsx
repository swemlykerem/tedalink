"use client";

import { useEffect, useState } from "react";
import { Package, Sparkles, X } from "lucide-react";
import { Badge, Button, Card, Chip, EmptyState, InfoNote, Input, Select, Spinner, Textarea } from "@/components/ui";
import { messages as store } from "@/features/store/messages";
import type { MaterialsResponse, RecommendRequestBody, RecommendResponse, SuppliersResponse } from "@/lib/api-types";
import { apiJson, ApiRequestError, useApi } from "@/lib/client";
import { messages as m } from "./messages";
import { Results } from "./Results";
import { Retry } from "./Retry";

const labelStyle = "grid min-w-0 gap-1.5 text-sm font-medium text-ink";

export function Assistant({ prefill }: { prefill: RecommendRequestBody | null }) {
  const materials = useApi<MaterialsResponse>("/api/materials");
  const [text, setText] = useState(prefill?.text ?? "");
  const [includeNetwork, setIncludeNetwork] = useState(prefill?.includeNetwork ?? true);
  const [pending, setPending] = useState<RecommendRequestBody | null>(prefill);
  const [failure, setFailure] = useState<{ message: string; body: RecommendRequestBody } | null>(null);
  const [result, setResult] = useState<RecommendResponse | null>(null);
  // The "read by" badge only makes sense when a sentence was read.
  const [fromText, setFromText] = useState(false);
  const [materialId, setMaterialId] = useState(prefill?.materialId ?? "");
  const [qty, setQty] = useState(String(prefill?.qty ?? ""));
  const [neededBy, setNeededBy] = useState(prefill?.neededBy ?? "");
  const [excluded, setExcluded] = useState(prefill?.excludeSupplierId);

  useEffect(() => {
    if (!pending) return;
    let active = true;
    // Skip the discarded effect when React replays the initial URL request.
    queueMicrotask(async () => {
      if (!active) return;
      try {
        const response = await apiJson<RecommendResponse>("/api/recommend", { body: pending });
        if (!active) return;
        const fields = response.recommendation?.request ?? response.parsed;
        setMaterialId(fields.materialId ?? "");
        setQty(String(fields.qty ?? ""));
        setNeededBy(fields.neededBy ?? "");
        setExcluded(response.recommendation?.request.excludeSupplierId ?? pending.excludeSupplierId);
        setResult(response);
        setFromText(Boolean(pending.text));
        setFailure(null);
      } catch (error) {
        if (active) {
          setFailure({
            body: pending,
            message: error instanceof ApiRequestError ? error.message : m.recommendError,
          });
        }
      } finally {
        if (active) setPending(null);
      }
    });
    return () => { active = false; };
  }, [pending]);

  const recommendation = result?.recommendation;
  // Recommendations omit company types. Load them once for all cards without blocking the result.
  const suppliers = useApi<SuppliersResponse>(recommendation?.candidates.length ? "/api/suppliers" : null);
  const request = recommendation?.request;
  const changed = request && (request.materialId !== materialId || request.qty !== Number(qty)
    || request.neededBy !== neededBy || request.excludeSupplierId !== excluded
    || request.includeNetwork !== includeNetwork);
  const options = materials.data?.materials ?? [];
  const selected = options.find((item) => item.id === materialId);
  const fallback = result?.material?.id === materialId ? result.material : null;
  const loading = pending !== null;
  const baseline = recommendation?.baseline;
  const excludedName = baseline?.supplierId === excluded ? baseline?.supplierName : m.currentSupplier;

  if (materials.data && !options.length && !materials.loading && !materials.error) {
    return <EmptyState icon={<Package size={40} />} title={store.noMaterials} text={store.noMaterialsText}
      action={<Button variant="secondary" onClick={materials.reload}>{m.retry}</Button>} />;
  }

  return (
    <div className="space-y-5">
      <Card>
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) setPending({ text: text.trim(), includeNetwork });
        }}>
          <label className={labelStyle}>
            {m.need}
            <Textarea rows={3} placeholder={m.placeholder} value={text} disabled={loading}
              onChange={(event) => setText(event.target.value)} />
          </label>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            {m.examplesLabel}
            {m.examples.map((example) => (
              <Chip key={example.label} active={text === example.text} title={example.text} disabled={loading}
                onClick={() => setText(example.text)}>
                {example.label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-ink" checked={includeNetwork}
                disabled={loading} onChange={(event) => setIncludeNetwork(event.target.checked)} />
              {m.network}
            </label>
            <Button type="submit" variant="accent" disabled={!text.trim() || loading} loading={!!pending?.text}>
              {!pending?.text && <Sparkles aria-hidden size={16} />}
              {m.suggest}
            </Button>
          </div>
        </form>
      </Card>

      {(prefill?.materialId || result) && (
        <Card id="ihtiyac" title={m.understood} actions={result && fromText && (
          <Badge variant={result.parseAiUsed ? "info" : "neutral"}>
            {result.parseAiUsed ? m.parsedAi : m.parsedRules}
          </Badge>
        )}>
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            setPending({
              materialId, qty: Number(qty), neededBy, includeNetwork,
              ...(excluded && { excludeSupplierId: excluded }),
            });
          }}>
            <div className="grid items-end gap-3 lg:grid-cols-[2fr_1fr_1fr]">
              <label className={labelStyle}>
                {m.material}
                <Select required value={materialId} disabled={loading || materials.loading}
                  onChange={(event) => setMaterialId(event.target.value)}>
                  <option value="">{m.choose}</option>
                  {materialId && !selected && <option value={materialId}>{fallback?.name ?? m.choose}</option>}
                  {options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </Select>
              </label>
              <label className={labelStyle}>
                {m.quantity}
                <span className="flex items-center gap-2">
                  <Input required type="number" min="0" step="any" value={qty} disabled={loading}
                    onChange={(event) => setQty(event.target.value)} />
                  {selected?.unit ?? fallback?.unit}
                </span>
              </label>
              <label className={labelStyle}>
                {m.date}
                <Input required type="date" min={materials.data?.today} value={neededBy} disabled={loading}
                  onChange={(event) => setNeededBy(event.target.value)} />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {excluded && (
                <button type="button" disabled={loading} title={m.removeExclusion}
                  className="flex max-w-full cursor-pointer items-center gap-2 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium hover:border-ink"
                  onClick={() => setExcluded(undefined)}>
                  <span className="truncate">{m.excluded}: {excludedName}</span>
                  <X aria-hidden size={14} />
                </button>
              )}
              <Button type="submit" variant="secondary" className="ml-auto"
                loading={loading && !pending.text}
                disabled={loading || !materialId || !(Number(qty) > 0) || !neededBy}>
                {m.recalculate}
              </Button>
            </div>
            {!!result?.missing.length && <InfoNote>{m.missing(result.missing)}</InfoNote>}
          </form>
        </Card>
      )}

      {materials.loading && <Spinner />}
      {materials.error && <Retry message={m.loadError} onRetry={materials.reload} />}
      {loading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> {m.loading}
        </p>
      ) : failure ? (
        <Retry message={failure.message} onRetry={() => setPending(failure.body)} />
      ) : result && !result.missing.length && materials.data && result.material && (
        changed ? <InfoNote>{m.changed}</InfoNote> : <Results recommendation={recommendation ?? null}
          suppliers={suppliers.data?.items} material={result.material} today={materials.data.today} />
      )}
    </div>
  );
}
