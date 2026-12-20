"use client";

import { Download, FileSpreadsheet, UploadCloud } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Badge, Button, Card, EmptyState, InfoNote, Input, Select } from "@/components/ui";
import { RetryNote } from "@/features/overview/ApiContent";
import { useMember } from "@/features/session/SessionProvider";
import { apiJson, ApiRequestError } from "@/lib/client";
import { formatDate } from "@/lib/format";
import { maxRows, type ImportCounts, type MaterialChoice, type Preview } from "@/lib/import-types";
import { canCheck, checkRows } from "./check";
import { columns, fields, lastMapping, remember, required, type Mapping } from "./columns";
import type { Cell, FileRow, Sheet } from "./csv";
import { readFile } from "./file";
import { messages as m } from "./messages";
import { guessCategory } from "./guessCategory";
import { Checks, Result, Review } from "./Review";

function display(cell: Cell) {
  return cell instanceof Date ? formatDate(cell.toISOString().slice(0, 10)) : String(cell ?? "").trim();
}

function FilePicker({ busy, pick, error }: { busy: boolean; pick: (file: File) => void; error: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  return (
    <Card>
      <div className={`rounded-xl border border-dashed px-4 py-12 text-center sm:py-16 ${drag ? "border-ink bg-paper" : "border-line"}`}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => {
          e.preventDefault();
          setDrag(false);
          if (!busy && e.dataTransfer.files[0]) pick(e.dataTransfer.files[0]);
        }}>
        <UploadCloud aria-hidden size={36} strokeWidth={1.4} className="mx-auto mb-4" />
        <h2 className="font-display text-xl">{m.drop}</h2>
        <p className="mt-2 text-muted">{m.formats}</p>
        <input ref={input} type="file" hidden accept=".csv,.xlsx,.xls" onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) pick(file);
        }} />
        <Button className="mt-6" loading={busy} onClick={() => input.current?.click()}>{busy ? m.reading : m.pick}</Button>
        <p className="mt-4 text-xs text-muted">{m.limits}</p>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl text-[13px] text-muted">{m.privacy}</p>
        <a download href="/ornek/siparis-gecmisi.csv" className="inline-flex items-center gap-2 font-medium underline underline-offset-4">
          <Download aria-hidden size={16} />{m.sample}
        </a>
      </div>
      {error && <div className="mt-4"><RetryNote error={error} retry={() => input.current?.click()} /></div>}
    </Card>
  );
}

function HeaderPicker({ rows, value, onChange }: {
  rows: FileRow[]; value: number; onChange: (index: number) => void;
}) {
  // Keep long spreadsheets out of the DOM while still allowing any header row.
  const options = useMemo(() => rows.slice(0, 100).map(({ number, cells }, i) => (
    <option key={number} value={i}>{number} · {cells.slice(0, 4).map(display).join(" · ").slice(0, 100)}</option>
  )), [rows]);
  return (
    <label className="min-w-0">{m.header}
      {rows.length <= 100 ? (
        <Select className="mt-1" value={value} onChange={e => onChange(Number(e.target.value))}>{options}</Select>
      ) : (
        <Input type="number" min={rows[0].number} max={rows[rows.length - 1].number}
          className="mt-1" defaultValue={rows[0].number} aria-invalid={value < 0}
          onChange={e => onChange(rows.findIndex(row => row.number === e.target.valueAsNumber))} />
      )}
    </label>
  );
}

function ColumnFields({ header, example, mapping, setMapping }: {
  header: Cell[]; example: Cell[]; mapping: Mapping; setMapping: (mapping: Mapping) => void;
}) {
  const options = header.map((cell, i) => (
    <option value={i} key={i}>{i + 1} · {display(cell) || m.column}</option>
  ));
  return (
    <>
      {[true, false].map(mandatory => (
        <Card key={String(mandatory)} title={mandatory ? m.required : m.optional}>
          {mandatory && <p className="mb-5 text-muted">{m.hint}</p>}
          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            {fields.filter(field => required.includes(field) === mandatory).map(field => {
              const index = mapping[field];
              return (
                <label key={field} className="min-w-0">
                  <span className="mb-1 block font-medium">{columns[field][0]}</span>
                  <Select value={index ?? ""} required={mandatory}
                    onChange={e => setMapping({ ...mapping, [field]: e.target.value === "" ? undefined : Number(e.target.value) })}>
                    <option value="">{mandatory ? m.choose : m.skip}</option>
                    {options}
                  </Select>
                  {index !== undefined && <span className="mt-1 block truncate text-xs text-muted">{display(example[index]) || "—"}</span>}
                </label>
              );
            })}
          </div>
        </Card>
      ))}
      {!canCheck(mapping) && <InfoNote>{required.some(k => mapping[k] === undefined) ? m.incomplete : m.duplicate}</InfoNote>}
    </>
  );
}

export function ImportWizard() {
  const { me: { organization, role } } = useMember();
  const companyId = organization.companyId!;
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [fileName, setFileName] = useState("");
  const [sheet, setSheet] = useState(0);
  const [headerIndex, setHeaderIndex] = useState(0);
  const [mapping, setMapping] = useState<Mapping>({});
  const [checked, setChecked] = useState<ReturnType<typeof checkRows>>();
  const [preview, setPreview] = useState<Preview>();
  const [choices, setChoices] = useState<Record<string, MaterialChoice>>({});
  const [result, setResult] = useState<ImportCounts>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const top = useRef<HTMLOListElement>(null);
  const rows = sheets[sheet]?.rows ?? [];
  const header = rows[headerIndex]?.cells ?? [];
  const total = headerIndex < 0 ? 0 : Math.max(0, rows.length - headerIndex - 1);
  const step = result ? 4 : preview ? 3 : checked ? 2 : sheets.length ? 1 : 0;
  if (role === "viewer" || role === "member") return <InfoNote>{m.noAccess}</InfoNote>;

  function reset() {
    setSheets([]);
    setFileName("");
    setMapping({});
    setChecked(undefined);
    setPreview(undefined);
    setChoices({});
    setResult(undefined);
    setError("");
  }

  function select(source: Sheet[], index: number, offset: number) {
    setSheet(index);
    setHeaderIndex(offset);
    setMapping(lastMapping(companyId, source[index].rows[offset]?.cells ?? []));
    setError("");
  }

  async function pick(file: File) {
    setBusy(true);
    setError("");
    try {
      const source = await readFile(file);
      setSheets(source);
      setFileName(file.name);
      select(source, source.findIndex(s => s.rows.length > 0), 0);
    } catch (cause) {
      setError(cause instanceof Error && cause.constructor === Error ? cause.message : m.failed);
    } finally { setBusy(false); }
  }

  function back() {
    setError("");
    if (preview) setPreview(undefined);
    else if (checked) setChecked(undefined);
    else reset();
    top.current?.scrollIntoView();
  }

  async function advance() {
    setError("");
    setBusy(true);
    try {
      if (!checked) {
        remember(companyId, header, mapping);
        await new Promise(resolve => setTimeout(resolve, 20));
        setChecked(checkRows(rows.slice(headerIndex + 1), mapping));
      } else if (!preview) {
        const data = await apiJson<Preview>("/api/import/preview", { body: { rows: checked.rows } });
        setChoices(Object.fromEntries(data.materials.map(({ key, name }) => [
          key, { key, category: guessCategory(name), requiresApproval: false },
        ])));
        setPreview(data);
      } else {
        const counts = await apiJson<ImportCounts>("/api/import", {
          body: { rows: checked.rows, choices: Object.values(choices) },
        });
        reset();
        setResult(counts);
      }
      top.current?.scrollIntoView();
    } catch (cause) {
      setError(cause instanceof ApiRequestError ? cause.message : m.failed);
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5 text-sm [overflow-wrap:anywhere]">
      <ol ref={top} className="flex scroll-mt-24 flex-wrap gap-2 sm:gap-5">
        {m.steps.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined}
            className={`flex items-center gap-2 text-xs sm:text-sm ${i === step ? "font-semibold" : "text-muted"}`}>
            <span className={`grid size-6 place-items-center rounded-full ${i === step ? "bg-ink text-white" : "bg-paper"}`}>{i + 1}</span>
            <span className={i === step ? "" : "hidden sm:inline"}>{label}</span>
          </li>
        ))}
      </ol>
      {organization.isDemo && <InfoNote>{m.demo}</InfoNote>}
      {step === 0 && <FilePicker busy={busy} pick={pick} error={error} />}
      {step === 1 && (
        <>
          <Card>
            <div className="flex flex-wrap items-center gap-3">
              <FileSpreadsheet aria-hidden size={20} /><strong>{fileName}</strong><Badge>{total} {m.dataRows.toLowerCase()}</Badge>
              <Button variant="ghost" size="sm" disabled={busy} onClick={reset}>{m.change}</Button>
            </div>
            <fieldset disabled={busy} className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2">
              {sheets.length > 1 && (
                <label className="min-w-0">{m.sheet}
                  <Select className="mt-1" disabled={busy} value={sheet} onChange={e => select(sheets, Number(e.target.value), 0)}>
                    {sheets.map((s, i) => <option key={i} value={i}>{s.sheet}</option>)}
                  </Select>
                </label>
              )}
              {!!rows.length && <HeaderPicker key={sheet} rows={rows} value={headerIndex}
                onChange={index => select(sheets, sheet, index)} />}
            </fieldset>
          </Card>
          {!total ? <EmptyState icon={<FileSpreadsheet />} title={m.empty} text={m.emptyHint} />
            : total > maxRows ? <InfoNote>{m.tooMany}</InfoNote>
            : <fieldset disabled={busy} className="min-w-0 space-y-5">
                <ColumnFields header={header} example={rows[headerIndex + 1].cells} mapping={mapping} setMapping={setMapping} />
              </fieldset>}
        </>
      )}
      {checked && !preview && <Checks checked={checked} total={total} />}
      {preview && <fieldset disabled={busy} className="min-w-0 space-y-5">
        <Review preview={preview} choices={choices} change={choice => setChoices({ ...choices, [choice.key]: choice })} />
      </fieldset>}
      {result && <Result counts={result} />}
      {step > 0 && error && <RetryNote error={error} retry={advance} />}
      {step > 0 && step < 4 && (
        <div className="flex flex-wrap justify-between gap-3">
          <Button disabled={busy} variant="secondary" onClick={back}>{checked && !preview ? m.edit : m.back}</Button>
          {checked && !preview && <Button disabled={busy} variant="ghost" onClick={reset}>{m.change}</Button>}
          <Button loading={busy} onClick={advance}
            disabled={!total || total > maxRows || !canCheck(mapping) || checked?.rows.length === 0 || (!!preview && organization.isDemo)}>
            {preview ? m.import : checked ? m.preview : m.check}
          </Button>
        </div>
      )}
      {result && <Button variant="ghost" onClick={reset}>{m.again}</Button>}
    </div>
  );
}
