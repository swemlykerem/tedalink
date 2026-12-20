"use client";

import { useCallback, useState } from "react";
import { CompanyMark } from "@/components/shell/AccountMenu";
import { Button, Card, Input, Spinner } from "@/components/ui";
import { useMember } from "@/features/session/SessionProvider";
import { authClient } from "@/lib/auth-client";
import { AuthContent, check, FormError, useAction } from "./feedback";
import { canManage, kindLabel, validName } from "./helpers";
import { resizeLogo } from "./logo";
import { companyDetails, companyUpdate, getCompany, type CompanyDetails } from "./organization";

const m = {
  info: "Şirket bilgileri", name: "Şirket adı", city: "Şehir", kind: "Şirket türü",
  tax: "Vergi numarası", missing: "Belirtilmedi", logo: "Şirket logosu", remove: "Logoyu kaldır",
  select: "Görsel seç", hint: "Görselin en uzun kenarı 256 piksele küçültülür.",
  invalidImage: "Görsel yüklenemedi. Başka bir görsel seç.", invalid: "Şirket adını ve şehri gir.",
  save: "Kaydet", saved: "Şirket bilgileri güncellendi.", cityFailed: "Şehir kaydedilemedi. Tekrar dene.",
  locked: "Şirket bilgilerini yalnızca şirket sahibi ve yöneticiler değiştirebilir.",
};

export function Company() {
  const { me: { organization } } = useMember();
  const load = useCallback(() => getCompany(organization.id), [organization.id]);
  return <AuthContent load={load}>{(details) => <CompanyForm details={details} />}</AuthContent>;
}

export function CompanyForm({ details }: { details: CompanyDetails }) {
  const { me, update } = useMember();
  const { organization } = me;
  const editable = canManage(me.role);
  const [logo, setLogo] = useState(organization.logo);
  const [reading, setReading] = useState(false);
  const [invalidImage, setInvalidImage] = useState(false);
  const save = useAction();

  async function choose(file: File) {
    setReading(true);
    setInvalidImage(false);
    try {
      setLogo(await resizeLogo(file));
    } catch {
      setInvalidImage(true);
    } finally {
      setReading(false);
    }
  }

  return (
    <Card title={m.info}>
      <form noValidate className="grid gap-5" onChange={save.clear} onSubmit={(event) => {
        event.preventDefault();
        if (!editable || reading) return;
        const fields = new FormData(event.currentTarget);
        const name = String(fields.get("name") ?? "").trim();
        const city = String(fields.get("city") ?? "").trim();
        void save.run(m.saved, async () => {
          if (!validName(name) || !validName(city)) throw new FormError(m.invalid);
          const data = companyUpdate(details, name, city, logo);
          const response = await authClient.organization.update({ organizationId: organization.id, data });
          check(response);
          update((current) => ({ ...current, organization: { ...current.organization, name, logo } }));
          if (companyDetails(response.data).city !== city) throw new FormError(m.cityFailed);
        });
      }}>
        <div className="flex flex-wrap items-center gap-3">
          <CompanyMark name={organization.name} logo={logo} />
          <span className="font-medium">{m.logo}</span>
          {editable && (
            <>
              <label className="cursor-pointer rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:border-ink focus-within:outline-2">
                {m.select}
                <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp"
                  disabled={reading || save.pending} onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void choose(file);
                  }} />
              </label>
              {reading && <Spinner />}
              {logo && <Button size="sm" variant="ghost" disabled={reading || save.pending} onClick={() => {
                setLogo(null);
                save.clear();
                setInvalidImage(false);
              }}>{m.remove}</Button>}
              <p className="w-full text-xs text-muted">{m.hint}</p>
              {invalidImage && <p role="alert" className="text-rose-700">{m.invalidImage}</p>}
            </>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>{m.name}<Input className="mt-1" name="name" defaultValue={organization.name} readOnly={!editable || save.pending} /></label>
          <label>{m.city}<Input className="mt-1" name="city" defaultValue={details.city} placeholder={m.missing} readOnly={!editable || save.pending} /></label>
          <label>{m.tax}<Input className="mt-1 bg-paper" value={details.taxNumber || m.missing} readOnly /></label>
          <label>{m.kind}<Input className="mt-1 bg-paper" value={kindLabel[organization.kind]} readOnly /></label>
        </div>
        {editable ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={save.pending} disabled={reading}>{m.save}</Button>
            {save.feedback}
          </div>
        ) : <p className="text-xs text-muted">{m.locked}</p>}
      </form>
    </Card>
  );
}
