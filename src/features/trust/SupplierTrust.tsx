"use client";

import { useState } from "react";
import { FileCheck2, Plus } from "lucide-react";
import { Button, Card, EmptyState } from "@/components/ui";
import { certificateId } from "@/domain/trust";
import type { IsoDate, Supplier } from "@/domain/types";
import { apiJson, ApiRequestError } from "@/lib/client";
import { m } from "./messages";
import { CertificateDetails, ProfileDetails } from "./TrustDetails";
import { CertificateForm, ProfileForm } from "./TrustForms";
import { TrustBadge } from "./TrustBadge";

type Props = {
  supplier: Supplier;
  today: IsoDate;
  reload: () => void;
  editable: boolean;
  loading: boolean;
};

type Editor = { action: "profile" | "add" } | { action: "renew" | "remove"; id: string };
type Action = keyof typeof m.saved;

export function SupplierTrust({ supplier, today, reload, editable, loading }: Props) {
  const items = supplier.certificates ?? [];
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ action: Action; error?: string } | null>(null);
  const busy = pending !== null || loading;

  function edit(next: Editor | null) {
    setFeedback(null);
    setEditor(next);
  }

  async function submit(action: Action, data: object) {
    setPending("id" in data ? String(data.id) : action);
    setFeedback(null);
    try {
      await apiJson("/api/certificates", { body: { supplierId: supplier.id, action, ...data } });
      setEditor(null);
      setFeedback({ action });
      reload();
    } catch (error) {
      setFeedback({ action, error: error instanceof ApiRequestError ? error.message : m.failed });
    } finally {
      setPending(null);
    }
  }

  const form = { today, submit, cancel: () => edit(null), pending: pending !== null };
  const notice = feedback && (
    <p role={feedback.error ? "alert" : "status"} className="my-3 rounded-lg bg-paper p-3 text-sm">
      {feedback.error ?? m.saved[feedback.action]}
    </p>
  );
  const add = editable && !editor && (
    <Button size="sm" disabled={busy} onClick={() => edit({ action: "add" })}>
      <Plus size={15} aria-hidden />{m.add}
    </Button>
  );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
      <Card title={m.certificates} actions={items.length ? add : null}>
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {!!items.length && <TrustBadge certificates={items} today={today} />}
          <p className="text-xs text-muted">{m.pilot}</p>
        </div>
        {feedback?.action !== "profile" && notice}
        {editor?.action === "add" && <div className="mb-5"><CertificateForm {...form} /></div>}
        {!items.length && editor?.action !== "add" && (
          <EmptyState icon={<FileCheck2 size={32} />} title={m.empty} text={editable ? m.first : ""} action={add} />
        )}
        <div className="divide-y divide-line">
          {items.map(item => {
            const id = certificateId(item);
            const active = editor && "id" in editor && editor.id === id;
            return (
              <CertificateDetails key={id} item={item} today={today}>
                {editable && !editor && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {item.source === "declared" && item.expiresOn >= today && (!item.validFrom || item.validFrom <= today) && (
                      <Button size="sm" disabled={busy} loading={pending === id}
                        onClick={() => submit("verify", { id })}>{m.verify}</Button>
                    )}
                    <Button variant="secondary" size="sm" disabled={busy}
                      onClick={() => edit({ action: "renew", id })}>{m.renew}</Button>
                    <Button variant="ghost" size="sm" disabled={busy}
                      onClick={() => edit({ action: "remove", id })}>{m.remove}</Button>
                  </div>
                )}
                {active && editor.action === "renew" && <CertificateForm {...form} item={item} />}
                {active && editor.action === "remove" && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-paper p-3">
                    <p>{m.removeQuestion}</p>
                    <Button size="sm" disabled={busy} loading={pending === id}
                      onClick={() => submit("remove", { id })}>{m.confirm}</Button>
                    <Button variant="ghost" size="sm" disabled={busy} onClick={form.cancel}>{m.cancel}</Button>
                  </div>
                )}
              </CertificateDetails>
            );
          })}
        </div>
      </Card>
      <Card title={m.profile} actions={editable && !editor && (
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => edit({ action: "profile" })}>{m.edit}</Button>
      )}>
        {feedback?.action === "profile" && notice}
        {editor?.action === "profile" ? <ProfileForm {...form} supplier={supplier} /> : <ProfileDetails supplier={supplier} />}
      </Card>
    </div>
  );
}
