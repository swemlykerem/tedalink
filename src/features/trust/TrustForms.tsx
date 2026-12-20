"use client";

import { useState, type FormEvent } from "react";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { certificateId, certificateKinds, factoryProfile, numberPattern } from "@/domain/trust";
import type { CertificateKind, IsoDate, Supplier, SupplierCertificate } from "@/domain/types";
import { m } from "./messages";

type FormProps = {
  today: IsoDate;
  pending: boolean;
  cancel: () => void;
  submit: (action: keyof typeof m.saved, data: object) => void;
};

function Controls({ pending, cancel }: Pick<FormProps, "pending" | "cancel">) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="submit" loading={pending}>{m.save}</Button>
      <Button variant="ghost" onClick={cancel} disabled={pending}>{m.cancel}</Button>
    </div>
  );
}

export function CertificateForm({ item, today, pending, cancel, submit }: FormProps & { item?: SupplierCertificate }) {
  const [kind, setKind] = useState<CertificateKind>(item?.kind ?? "ISO 9001");
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!data.get("documentUrl")) data.delete("documentUrl");
    submit(item ? "renew" : "add", {
      ...(item && { id: certificateId(item) }), certificate: { ...Object.fromEntries(data), kind },
    });
  }
  return (
    <form onSubmit={save} className="rounded-lg bg-paper p-4 text-sm">
      <fieldset disabled={pending} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <legend className="mb-3 font-semibold">{item ? m.renew : m.add}</legend>
        <label>{m.kind}
          <Select value={kind} disabled={!!item} onChange={e => setKind(e.target.value as CertificateKind)}>
            {certificateKinds.map(k => <option key={k} value={k}>{k === "other" ? m.other : k}</option>)}
          </Select>
        </label>
        {kind === "other" && <label>{m.otherName}
          <Input required name="otherName" defaultValue={item?.otherName} maxLength={80} />
        </label>}
        <label>{m.number}
          <Input required name="number" defaultValue={item?.number} maxLength={64}
            pattern={numberPattern.source} title={m.numberHint} placeholder="AB-2026/831" />
        </label>
        <label className="sm:col-span-2">{m.issuer}
          <Input required name="issuer" defaultValue={item?.issuer} maxLength={120} />
        </label>
        <label className="min-w-0">{m.validFrom}
          <Input required type="date" name="validFrom" defaultValue={item?.validFrom} />
        </label>
        <label className="min-w-0">{m.expiresOn}
          <Input required type="date" name="expiresOn" min={today} />
        </label>
        <label className="sm:col-span-2">{m.url}
          <Input type="url" name="documentUrl" defaultValue={item?.documentUrl} placeholder={m.urlHint} maxLength={2048} />
        </label>
        <p className="text-xs text-muted sm:col-span-2">{m.review}</p>
        <Controls pending={pending} cancel={cancel} />
      </fieldset>
    </form>
  );
}

export function ProfileForm({ supplier, pending, today, cancel, submit }: FormProps & { supplier: Supplier }) {
  const profile = factoryProfile(supplier.location);
  const [about, setAbout] = useState(profile?.about ?? "");
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit("profile", {
      employeeRange: data.get("employeeRange"), foundedYear: Number(data.get("foundedYear")) || null,
      profile: {
        sectors: data.get("sectors"), contactName: data.get("contactName"), contactRole: data.get("contactRole"),
        capacity: data.get("capacity"), openToVisits: data.has("openToVisits"), about,
      },
    });
  }
  return (
    <form onSubmit={save} className="text-sm">
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        <p className="text-xs text-muted">{m.profileHelp}</p>
        <div className="grid grid-cols-2 gap-3">
          <label>{m.founded}
            <Input type="number" name="foundedYear" defaultValue={supplier.foundedYear} min={1000} max={today.slice(0, 4)} />
          </label>
          <label>{m.employees}
            <Input name="employeeRange" defaultValue={supplier.employeeRange} placeholder={m.range} maxLength={24} />
          </label>
        </div>
        <label>{m.sectors}<Input name="sectors" defaultValue={profile?.sectors} maxLength={200} /></label>
        <label>{m.contact}<Input name="contactName" defaultValue={profile?.contactName} maxLength={80} /></label>
        <label>{m.role}<Input name="contactRole" defaultValue={profile?.contactRole} maxLength={80} /></label>
        <label>{m.capacity}<Textarea rows={2} name="capacity" defaultValue={profile?.capacity} maxLength={240} /></label>
        <label className="flex items-center gap-2">
          <input className="size-4 accent-ink" type="checkbox" name="openToVisits" defaultChecked={profile?.openToVisits} />
          {m.visits}
        </label>
        <label>{m.about}
          <Textarea maxLength={400} value={about} onChange={event => setAbout(event.target.value)} />
          <span className="block text-right text-xs text-muted">{about.length} / 400</span>
        </label>
        <Controls pending={pending} cancel={cancel} />
      </fieldset>
    </form>
  );
}
