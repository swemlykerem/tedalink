"use client";
// The buyer's side of a dispute: read the supplier's objection next to the record and accept it
// (the record leaves the score) or reject it.
import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge, Button, Textarea } from "@/components/ui";
import type { DisputeStatus } from "@/domain/types";
import type { DeliveryRow } from "@/lib/api-types";
import { apiJson, ApiRequestError } from "@/lib/client";
import { formatDate, formatDays, formatQty } from "@/lib/format";
import { disputeOrder, type ReviewedDispute } from "./disputes";
import { disputeStatuses, messages as m } from "./messages";

function RecordFacts({ row }: { row: DeliveryRow }) {
  return (
    <p className="text-xs/5 text-muted">
      {row.materialName} · {formatQty(row.qty, row.unit)} · {m.promisedOn} {formatDate(row.promisedDeliveryDate)}
      {row.deliveryDate && <> · {m.deliveredOn} {formatDate(row.deliveryDate)}</>}
      {row.lateDays > 0 && <> · {formatDays(row.lateDays)} {m.lateWord}</>}
      {row.quantityIssue && <> · {m.quantityIssue}</>}
      {row.rejectedQty > 0 && <> · {m.rejectedWord} {formatQty(row.rejectedQty, row.unit)}</>}
    </p>
  );
}

function DisputeItem({ dispute, reload }: { dispute: ReviewedDispute; reload: () => void }) {
  const [pending, setPending] = useState<DisputeStatus | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { id, orderId, text, status, createdAt } = dispute;

  async function decide(next: "accepted" | "rejected") {
    setPending(next);
    setError(null);
    try {
      const body = { status: next, reason: next === "rejected" ? reason.trim() || undefined : undefined };
      await apiJson(`/api/disputes/${encodeURIComponent(id)}`, { method: "PATCH", body });
      reload();
    } catch (caught) {
      setError(caught instanceof ApiRequestError ? caught.message : m.decideError);
    } finally {
      setPending(null);
    }
  }

  return (
    <li className={`space-y-3 rounded-xl border p-4 ${status === "open" ? "border-accent/40 bg-accent-soft/40" : "border-line"}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold">{disputeOrder(orderId)}</span>
        <Badge variant={disputeStatuses[status].variant}>{disputeStatuses[status].label}</Badge>
        <time dateTime={createdAt} className="text-xs text-muted">{formatDate(createdAt)}</time>
      </div>
      {dispute.record && <RecordFacts row={dispute.record} />}
      <blockquote className="border-l-2 border-line pl-3 text-ink wrap-anywhere whitespace-pre-line">{text}</blockquote>
      {status === "open" ? (
        <div className="flex flex-wrap items-center gap-2">
          <label className="mb-1 grid w-full max-w-xl gap-1 text-xs text-muted">
            {m.reason}
            <Textarea rows={2} maxLength={2000} value={reason} disabled={!!pending}
              onChange={event => setReason(event.target.value)} />
          </label>
          <Button size="sm" variant="accent" loading={pending === "accepted"} disabled={!!pending}
            onClick={() => decide("accepted")}>
            <Check aria-hidden className="size-4" />{m.accept}
          </Button>
          <Button size="sm" variant="secondary" loading={pending === "rejected"} disabled={!!pending}
            onClick={() => decide("rejected")}>
            <X aria-hidden className="size-4" />{m.reject}
          </Button>
          <span className="text-xs text-muted">{m.acceptHint}</span>
        </div>
      ) : (
        <div className="space-y-2">
          {dispute.reason && <p className="wrap-anywhere whitespace-pre-line"><strong>{m.reply}</strong> · {dispute.reason}</p>}
          <p role="status" className="text-xs text-muted">
            {status === "accepted" ? m.acceptedNote : m.rejectedNote}{" "}
            <a href="#puanlar" className="underline underline-offset-4">{m.viewScores}</a>
          </p>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    </li>
  );
}

export function DisputeReview({ disputes, reload }: {
  disputes: ReviewedDispute[]; reload: () => void;
}) {
  useEffect(() => {
    if (window.location.hash === "#itirazlar") document.getElementById("itirazlar")?.scrollIntoView();
  }, []);
  if (!disputes.length) return <p className="text-sm text-muted">{m.noDisputes}</p>;
  const ordered = [...disputes].reverse().sort((a, b) => Number(b.status === "open") - Number(a.status === "open"));
  return (
    <ul className="space-y-3 text-sm">
      {ordered.map((dispute) => (
        <DisputeItem key={dispute.id} dispute={dispute} reload={reload} />
      ))}
    </ul>
  );
}
