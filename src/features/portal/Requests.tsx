"use client";

import { Inbox } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, buttonClass, Card, Chip, EmptyState, InfoNote, Input, Select } from "@/components/ui";
import { declineReasons, isPartial, parsePrice, unitPrice, type DeclineReason, type ReplyDetails } from "@/features/requests/replies";
import type { PortalResponse, RespondAvailabilityBody } from "@/lib/api-types";
import { formatDate, formatQty } from "@/lib/format";
import { daysLeft, defaultDispatchDate, filterRequests, requestCounts, requestTabs, type RequestTab } from "./helpers";
import { emptyTabs, messages as m, requestLabels, tabLabels } from "./messages";
import { useSubmission } from "./Submission";

type Request = PortalResponse["requests"][number] & ReplyDetails & { exampleBuyer?: boolean };
type Reply = RespondAvailabilityBody & ReplyDetails;
type RequestProps = { today: string; requests: Request[]; reload: () => void; scoreHref: string };

const copy = {
  price: (unit: string) => `Birim fiyat (TL / ${unit})`,
  invalidPrice: "Sıfırdan büyük bir fiyat yaz. En fazla iki ondalık basamak kullan.",
  partial: "Kısmen onaylandı",
  confirmPartial: "Kısmen onayla",
  reason: "Ret nedeni",
  choose: "Neden seç",
  cancel: "Vazgeç",
  refresh: "Yenile",
  today: "Bugün gerekli",
  overdue: "İhtiyaç tarihi geçti",
  buyer: "Alıcı hesabında yanıtı gör",
  partialResult: (qty: string, date: string) => `Kısmen onaylandı · ${qty} · Sevk ${formatDate(date)}`,
};

function responseText(response: Pick<Request, "status" | "confirmedQty" | "confirmedDispatchDate" | "reason" | "unitPriceTry">, unit: Request["unit"]) {
  const { status, confirmedQty, confirmedDispatchDate } = response;
  if (status === "confirmed" && confirmedQty !== undefined && confirmedDispatchDate) {
    const price = response.unitPriceTry ? " · " + unitPrice(response.unitPriceTry, unit) : "";
    return m.confirmed(formatQty(confirmedQty, unit), confirmedDispatchDate) + price;
  }
  return response.reason ? `${requestLabels[status]} · ${response.reason}` : requestLabels[status];
}

function RequestCard({ request, today, onSuccess }: {
  request: Request;
  today: string;
  onSuccess: (result: string) => void;
}) {
  const [qty, setQty] = useState(String(request.qty));
  const [price, setPrice] = useState(request.lastUnitPriceTry?.toFixed(2).replace(".", ",") ?? "");
  const unitPriceTry = parsePrice(price);
  const [date, setDate] = useState(defaultDispatchDate(today));
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState<DeclineReason>();
  const { pending, submitted, send, error, clearError } = useSubmission<Reply>(
    `/api/availability-requests/${encodeURIComponent(request.id)}/respond`,
    (body) => onSuccess(isPartial({ ...body, qty: request.qty })
      ? copy.partialResult(formatQty(body.confirmedQty!, request.unit), body.confirmedDispatchDate!)
      : responseText(body, request.unit)),
  );
  const days = daysLeft(today, request.neededBy);
  const response = request.status === "pending" && submitted ? submitted : request;
  const { status } = response;
  const partial = isPartial({ ...response, qty: request.qty });
  const valid = Number(qty) > 0 && Number(qty) <= request.qty && date >= today && unitPriceTry !== undefined;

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
          <Badge variant={partial ? "warn" : status === "confirmed" ? "good" : status === "declined" ? "bad" : "neutral"}>
            {partial ? copy.partial : requestLabels[status]}
          </Badge>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        {m.neededBy(request.neededBy)}
        {status === "pending" && <Badge variant={days <= 3 ? "warn" : "neutral"}>
          {days ? m.remaining(days) : request.neededBy === today ? copy.today : copy.overdue}
        </Badge>}
      </div>
      {status === "pending" && declining ? (
        <form className="mt-5 flex flex-wrap items-end gap-4 border-t border-line pt-5"
          onChange={clearError} onSubmit={event => {
            event.preventDefault();
            if (reason) send({ status: "declined", reason });
          }}>
          <label className="grid w-full gap-1.5 text-[13px] font-medium sm:w-72">
            {copy.reason}
            <Select required value={reason ?? ""} disabled={!!pending}
              onChange={event => setReason(declineReasons.find(value => value === event.target.value))}>
              <option value="">{copy.choose}</option>
              {declineReasons.map(value => <option key={value}>{value}</option>)}
            </Select>
          </label>
          <Button type="submit" loading={!!pending} disabled={!reason}>{m.decline}</Button>
          <Button variant="secondary" disabled={!!pending}
            onClick={() => { clearError(); setDeclining(false); }}>{copy.cancel}</Button>
          {error && <div className="w-full">{error}</div>}
        </form>
      ) : status === "pending" ? (
        <form className="mt-5 flex flex-wrap items-end gap-4 border-t border-line pt-5"
          onChange={clearError}
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) send({ status: "confirmed", confirmedQty: Number(qty), confirmedDispatchDate: date, unitPriceTry });
          }}>
          <label className="grid w-full gap-1.5 text-[13px] font-medium sm:w-44">
            {m.qty} ({request.unit})
            <Input type="number" required min="0" max={request.qty} step="any" value={qty} disabled={!!pending}
              onChange={(event) => setQty(event.target.value)} />
          </label>
          <label className="grid w-full gap-1.5 text-[13px] font-medium sm:w-48">
            {copy.price(request.unit)}
            <Input inputMode="decimal" required value={price} disabled={!!pending}
              aria-invalid={!!price && !unitPriceTry} onChange={event => setPrice(event.target.value)} />
            {price && !unitPriceTry && <span className="text-xs text-muted">{copy.invalidPrice}</span>}
          </label>
          <label className="grid w-full min-w-0 gap-1.5 text-[13px] font-medium sm:w-48">
            {m.dispatch}
            <Input type="date" required min={today} value={date} disabled={!!pending}
              onChange={(event) => setDate(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <Button variant="accent" type="submit" loading={pending?.status === "confirmed"}
              disabled={!!pending || !valid}>{valid && Number(qty) < request.qty ? copy.confirmPartial : m.confirm}</Button>
            <Button variant="secondary" disabled={!!pending}
              onClick={() => { clearError(); setDeclining(true); }}>{m.decline}</Button>
          </div>
          {error && <div className="w-full">{error}</div>}
        </form>
      ) : (status === "confirmed" || response.reason) && (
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
  const [result, setResult] = useState<{ text: string; exampleBuyer?: boolean } | null>(null);
  const rows = filterRequests(requests, tab);

  function select(next: RequestTab) {
    setTab(next);
    setResult(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {requestTabs.map((key) => (
          <Chip key={key} active={tab === key} onClick={() => select(key)}>
            {tabLabels[key]} <span className="tabular-nums">({counts[key]})</span>
          </Chip>
        ))}
        <Button className="ml-auto" size="sm" variant="ghost" onClick={reload}>{copy.refresh}</Button>
      </div>
      {result && <InfoNote>
        <span role="status">{result.text}</span>
        {result.exampleBuyer && (
          <Link href="/demo/gecis?hesap=buyer&sonra=/talepler" prefetch={false}
            className="ml-2 font-medium underline underline-offset-4">{copy.buyer}</Link>
        )}
      </InfoNote>}
      {rows.length ? (
        <ul className="space-y-4">
          {rows.map((request) => (
            <li key={request.id}>
              <RequestCard request={request} today={today} onSuccess={(text) => {
                setResult({ text: `${request.companyName} · ${text}`, exampleBuyer: request.exampleBuyer });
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
