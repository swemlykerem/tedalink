"use client";

import { CalendarRange, Check } from "lucide-react";
import { useState } from "react";
import { Badge, Breadcrumbs, Button, Card, EmptyState, Input, InfoNote, PageHeader, Spinner } from "@/components/ui";
import { useSupplierArea } from "@/features/supplier-area/SupplierContext";
import type { DeclareCapacityBody, PortalResponse } from "@/lib/api-types";
import { apiJson, ApiRequestError } from "@/lib/client";
import { formatDate } from "@/lib/format";

type Row = PortalResponse["capacity"][number];
type Week = Row["weeks"][number];

const cellKey = (materialId: string, weekStart: string) => `${materialId}|${weekStart}`;

/** The quantities in a row that differ from what is stored, as numbers; null if one is invalid. */
export function changedCells(row: Row, edits: Record<string, string>): { weekStart: string; qty: number }[] | null {
  const changes: { weekStart: string; qty: number }[] = [];
  for (const week of row.weeks) {
    const text = edits[cellKey(row.material.id, week.weekStart)];
    if (text === undefined || text === String(week.availableQty ?? "")) continue;
    const qty = Number(text);
    if (text.trim() === "" || !Number.isInteger(qty) || qty < 0) return null;
    changes.push({ weekStart: week.weekStart, qty });
  }
  return changes;
}

function SourceBadge({ week }: { week: Week }) {
  if (week.availableQty === null) return <span className="text-[11px] text-muted">Bildirilmedi</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge variant={week.source === "supplier-confirmed" ? "good" : "neutral"}>
        {week.source === "supplier-confirmed" ? "Talep için onaylı" : "Beyan"}
      </Badge>
      {week.updatedAt && <span className="text-[11px] text-muted">{formatDate(week.updatedAt)}</span>}
    </span>
  );
}

function CapacityRow({ row, supplierId, weeks, onSaved }: {
  row: Row;
  supplierId: string;
  weeks: string[];
  onSaved: () => void;
}) {
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [state, setState] = useState<{ kind: "idle" | "saving" | "saved" } | { kind: "error"; message: string }>({ kind: "idle" });
  const changes = changedCells(row, edits);

  async function save() {
    if (!changes?.length) return;
    setState({ kind: "saving" });
    try {
      for (const change of changes) {
        const body: DeclareCapacityBody = {
          supplierId, materialId: row.material.id, weekStart: change.weekStart, availableQty: change.qty,
        };
        await apiJson("/api/capacity", { method: "PUT", body });
      }
      setEdits({});
      setState({ kind: "saved" });
      onSaved();
    } catch (error) {
      setState({ kind: "error", message: error instanceof ApiRequestError ? error.message : "Kapasite kaydedilemedi." });
    }
  }

  return (
    <tr className="align-top">
      <th scope="row" className="px-4 py-4 text-left font-medium">
        {row.material.name}
        <span className="block text-[12px] font-normal text-muted">Birim: {row.material.unit}</span>
      </th>
      {weeks.map((weekStart) => {
        const week = row.weeks.find((w) => w.weekStart === weekStart)!;
        const key = cellKey(row.material.id, weekStart);
        const value = edits[key] ?? String(week.availableQty ?? "");
        return (
          <td key={weekStart} className="space-y-1.5 px-3 py-4">
            <Input
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              aria-label={`${row.material.name}, ${formatDate(weekStart)} haftası`}
              placeholder="—"
              value={value}
              onChange={(event) => {
                setState({ kind: "idle" });
                setEdits((current) => ({ ...current, [key]: event.target.value }));
              }}
              className="w-28 tabular-nums"
            />
            <SourceBadge week={week} />
          </td>
        );
      })}
      <td className="px-4 py-4 text-right">
        <div className="flex flex-col items-end gap-2">
          <Button size="sm" variant="accent" loading={state.kind === "saving"}
            disabled={!changes?.length} onClick={save}>
            Kaydet
          </Button>
          {changes === null && <span className="text-[12px] text-rose-700">Sıfır veya pozitif tam sayı gir.</span>}
          {state.kind === "saved" && (
            <span role="status" className="inline-flex items-center gap-1 text-[12px] text-emerald-700">
              <Check aria-hidden size={14} /> Kaydedildi
            </span>
          )}
          {state.kind === "error" && <span role="alert" className="text-[12px] text-rose-700">{state.message}</span>}
        </div>
      </td>
    </tr>
  );
}

export function CapacityPlanner() {
  const { supplierId, portal, loading, error, reload, link } = useSupplierArea();
  const weeks = portal?.capacity[0]?.weeks.map((w) => w.weekStart) ?? [];

  return (
    <>
      <PageHeader
        title="Kapasitem"
        subtitle="Önümüzdeki dört hafta için sevk edebileceğin miktarı bildir."
        trail={<Breadcrumbs items={[{ href: link("/tedarikci"), label: "Ana Sayfa" }, { label: "Kapasitem" }]} />}
      />
      {loading && !portal && <div className="grid place-items-center py-16"><Spinner /></div>}
      {error && !portal && (
        <InfoNote>
          <span role="alert" className="flex flex-wrap items-center gap-3">
            {error}
            <Button size="sm" variant="secondary" onClick={reload}>Tekrar dene</Button>
          </span>
        </InfoNote>
      )}
      {portal && (
        <div className="space-y-5">
          <InfoNote>
            Bildirdiğin miktar, üreticilere sunulan alternatiflerde &ldquo;Beyan edilmiş kapasite&rdquo; olarak
            görünür. Bir talebi onayladığında o haftanın kapasitesi &ldquo;Talep için onaylı&rdquo; olur.
          </InfoNote>
          {portal.capacity.length === 0 ? (
            <Card>
              <EmptyState icon={<CalendarRange size={40} strokeWidth={1.4} />} title="Malzeme yok"
                text="Hesabında tanımlı malzeme bulunmuyor." />
            </Card>
          ) : (
            <Card tone="plain" title="Haftalık kapasite">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-y border-line text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-3 text-left text-[11px] font-semibold tracking-[0.1em] uppercase">Malzeme</th>
                      {weeks.map((weekStart) => (
                        <th key={weekStart} scope="col" className="px-3 py-3 text-left text-[11px] font-semibold tracking-[0.1em] whitespace-nowrap uppercase">
                          {formatDate(weekStart)} haftası
                        </th>
                      ))}
                      <th scope="col"><span className="sr-only">İşlem</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {portal.capacity.map((row) => (
                      <CapacityRow key={`${supplierId}-${row.material.id}`} row={row} supplierId={supplierId}
                        weeks={weeks} onSaved={reload} />
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
