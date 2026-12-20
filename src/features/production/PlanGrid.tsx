import { ClipboardPaste } from "lucide-react";
import { useState } from "react";
import { Button, Card, Input, Select, Textarea } from "@/components/ui";
import { weekday } from "@/domain/dates";
import type { Product } from "@/domain/types";
import { formatDate } from "@/lib/format";
import { messages as m } from "./messages";
import { fillWeekdays, parsePlan, quantity, type Grid } from "./plan";

interface Props {
  products: Product[];
  dates: string[];
  grid: Grid;
  viewer: boolean;
  disabled: boolean;
  change: (value: Grid) => void;
  children: React.ReactNode;
}

const heading = (date: string) => `${m.days[weekday(date)]} ${formatDate(date).slice(0, -5)}`;

export function PlanGrid({ products, dates, grid, viewer, disabled, change, children }: Props) {
  const [selected, select] = useState("");
  const [amount, setAmount] = useState("");
  const [paste, setPaste] = useState("");
  const [applied, setApplied] = useState(false);
  const productId = grid.has(selected) ? selected : products[0]?.id;
  const preview = paste ? parsePlan(paste, products) : null;
  const update = (id: string, cells: string[]) => {
    change(new Map(grid).set(id, cells));
    setApplied(false);
  };

  return (
    <Card title={m.grid}>
      <p className="mb-4 text-[13px] text-muted">{products.length ? m.gridHint : m.saveFirst}</p>
      {!!products.length && <>
        {!viewer && (
          <fieldset disabled={disabled} className="mb-5 min-w-0 space-y-4">
            <div className="flex flex-wrap items-end gap-3 text-xs text-muted">
              <label className="min-w-0 grow basis-52 sm:max-w-72">{m.product}
                <Select className="mt-1" value={productId} onChange={e => select(e.target.value)}>
                  {products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.unit})</option>)}
                </Select>
              </label>
              <label className="w-32">{m.amount}
                <Input className="mt-1" inputMode="decimal" value={amount}
                  aria-invalid={quantity(amount) === null} onChange={e => setAmount(e.target.value)} />
              </label>
              <Button variant="secondary" size="sm" className="min-h-10"
                disabled={!amount.trim() || quantity(amount) === null}
                onClick={() => update(productId, fillWeekdays(dates, grid.get(productId)!, amount))}>
                {m.fill}
              </Button>
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">
                <ClipboardPaste size={16} className="mr-2 inline" aria-hidden />{m.paste}
              </summary>
              <p className="my-2 text-[13px] text-muted">{m.pasteHint}</p>
              <Textarea aria-label={m.paste} value={paste} onChange={e => {
                setPaste(e.target.value);
                setApplied(false);
              }} />
              {paste && !preview && <p role="alert" className="mt-2 text-xs text-rose-700">{m.pasteInvalid}</p>}
              {preview && (
                <div className="mt-3 space-y-3">
                  <ul className="max-h-40 overflow-auto text-xs text-muted">
                    {products.filter(p => preview.has(p.id)).map(p => (
                      <li key={p.id} className="py-1 wrap-anywhere">{p.name} · {preview.get(p.id)!.map(v => v || "0").join(" · ")}</li>
                    ))}
                  </ul>
                  <Button size="sm" variant="secondary" onClick={() => {
                    change(new Map([...grid, ...preview]));
                    setPaste("");
                    setApplied(true);
                  }}>{m.apply}</Button>
                </div>
              )}
              {applied && <p className="mt-2 text-xs text-muted" role="status">{m.applied}</p>}
            </details>
          </fieldset>
        )}
        <div className="max-w-full overflow-x-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label={m.grid}>
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="text-xs text-muted">
              <tr>
                <th scope="col" className="sticky left-0 z-10 min-w-28 border-r border-line bg-white p-3">{m.product}</th>
                {dates.map(date => <th key={date} scope="col"
                  className={`min-w-24 px-2 py-3 text-center whitespace-nowrap ${weekday(date) >= 5 ? "bg-paper" : ""}`}>
                  {heading(date)}
                </th>)}
              </tr>
            </thead>
            <tbody>
              {products.map(({ id, name, unit }) => {
                const row = grid.get(id)!;
                return (
                  <tr key={id} className="border-t border-line">
                    <th scope="row" className="sticky left-0 z-10 max-w-40 border-r border-line bg-white p-3 font-medium wrap-anywhere">
                      {name}<span className="block text-xs font-normal text-muted">{unit}</span>
                    </th>
                    {dates.map((date, i) => (
                      <td key={date} className={`px-1.5 py-3 text-center ${weekday(date) >= 5 ? "bg-paper" : ""}`}>
                        {viewer ? row[i] || "0" : <Input aria-label={`${name} · ${heading(date)}`}
                          inputMode="decimal" className="text-center" placeholder="0" disabled={disabled}
                          value={row[i]} aria-invalid={quantity(row[i]) === null}
                          onChange={e => update(id, row.map((v, j) => i === j ? e.target.value : v))} />}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {children}
      </>}
    </Card>
  );
}
