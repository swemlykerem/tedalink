"use client";

import { AlertTriangle, ClipboardPaste, Package } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonClass, EmptyState, InfoNote, Input, Textarea } from "@/components/ui";
import { RetryNote } from "@/features/overview/ApiContent";
import type { StockResponse, StockRow } from "@/lib/api-types";
import { apiJson, ApiRequestError } from "@/lib/client";
import { formatDate, formatDays } from "@/lib/format";
import { messages as m } from "./messages";
import { draftFor, evaluate, parsePaste, type Change, type Draft } from "./stock";

const decimal = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 15 });

function Paste({ rows, disabled, apply }: { rows: StockRow[]; disabled: boolean; apply: (items: Change[]) => void }) {
  const [text, setText] = useState("");
  const preview = text ? parsePaste(text, rows) : [];
  const matches = preview.flatMap(item => item.change ?? []);
  return (
    <details className="rounded-xl border border-line p-4 sm:p-5">
      <summary className="cursor-pointer text-sm font-semibold">
        <ClipboardPaste aria-hidden className="mr-2 inline" size={17} />{m.paste}
      </summary>
      <p className="mt-3 mb-2 text-[13px]/5 text-muted">{m.hint}</p>
      <Textarea aria-label={m.paste} placeholder={m.example} rows={3} value={text} disabled={disabled}
        onChange={event => setText(event.target.value)} />
      {preview.length > 0 && (
        <div className="mt-4 space-y-3">
          <h2 className="text-xs font-semibold tracking-widest uppercase">{m.preview}</h2>
          <ul className="max-h-52 divide-y divide-line overflow-auto text-sm">
            {preview.map(({ label, change, issue }, index) => (
              <li key={index} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="wrap-anywhere">{label || "—"}</span>
                {change && <span className="tabular-nums">
                  {m.onHandQty} {decimal.format(change.onHandQty)} · {rows.find(r => r.materialId === change.materialId)?.use
                    ? m.fromPlan : `${m.dailyUseQty} ${decimal.format(change.dailyUseQty)}`}
                </span>}
                {issue && <span className="text-rose-700">{m[issue]}</span>}
              </li>
            ))}
          </ul>
          <Button variant="secondary" disabled={disabled || !matches.length} onClick={() => {
            apply(matches);
            setText("");
          }}>{m.apply(matches.length)}</Button>
        </div>
      )}
    </details>
  );
}

const headings = [m.material, m.unit, m.onHandQty, m.dailyUseQty, m.cover, m.stockOut, m.updated];
const cell = "min-w-0 sm:px-2 sm:py-4 lg:px-4";
const label = "mb-1 block text-xs font-normal text-muted sm:hidden";

export function StockEditor({ initial, viewer }: { initial: StockResponse; viewer: boolean }) {
  const [{ rows, today }, setStock] = useState(() => ({
    today: initial.today, rows: [...initial.rows, ...(initial.plannedOnly ?? [])],
  }));
  const [drafts, setDrafts] = useState(new Map<string, Draft>());
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  if (!rows.length) return (
    <EmptyState icon={<Package size={32} />} title={m.empty} text={m.emptyText}
      action={<Link href="/ice-aktar" className={buttonClass()}>{m.import}</Link>} />
  );

  const entries = rows.map(row => {
    const draft = drafts.get(row.materialId) ?? draftFor(row);
    return { row, draft, ...evaluate(row, draft, today) };
  });
  const changes = entries.flatMap(item => item.change ?? []);
  const invalid = entries.some(item => item.invalid);

  function edit(updates: [string, Draft][], message = "") {
    setDrafts(previous => new Map([...previous, ...updates]));
    setNotice(message);
    setError("");
  }

  async function save() {
    if (viewer || saving || invalid || !changes.length) return;
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const { updatedAt } = await apiJson<{ updatedAt: string }>("/api/stock", {
        method: "PUT", body: { rows: changes },
      });
      setStock({ today: updatedAt, rows: entries.map(({ row, change }) =>
        change ? { ...row, ...change, updatedAt } : row) });
      setDrafts(new Map());
      setNotice(m.saved);
    } catch (cause) {
      setError(cause instanceof ApiRequestError ? cause.message : m.failed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {viewer ? <InfoNote>{m.viewer}</InfoNote> : (
        <Paste rows={rows} disabled={saving} apply={items =>
          edit(items.map(item => [item.materialId, draftFor(item)]), m.applied)} />
      )}
      <p className="text-[13px]/5 text-muted">{m.note}</p>
      <div className="sm:overflow-x-auto sm:rounded-xl sm:border sm:border-line">
        <table aria-label={m.title} className="block w-full text-left text-sm tabular-nums sm:table sm:min-w-[800px]">
          <thead className="hidden bg-paper text-xs text-muted sm:table-header-group">
            <tr>{headings.map(title => <th key={title} scope="col" className={cell}>{title}</th>)}</tr>
          </thead>
          <tbody className="grid gap-4 sm:table-row-group sm:divide-y sm:divide-line">
            {entries.map(({ row, draft, coverDays, stockOutDate, source, short, invalid }) => (
              <tr key={row.materialId} className="grid grid-cols-2 gap-4 rounded-xl border border-line p-4 sm:table-row sm:border-0">
                <th scope="row" className={`${cell} col-span-2 font-medium wrap-anywhere sm:max-w-52`}>
                  {row.name}
                </th>
                <td className={`${cell} col-span-2`}><span className={label}>{m.unit}</span>{row.unit}</td>
                {(["onHandQty", "dailyUseQty"] as const).map(field => (
                  <td key={field} className={`${cell} sm:w-[15%]`}>
                    <span className={label}>{m[field]}</span>
                    {field === "dailyUseQty" && row.use ? (
                      <>
                        {decimal.format(row.use.average)}
                        <Link className="mt-1 block text-xs text-muted underline underline-offset-2" href="/uretim">
                          {m.fromPlan}
                        </Link>
                      </>
                    ) : viewer ? (row[field] === null ? "—" : decimal.format(row[field])) : (
                      <Input type="number" inputMode="decimal" step="any" min={0} disabled={saving}
                        aria-label={`${row.name} · ${m[field]}`} aria-invalid={invalid} value={draft[field]}
                        onChange={event => edit([[row.materialId, { ...draft, [field]: event.target.value }]])} />
                    )}
                  </td>
                ))}
                <td className={cell}>
                  <span className={label}>{m.cover}</span>
                  <span className={short ? "font-semibold text-rose-700" : ""}>
                    {short && <AlertTriangle aria-hidden size={14} className="mr-1 inline" />}
                    {coverDays === null ? "—" : formatDays(coverDays)}
                  </span>
                  {short && row.nextArrival && <span className="mt-1 block text-xs text-muted">{m.arrival(formatDate(row.nextArrival))}</span>}
                  {coverDays !== null && source && <span className="mt-1 block text-xs text-muted">{m[source]}</span>}
                </td>
                <td className={cell}><span className={label}>{m.stockOut}</span>{stockOutDate ? formatDate(stockOutDate) : "—"}</td>
                <td className={`${cell} col-span-2 text-muted`}><span className={label}>{m.updated}</span>{row.updatedAt ? formatDate(row.updatedAt) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!viewer && (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-line bg-white py-4 text-sm">
          {error && <RetryNote error={error} retry={save} />}
          <span role="status" className="min-w-0 flex-1 text-muted">
            {invalid ? m.validation : notice || (changes.length ? m.dirty(changes.length) : "")}
          </span>
          <Button onClick={save} loading={saving} disabled={invalid || !changes.length}>{m.save}</Button>
        </div>
      )}
    </div>
  );
}
