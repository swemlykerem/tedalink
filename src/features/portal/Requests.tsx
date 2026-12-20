"use client";

import { Inbox } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, buttonClass, Card, Chip, EmptyState, InfoNote, Input } from "@/components/ui";
import type { PortalResponse, RespondAvailabilityBody } from "@/lib/api-types";
import { formatDate, formatQty } from "@/lib/format";
import { daysLeft, defaultDispatchDate, filterRequests, requestCounts, requestTabs, type RequestTab } from "./helpers";
import { emptyTabs, messages as m, requestLabels, tabLabels } from "./messages";
import { useSubmission } from "./Submission";

type Request = PortalResponse["requests"][number];
type RequestProps = Pick<PortalResponse, "today" | "requests"> & { reload: () => void; scoreHref: string };

function responseText(response: Pick<Request, "status" | "confirmedQty" | "confirmedDispatchDate">, unit: Request["unit"]) {
  const { status, confirmedQty, confirmedDispatchDate } = response;
  if (status === "confirmed" && confirmedQty !== undefined && confirmedDispatchDate) {
    return m.confirmed(formatQty(confirmedQty, unit), confirmedDispatchDate);
  }
  return requestLabels[status];
}

function RequestCard({ request, today, onSuccess }: {
  request: Request;
  today: string;
  onSuccess: (result: string) => void;
}) {
  const [qty, setQty] = useState(String(request.qty));
  const [date, setDate] = useState(defaultDispatchDate(today));
  const { pending, submitted, send, error, clearError } = useSubmission<RespondAvailabilityBody>(
    `/api/availability-requests/${encodeURIComponent(request.id)}/respond`,
    (body) => onSuccess(responseText(body, request.unit)),
  );
  const days = daysLeft(today, request.neededBy);
  const response = request.status === "pending" && submitted ? submitted : request;
  const { status } = response;
  const valid = Number(qty) > 0 && date >= today;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{request.companyName}</h2>
          <p className="mt-1 text-[15px]">
            {request.materialName} · <strong className="font-semibold">{formatQty(request.qty, request.unit)}</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-muted">{m.created} {formatDate(request.createdAt)}</span>
          <Badge variant={status === "confirmed" ? "good" : status === "declined" ? "bad" : "neutral"}>
            {requestLabels[status]}
          </Badge>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        {m.neededBy(request.neededBy)}
        <Badge variant={days <= 3 ? "warn" : "neutral"}>{m.remaining(days)}</Badge>
      </div>
      {status === "pending" ? (
        <form className="mt-5 flex flex-wrap items-end gap-4 border-t border-line pt-5"
          onChange={clearError}
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) send({ status: "confirmed", confirmedQty: Number(qty), confirmedDispatchDate: date });
          }}>
          <label className="grid w-full gap-1.5 text-[13px] font-medium sm:w-44">
            {m.qty} ({request.unit})
            <Input type="number" required min="0" step="any" value={qty} disabled={!!pending}
              onChange={(event) => setQty(event.target.value)} />
          </label>
          <label className="grid w-full min-w-0 gap-1.5 text-[13px] font-medium sm:w-48">
            {m.dispatch}
            <Input type="date" required min={today} value={date} disabled={!!pending}
              onChange={(event) => setDate(event.target.value)} />
          </label>
          <div className="flex gap-2 sm:ml-auto">
            <Button variant="accent" type="submit" loading={pending?.status === "confirmed"}
              disabled={!!pending || !valid}>{m.confirm}</Button>
            <Button variant="secondary" loading={pending?.status === "declined"} disabled={!!pending}
              onClick={() => send({ status: "declined" })}>{m.decline}</Button>
          </div>
          {error && <div className="w-full">{error}</div>}
        </form>
      ) : status === "confirmed" && (
        <p className="mt-4 border-t border-line pt-4 text-sm font-medium">
          {responseText(response, request.unit)}
        </p>
      )}
    </Card>
  );
}

export function Requests({ requests, today, reload, scoreHref }: RequestProps) {
  const counts = requestCounts(requests);
  const [tab, setTab] = useState<RequestTab>(counts.pending ? "pending" : "all");
  const [result, setResult] = useState("");
  const rows = filterRequests(requests, tab);

  function select(next: RequestTab) {
    setTab(next);
    setResult("");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {requestTabs.map((key) => (
          <Chip key={key} active={tab === key} onClick={() => select(key)}>
            {tabLabels[key]} <span className="tabular-nums">({counts[key]})</span>
          </Chip>
        ))}
      </div>
      {result && <InfoNote><span role="status">{result}</span></InfoNote>}
      {rows.length ? (
        <ul className="space-y-4">
          {rows.map((request) => (
            <li key={request.id}>
              <RequestCard request={request} today={today} onSuccess={(text) => {
                setResult(`${request.companyName} · ${text}`);
                reload();
              }} />
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <EmptyState icon={<Inbox size={36} strokeWidth={1.4} />} title={emptyTabs[tab]}
            text={counts.all ? m.otherRequests : m.noRequests}
            action={counts.all
              ? <Button variant="secondary" onClick={() => select("all")}>{m.showAll}</Button>
              : <Link href={scoreHref} className={buttonClass("secondary")}>{m.viewScore}</Link>} />
        </Card>
      )}
    </div>
  );
}
