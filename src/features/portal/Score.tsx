"use client";

import { Check, ListChecks, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ScoreArt } from "@/components/art";
import {
  Badge, Button, buttonClass, Card, Chip, DataTable, EmptyState, InfoNote, ScoreBar, Textarea, type Column,
} from "@/components/ui";
import type { SupplierScore } from "@/domain/types";
import { disputeOrder } from "@/features/suppliers/disputes";
import type {
  CreateDisputeBody, DeliveryRow, ImproveDisputeBody, ImproveDisputeResponse, PortalResponse,
} from "@/lib/api-types";
import { apiJson } from "@/lib/client";
import { formatDate, formatDays, formatQty } from "@/lib/format";
import { basisFilters, filterBasis, validDispute, type BasisFilter } from "./helpers";
import { basisLabels, confidenceLabels, deliveryLabels, messages as m } from "./messages";
import { useSubmission } from "./Submission";

const disputesHref = "/tedarikci/itirazlar";
const promised = "Söz verilen teslim";

export function Score({ score }: { score: SupplierScore }) {
  const { breakdown } = score;
  return (
    <div className="space-y-5">
      <div className="grid items-center gap-6 rounded-2xl border border-line bg-paper p-6 sm:p-8 lg:grid-cols-[2fr_3fr] lg:gap-12">
        <section>
          <h2 className="text-xs font-semibold tracking-[0.14em] uppercase">{m.network}</h2>
          <div className="my-4 flex flex-wrap items-center gap-4">
            <p className="text-6xl font-light tracking-tight tabular-nums">
              {score.score ?? "—"}
              {score.score !== null && <span className="text-lg text-muted"> / 100</span>}
            </p>
            {score.score !== null && <Badge variant="info">{confidenceLabels[score.confidence]}</Badge>}
          </div>
          <p className="text-sm text-muted">{m.sample(score.distinctBuyers, score.deliveries)}</p>
          {score.score === null && <p className="mt-3 text-sm font-medium">{m.hidden}</p>}
        </section>
        {score.score !== null && breakdown ? (
          <div className="space-y-4">
            <ScoreBar label={m.onTime} value={breakdown.onTimeRate} />
            <ScoreBar label={m.accuracy} value={breakdown.quantityAccuracy} />
            <ScoreBar label={m.quality} value={breakdown.qualityAcceptRate} />
            <p className="flex justify-between gap-2 text-sm text-muted">
              {m.averageDelay}
              <strong className="font-semibold text-ink">{formatDays(Math.round(breakdown.avgLateDays * 10) / 10)}</strong>
            </p>
          </div>
        ) : <ScoreArt className="mx-auto w-full max-w-64" />}
      </div>
      <InfoNote>
        {m.note}{" "}
        <Link href="/yardim#puan" className="font-medium underline underline-offset-4 hover:text-accent">{m.how}</Link>
      </InfoNote>
    </div>
  );
}

type DisputeProps = { row: DeliveryRow; reload: () => void; close: () => void };

/** Opens under the delivery's row, across the whole table. */
function DisputeForm({ row, reload, close }: DisputeProps) {
  const [text, setText] = useState("");
  const [improving, setImproving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const { pending, submitted, send, error, clearError } = useSubmission<CreateDisputeBody>("/api/disputes", reload);

  async function improve() {
    setImproving(true);
    setNote(null);
    try {
      const body: ImproveDisputeBody = { orderId: row.orderId, supplierId: row.supplierId, text: text.trim() };
      const result = await apiJson<ImproveDisputeResponse>("/api/disputes/improve", { body });
      setText(result.text);
      setNote(result.aiUsed ? m.improved : m.improvedTemplate);
    } catch {
      setNote(m.improveError);
    } finally {
      setImproving(false);
    }
  }
  if (submitted) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-4">
        <Badge role="status" variant="good"><Check aria-hidden size={14} className="icon-pop" />{m.received}</Badge>
        <Link href={disputesHref} className={buttonClass("secondary", "sm")}>{m.disputes}</Link>
        <Button size="sm" variant="ghost" onClick={close}>{m.close}</Button>
      </div>
    );
  }

  return (
    <form
      className="grid gap-4 rounded-xl border border-line bg-white p-5 lg:grid-cols-[1fr_2fr] lg:gap-8"
      onChange={clearError}
      onSubmit={(event) => {
        event.preventDefault();
        if (!improving && !pending && validDispute(text)) send({ orderId: row.orderId, supplierId: row.supplierId, text: text.trim() });
      }}
    >
      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-[0.12em] text-accent uppercase">{m.dispute}</p>
        <p className="font-semibold">{disputeOrder(row.orderId)} · {row.materialName}</p>
        <p className="text-sm">{promised} · {formatDate(row.promisedDeliveryDate)}</p>
        <p className="text-sm text-muted">{m.disputeIntro}</p>
      </div>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={m.quickReasonsLabel}>
          {m.quickReasons.map((reason) => (
            <Chip key={reason} active={text === reason} disabled={improving || !!pending}
              onClick={() => { setText(reason); setNote(null); clearError(); }}>{reason}</Chip>
          ))}
        </div>
        <div className="grid gap-1">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <label htmlFor={`dispute-${row.orderId}`} className="text-sm font-medium">{m.disputeReason}</label>
            <Button size="sm" variant="secondary" disabled={text.trim().length < 3 || text.trim().length > 2000 || !!pending}
              loading={improving}
              onClick={improve} title={m.improveHint}>
              <Sparkles aria-hidden className="size-4 text-accent" />
              {improving ? m.improving : m.improve}
            </Button>
          </div>
          <Textarea id={`dispute-${row.orderId}`} required minLength={10} rows={4} disabled={!!pending || improving}
            value={text} onChange={(event) => { setText(event.target.value); setNote(null); }} />
          <span role="status" className="text-xs text-muted">{note ?? `${m.minimum} ${m.improveHint}`}</span>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={!!pending} onClick={close}>{m.cancel}</Button>
          <Button type="submit" variant="accent" disabled={improving || !validDispute(text)} loading={!!pending}>{m.send}</Button>
        </div>
        {error}
      </div>
    </form>
  );
}

const deliveryColors = {
  delivered: "good", "delivered-late": "warn", "in-transit": "info", preparing: "neutral", late: "bad",
} as const;

const deliveryColumns: Column<DeliveryRow>[] = [
  { key: "companyName", header: m.buyer, render: (row) => (
    <div className="min-w-28">
      <p className="font-medium">{row.companyName}</p>
      <p className="mt-1 text-xs text-muted">{disputeOrder(row.orderId)}</p>
    </div>
  ) },
  { key: "materialName", header: m.material },
  { key: "promisedDeliveryDate", header: m.promised, render: (row) => formatDate(row.promisedDeliveryDate) },
  { key: "deliveryDate", header: m.delivered, render: (row) => row.deliveryDate ? formatDate(row.deliveryDate) : "—" },
  { key: "status", header: m.status, render: ({ status }) => (
    <Badge variant={deliveryColors[status]}>{deliveryLabels[status]}</Badge>
  ) },
  { key: "lateDays", header: m.late, align: "right", render: (row) => formatDays(row.lateDays) },
  { key: "issues", header: m.issues, render: (row) => (
    <div className="space-y-1 whitespace-nowrap">
      <p>{formatQty(row.qty, row.unit)}</p>
      {row.quantityIssue && <p><Badge variant="warn">{m.quantityIssue}</Badge></p>}
      {row.rejectedQty > 0 && <p><Badge variant="bad">{m.rejected} {formatQty(row.rejectedQty, row.unit)}</Badge></p>}
      {!row.quantityIssue && !row.rejectedQty && <p className="text-xs text-muted">{m.noIssues}</p>}
    </div>
  ) },
];

type BasisProps = Pick<PortalResponse, "scoreBasis"> & { deliveries: number; reload: () => void };

export function ScoreBasis({ scoreBasis, deliveries, reload }: BasisProps) {
  const [filter, setFilter] = useState<BasisFilter>("all");
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const rows = filterBasis(scoreBasis, filter);
  // A direct hash link can arrive before the portal request has populated the page.
  useEffect(() => {
    if (window.location.hash === "#dayanak") document.getElementById("dayanak")?.scrollIntoView();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);

  return (
    <Card id="dayanak" title={m.scoreBasis} tone="plain"
      actions={deliveries > scoreBasis.length && <span className="text-xs text-muted">{m.latest(scoreBasis.length)}</span>}>
      <div className="mb-4 flex flex-wrap gap-2 px-5 sm:px-6">
        {basisFilters.map((key) => (
          <Chip key={key} active={filter === key} onClick={() => setFilter(key)}>{basisLabels[key]}</Chip>
        ))}
      </div>
      {rows.length ? (
        <DataTable rows={rows} rowKey={(row) => row.orderId}
          expanded={(row) => row.orderId === openOrder
            ? <DisputeForm row={row} reload={reload} close={() => setOpenOrder(null)} />
            : null}
          columns={[...deliveryColumns, {
            key: "action", header: <span className="sr-only">{m.dispute}</span>,
            render: (row) => (
              <div className="grid justify-items-start gap-2">
                {row.dispute && <Link href={disputesHref}>
                  <Badge variant={row.dispute.status === "accepted" ? "good" : row.dispute.status === "open" ? "warn" : "bad"}>
                    {m.disputeState[row.dispute.status]}
                  </Badge>
                </Link>}
                {(!row.dispute || row.dispute.status === "rejected") && (
                  <Button variant="secondary" size="sm" className="whitespace-nowrap"
                    aria-expanded={row.orderId === openOrder}
                    disabled={row.orderId === openOrder}
                    onClick={() => setOpenOrder(row.orderId)}>
                    {m.dispute}<span className="sr-only"> · {disputeOrder(row.orderId)}</span>
                  </Button>
                )}
              </div>
            ),
          }]} />
      ) : (
        <EmptyState icon={<ListChecks size={36} strokeWidth={1.4} />}
          title={scoreBasis.length ? m.noMatches : m.noDeliveries}
          text={scoreBasis.length ? m.clearFilter : m.deliveriesHint}
          action={scoreBasis.length
            ? <Button variant="secondary" onClick={() => setFilter("all")}>{m.showAll}</Button>
            : <Link href="/yardim#puan" className={buttonClass("secondary")}>{m.how}</Link>} />
      )}
    </Card>
  );
}
