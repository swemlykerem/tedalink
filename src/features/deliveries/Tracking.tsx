"use client";

import { Check, Undo2 } from "lucide-react";
import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { useRequestRefresh } from "@/features/requests/useRequestRefresh";
import type { DeliveriesResponse } from "@/lib/api-types";
import { apiJson, ApiRequestError, useApi } from "@/lib/client";
import { stageCopy as m, stageLabels } from "./messages";
import { adjacent, noteLimit, stages, stageTime, trackingPath, type Stage, type StageEvent, type TrackedOrder } from "./stages";

function useOrderList<T extends { orders: TrackedOrder[] }>(path: string) {
  const result = useApi<T>(path);
  useRequestRefresh(result.reload, !result.loading);
  const orders = result.data?.orders ?? [];
  return { ...result, orders, byId: new Map(orders.map(o => [o.orderId, o])) };
}

export function useTracking(orderId?: string | null) {
  return useOrderList<{ orders: TrackedOrder[] }>(orderId ? trackingPath + "?orderId=" + encodeURIComponent(orderId) : trackingPath);
}

export function useDeliveries() {
  return useOrderList<DeliveriesResponse & { orders: TrackedOrder[] }>("/api/deliveries");
}

export function StageLabel({ event }: { event: StageEvent }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap">
      <span className="font-medium">{stageLabels[event.stage]}</span>
      <span aria-hidden>·</span>
      <time className="tabular-nums" dateTime={event.at}>{stageTime(event.at, true)}</time>
    </span>
  );
}

export function Timeline({ history }: { history: StageEvent[] }) {
  return (
    <ol aria-label={m.history} className="ml-1 border-l border-line text-sm">
      {history.map(({ stage, at, note }, i) => {
        const correction = i > 0 && stages.indexOf(stage) < stages.indexOf(history[i - 1].stage);
        return (
          <li key={i} className="relative pb-4 pl-5 last:pb-0">
            <span aria-hidden className={`absolute top-1.5 -left-[5px] size-[9px] rounded-full ${i === history.length - 1 ? "bg-ink" : "bg-line"}`} />
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="font-medium">{stageLabels[stage]}{correction && ` · ${m.correction}`}</span>
              <time className="text-xs text-muted tabular-nums" dateTime={at}>{stageTime(at)}</time>
            </div>
            {note && <p className="mt-1 text-[13px] wrap-anywhere text-muted">{note}</p>}
          </li>
        );
      })}
    </ol>
  );
}

type ActionsProps = {
  order: TrackedOrder;
  buyer?: boolean;
  onSaved: (updated: TrackedOrder) => void;
};

export function StageActions({ order, buyer = false, onSaved }: ActionsProps) {
  const [note, setNote] = useState("");
  const [received, setReceived] = useState(String(order.qty));
  const [rejected, setRejected] = useState("");
  const excess = Number(rejected) > Number(received);
  const [correct, setCorrect] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const from = order.history.at(-1)!.stage;
  const next = adjacent(from, 1);
  const previous = adjacent(from, -1);
  if (!next || (buyer && next !== "delivered")) return null;
  const canAdvance = buyer || next !== "delivered";
  const target = correct ? previous : canAdvance ? next : undefined;

  async function submit(stage: Stage) {
    setSaving(true);
    setError("");
    try {
      const updated = await apiJson<TrackedOrder>(trackingPath, {
        method: "PATCH", body: {
          orderId: order.orderId, from, stage, note,
          ...(buyer && { receivedQty: Number(received), rejectedQty: Number(rejected) }),
        },
      });
      setNote("");
      setCorrect(false);
      onSaved(updated);
    } catch (cause) {
      setError(cause instanceof ApiRequestError ? cause.message : m.failed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (target) void submit(target); }}>
      {buyer && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid content-end gap-1.5 text-xs text-muted">
            {m.receivedQty} ({order.unit})
            <Input type="number" required min="0" step="any" value={received} disabled={saving}
              onChange={event => setReceived(event.target.value)} />
          </label>
          <label className="grid content-end gap-1.5 text-xs text-muted">
            {m.rejectedQty}
            <Input type="number" min="0" max={received} step="any" placeholder="0" value={rejected} disabled={saving}
              onChange={event => setRejected(event.target.value)} />
          </label>
          {excess && <p role="alert" className="text-xs sm:col-span-2">{m.invalidRejects}</p>}
        </div>
      )}
      {target ? (
        <label className="block space-y-1.5 text-xs text-muted">
          <span>{correct ? m.reason : buyer ? m.confirm + " · " + m.note : m.note}</span>
          <Input maxLength={noteLimit} required={correct} value={note} disabled={saving}
            onChange={event => setNote(event.target.value)} />
        </label>
      ) : <p className="text-sm text-muted">{m.wait}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {target && (
          <Button type="submit" loading={saving} disabled={(correct && !note.trim()) || (buyer && (Number(received) <= 0 || excess))}>
            <Check size={16} aria-hidden />
            {correct ? m.backTo(stageLabels[target]) : buyer ? m.receipt : m.next(stageLabels[target])}
          </Button>
        )}
        {!buyer && previous && (
          <Button variant="ghost" size="sm" disabled={saving}
            onClick={() => { setCorrect(!correct); setError(""); setNote(""); }}>
            <Undo2 size={14} aria-hidden />{correct ? m.cancel : m.correct}
          </Button>
        )}
      </div>
      {error && <p role="alert" className="text-sm">{error}</p>}
    </form>
  );
}
