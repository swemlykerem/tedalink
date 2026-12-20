import { Boxes, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { Button, buttonClass, Card, EmptyState, Input, Select } from "@/components/ui";
import type { ProductionResponse } from "@/lib/api-types";
import { messages as m } from "./messages";
import { productKey, quantity } from "./plan";

type Ingredient = { materialId: string; amount: string };
export type Recipe = { key: string; id?: string; name: string; unit: string; materials: Ingredient[] };

export function recipesFor(data: ProductionResponse): Recipe[] {
  return data.products.map(({ id, name, unit }) => ({
    key: id, id, name, unit,
    materials: data.productMaterials.filter(item => item.productId === id)
      .map(({ materialId, qtyPerUnit }) => ({ materialId, amount: String(qtyPerUnit) })),
  }));
}

export function recipeIssue(rows: Recipe[]) {
  if (rows.some(p => !p.name.trim() || !p.unit.trim() ||
    p.materials.some(item => !item.materialId || !quantity(item.amount)))) return m.invalidRecipe;
  if (new Set(rows.map(p => productKey(p.name))).size !== rows.length ||
    rows.some(p => new Set(p.materials.map(item => item.materialId)).size !== p.materials.length)) return m.duplicate;
  return "";
}

interface Props {
  data: ProductionResponse;
  rows: Recipe[];
  viewer: boolean;
  disabled: boolean;
  change: (rows: Recipe[]) => void;
  children: React.ReactNode;
}

export function Recipes({ data, rows, viewer, disabled, change, children }: Props) {
  const { materials } = data;
  const update = (row: Recipe, patch: Partial<Recipe>) =>
    change(rows.map(p => p === row ? { ...p, ...patch } : p));
  const add = !viewer && (
    <Button variant="secondary" size="sm" disabled={disabled} onClick={() =>
      change([...rows, { key: crypto.randomUUID(), name: "", unit: m.defaultUnit, materials: [] }])}>
      <Plus size={15} aria-hidden />{m.addProduct}
    </Button>
  );
  return (
    <Card title={m.recipes} actions={rows.length ? add : undefined}>
      {!rows.length && <EmptyState icon={<Boxes size={32} />} title={m.noProducts} text={m.start} action={add} />}
      {!!rows.length && !materials.length && <p className="mb-4 text-sm text-muted">{m.noMaterials}{" "}
        <Link className={buttonClass("secondary", "sm")} href="/ice-aktar">{m.import}</Link>
      </p>}
      <div className="grid gap-5 xl:grid-cols-2">
        {rows.map(row => {
          const setItem = (index: number, patch: Partial<Ingredient>) => update(row, {
            materials: row.materials.map((item, i) => i === index ? { ...item, ...patch } : item),
          });
          return (
            <fieldset key={row.key} disabled={disabled || viewer}
              className="min-w-0 space-y-4 rounded-xl border border-line p-3 text-xs text-muted sm:p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-end gap-2">
                <label>{m.name}
                  <Input className="mt-1" maxLength={200} value={row.name}
                    onChange={e => update(row, { name: e.target.value })} />
                </label>
                <label>{m.unit}
                  <Input className="mt-1" maxLength={200} value={row.unit}
                    onChange={e => update(row, { unit: e.target.value })} />
                </label>
                {!viewer && <Button variant="ghost" size="sm" className="h-10 px-2"
                  aria-label={`${m.removeProduct} · ${row.name}`}
                  onClick={() => change(rows.filter(p => p !== row))}><Trash2 size={16} /></Button>}
              </div>
              {row.materials.map(({ materialId, amount }, i) => {
                const unit = materials.find(mat => mat.id === materialId)?.unit;
                return (
                  <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 border-t border-line pt-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
                    <label className="col-span-2 min-w-0 sm:col-span-1">{m.material}
                      <Select className="mt-1" value={materialId} onChange={e => setItem(i, { materialId: e.target.value })}>
                        <option value="">{m.choose}</option>
                        {materials.map(mat => <option key={mat.id} value={mat.id}
                          disabled={row.materials.some((other, j) => j !== i && other.materialId === mat.id)}>
                          {mat.name}
                        </option>)}
                      </Select>
                    </label>
                    <label className="min-w-0">{m.perUnit}{unit && ` (${unit})`}
                      <Input className="mt-1" inputMode="decimal" value={amount}
                        aria-invalid={!!amount && !quantity(amount)} onChange={e => setItem(i, { amount: e.target.value })} />
                    </label>
                    {!viewer && <Button variant="ghost" size="sm" className="h-10 px-2" aria-label={m.removeMaterial}
                      onClick={() => update(row, { materials: row.materials.filter((_, j) => j !== i) })}><X size={16} /></Button>}
                  </div>
                );
              })}
              {!viewer && row.materials.length < materials.length &&
                <Button size="sm" variant="secondary" onClick={() => update(row, {
                  materials: [...row.materials, { materialId: "", amount: "" }],
                })}><Plus size={14} aria-hidden />{m.addMaterial}</Button>}
            </fieldset>
          );
        })}
      </div>
      {data.products.some(p => !rows.some(row => row.id === p.id)) &&
        <p className="mt-3 text-sm text-muted">{m.deleted}</p>}
      {children}
    </Card>
  );
}
