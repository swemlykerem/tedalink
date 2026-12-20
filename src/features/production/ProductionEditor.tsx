"use client";

import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonClass, Card, EmptyState, InfoNote } from "@/components/ui";
import { planDates, planDays } from "@/domain/production";
import { RetryNote } from "@/features/overview/ApiContent";
import type { ProductInput, ProductionResponse } from "@/lib/api-types";
import { apiJson, ApiRequestError } from "@/lib/client";
import { formatDate, formatQty } from "@/lib/format";
import { messages as m } from "./messages";
import { gridFor, quantity } from "./plan";
import { PlanGrid } from "./PlanGrid";
import { recipeIssue, recipesFor, Recipes } from "./Recipes";

function Requirements({ data }: { data: ProductionResponse }) {
  const materials = new Map(data.materials.map(mat => [mat.id, mat]));
  return (
    <Card title={m.needs}>
      {!data.requirements.length ? (
        <EmptyState icon={<CalendarDays size={32} />} title={m.noPlan} text={m.noPlanText} />
      ) : <>
        <p className="mb-3 text-[13px]/5 text-muted">{m.savedOnly} {m.average}</p>
        <ul className="divide-y divide-line text-sm tabular-nums">
          {data.requirements.map(({ materialId, onHandQty, total, forecast }) => {
            const { name, unit } = materials.get(materialId)!;
            const shortage = forecast && onHandQty !== null && total > onHandQty &&
              forecast.coverDays !== null && forecast.coverDays < planDays;
            return (
              <li key={materialId} className="grid grid-cols-2 items-center gap-4 py-4 wrap-anywhere lg:grid-cols-[1.2fr_1fr_1fr_2fr]">
                <h3 className="col-span-2 font-semibold lg:col-span-1">{name}</h3>
                <div><span className="mb-1 block text-xs text-muted">{m.total}</span>{formatQty(total, unit)}</div>
                <div>
                  <span className="mb-1 block text-xs text-muted">{m.stock}</span>
                  {onHandQty === null ? <Link className="underline underline-offset-4" href="/stok">{m.enterStock}</Link>
                    : formatQty(onHandQty, unit)}
                </div>
                {forecast && onHandQty !== null && (
                  <div className="col-span-2 flex flex-wrap items-center justify-between gap-3 lg:col-span-1">
                    {shortage ? <>
                      <span className="font-medium">{m.stops(formatDate(forecast.stopDate))}</span>
                      <Link className={buttonClass("accent", "sm")} href={`/assistant?${new URLSearchParams({
                        materialId, qty: String(total - onHandQty), neededBy: forecast.stopDate,
                      })}`}>{m.planB}</Link>
                    </> : <span>{m.covered(formatDate(forecast.stopDate))}</span>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </>}
    </Card>
  );
}

type Section = "products" | "plan";

export function ProductionEditor({ initial, viewer }: { initial: ProductionResponse; viewer: boolean }) {
  const [data, setData] = useState(initial);
  const [recipes, setRecipes] = useState(() => recipesFor(initial));
  const [grid, setGrid] = useState(() => gridFor(initial));
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<Section | null>(null);
  const [saved, setSaved] = useState<Section | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dates = planDates(data.today);
  const issue = editing === "products" ? recipeIssue(recipes) :
    [...grid.values()].some(row => row.some(cell => quantity(cell) === null)) ? m.invalidQty : "";

  function edit(section: Section) {
    setEditing(section);
    setSaved(null);
    setError("");
  }

  function reset(next: ProductionResponse) {
    setRevision(value => value + 1);
    setData(next);
    setRecipes(recipesFor(next));
    setGrid(gridFor(next));
    setEditing(null);
    setError("");
  }

  async function save() {
    if (!editing || viewer || saving || issue) return;
    setSaving(true);
    setError("");
    try {
      const body = editing === "products" ? {
        products: recipes.map(({ id, name, unit, materials }): ProductInput => ({
          id, name, unit, materials: materials.map(({ materialId, amount }) => ({ materialId, qtyPerUnit: quantity(amount)! })),
        })),
      } : {
        plan: [...grid].flatMap(([productId, cells]) =>
          cells.map((value, i) => ({ productId, date: dates[i], qty: quantity(value)! }))),
      };
      const next = await apiJson<ProductionResponse>(`/api/production/${editing}`, { method: "PUT", body });
      reset(next);
      setSaved(editing);
    } catch (cause) {
      setError(cause instanceof ApiRequestError ? cause.message : m.failed);
    } finally {
      setSaving(false);
    }
  }

  function actions(section: Section) {
    if (viewer) return null;
    const active = editing === section;
    const products = section === "products";
    return (
      <div className="mt-4 flex flex-wrap items-center justify-end gap-3 text-sm">
        {active && error && <RetryNote error={error} retry={save} />}
        {active && issue && <span className="mr-auto text-xs text-muted">{issue}</span>}
        {section === saved && <span className="mr-auto text-muted" role="status">{products ? m.productsSaved : m.planSaved}</span>}
        {active && <Button variant="ghost" disabled={saving} onClick={() => reset(data)}>{m.cancel}</Button>}
        <Button loading={active && saving} disabled={!active || !!issue} onClick={save}>
          {products ? m.saveProducts : m.savePlan}
        </Button>
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6">
      {viewer && <InfoNote>{m.viewer}</InfoNote>}
      <Recipes data={data} rows={recipes} viewer={viewer} disabled={saving || editing === "plan"}
        change={rows => { setRecipes(rows); edit("products"); }}>
        {actions("products")}
      </Recipes>
      {editing === "products" && !!data.products.length && <InfoNote>{m.saveFirst}</InfoNote>}
      <PlanGrid key={revision} products={data.products} dates={dates} grid={grid} viewer={viewer}
        disabled={saving || editing === "products"}
        change={value => { setGrid(value); edit("plan"); }}>
        {actions("plan")}
      </PlanGrid>
      <Requirements data={data} />
    </div>
  );
}
