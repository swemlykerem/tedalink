import { CheckCircle2, Download, FileWarning } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, buttonClass, Card, EmptyState, InfoNote, Select, Stat } from "@/components/ui";
import { categoryLabels, categoryOrder } from "@/lib/labels";
import type { ImportCounts, MaterialChoice, Preview } from "@/lib/import-types";
import { errorCsv, type checkRows, type RowError } from "./check";
import { messages as m } from "./messages";

function downloadErrors(errors: RowError[]) {
  const url = URL.createObjectURL(new Blob([errorCsv(errors)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "hata-listesi.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Checks({ checked, total }: { checked: ReturnType<typeof checkRows>; total: number }) {
  const [limit, setLimit] = useState(25);
  const { rows, excluded, errors } = checked;
  return (
    <>
      <Card title={m.summary} actions={!excluded && <Badge variant="good">{m.clean}</Badge>}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label={m.dataRows} value={total} />
          <Stat label={m.valid} value={rows.length} />
          <Stat label={m.rejected} value={excluded} />
        </div>
        {rows.length + excluded < total && <p className="mt-4 text-sm text-muted">{m.grouped}</p>}
      </Card>
      {errors.length > 0 && (
        <Card title={m.errors}>
          <p className="mb-4 text-sm text-muted">{m.excluded}</p>
          <Button variant="secondary" onClick={() => downloadErrors(errors)}><Download size={16} />{m.download}</Button>
          <ul className="mt-4 max-h-80 divide-y divide-line overflow-auto text-sm">
            {errors.slice(0, limit).map(({ number, column, message }) => (
              <li key={number + column} className="grid gap-1 py-3 sm:grid-cols-[6rem_12rem_1fr]">
                <strong>{m.row} {number}</strong><span>{column}</span><span className="text-muted">{message}</span>
              </li>
            ))}
          </ul>
          {limit < errors.length && <Button variant="ghost" onClick={() => setLimit(limit + 50)}>{m.more}</Button>}
        </Card>
      )}
      {!rows.length && <EmptyState icon={<FileWarning />} title={m.noValid} text={m.noValidText} />}
    </>
  );
}

export function Counts({ counts }: { counts: ImportCounts }) {
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
      {(Object.keys(m.counts) as (keyof ImportCounts)[]).map(key => (
        <div key={key} className="border-l border-line pl-3">
          <dt className="text-xs text-muted">{m.counts[key]}</dt>
          <dd className="mt-1 text-2xl font-light tabular-nums">{counts[key]}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Review({ preview, choices, change }: {
  preview: Preview;
  choices: Record<string, MaterialChoice>;
  change: (choice: MaterialChoice) => void;
}) {
  const [limit, setLimit] = useState(30);
  const { counts, warnings, materials } = preview;
  return (
    <>
      <Card title={m.steps[3]}>
        <Counts counts={counts} />
        <p className="mt-5 text-sm text-muted">{m.confirm}</p>
      </Card>
      {(["missingCity", "missingWeight"] as const).map(key => warnings[key].length > 0 && (
        <InfoNote key={key}>
          <details>
            <summary className="cursor-pointer">{m[key]} ({warnings[key].length})</summary>
            <p className="mt-2 text-muted">{warnings[key].join(", ")}</p>
          </details>
        </InfoNote>
      ))}
      {materials.length > 0 && (
        <Card title={m.materials}>
          <div className="divide-y divide-line">
            {materials.slice(0, limit).map(({ key, name, code }) => {
              const choice = choices[key];
              return (
                <div key={key} className="grid items-center gap-3 py-4 md:grid-cols-[1fr_1fr_14rem]">
                  <div className="min-w-0 font-medium">{name}{code && <p className="text-xs text-muted">{code}</p>}</div>
                  <Select aria-label={m.category + " · " + name} value={choice.category}
                    onChange={e => change({ ...choice, category: e.target.value as MaterialChoice["category"] })}>
                    {categoryOrder.map(id => <option key={id} value={id}>{categoryLabels[id]}</option>)}
                  </Select>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" className="size-4 accent-ink" checked={choice.requiresApproval}
                      onChange={e => change({ ...choice, requiresApproval: e.target.checked })} />
                    {m.approval}
                  </label>
                </div>
              );
            })}
          </div>
          {materials.length > limit && <Button variant="secondary" onClick={() => setLimit(limit + 30)}>{m.more}</Button>}
        </Card>
      )}
    </>
  );
}

export function Result({ counts }: { counts: ImportCounts }) {
  return (
    <Card>
      <div role="status" className="mb-6 flex items-center gap-3">
        <CheckCircle2 aria-hidden size={24} /><h2 className="font-display text-xl">{m.saved}</h2>
      </div>
      <Counts counts={counts} />
      <div className="mt-7 flex flex-wrap gap-3">
        <Link href="/suppliers" className={buttonClass()}>{m.scores}</Link>
        <Link href="/uretici#uyarilar" className={buttonClass("secondary")}>{m.risks}</Link>
        <Link href="/stok" className={buttonClass("secondary")}>{m.stock}</Link>
      </div>
    </Card>
  );
}
