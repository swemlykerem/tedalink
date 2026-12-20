"use client";

import { Button, Input, Select, Spinner } from "@/components/ui";
import { useApi } from "@/lib/client";
import type { MeResponse, OrganizationKind } from "@/lib/session-types";
import { ActionLink, AuthForm, Consent, Issue, KindPicker, Panel, labelStyle } from "./Controls";
import { copy, errors } from "./messages";
import { home } from "./navigation";
import { onboard, rememberedKind } from "./requests";
import { provinces } from "./validation";

export function Company() {
  const { data, loading, error, reload } = useApi<MeResponse>("/api/me");
  if (loading) return <Panel title={copy.create}><Spinner /></Panel>;
  if (error || !data) {
    return (
      <Panel title={copy.create}>
        <Issue text={errors.generic} />
        <Button variant="secondary" onClick={reload}>{copy.retry}</Button>
      </Panel>
    );
  }
  if (!data.user.emailVerified) {
    return (
      <Panel title={copy.verify} subtitle={errors.unverified}>
        <ActionLink href={"/eposta-dogrula?e=" + encodeURIComponent(data.user.email)}>{copy.verify}</ActionLink>
      </Panel>
    );
  }
  if (data.organization) {
    return (
      <Panel title={data.organization.name}>
        <ActionLink href={home(data)}>{copy.continue}</ActionLink>
      </Panel>
    );
  }

  return <CompanyForm initial={rememberedKind()} />;
}

export function CompanyForm({ initial }: { initial: OrganizationKind }) {
  return (
    <Panel title={copy.create}>
      <AuthForm action={copy.create} submit={onboard}>
        <KindPicker initial={initial} />
        <label className="block">
          <span className={labelStyle}>{copy.company}</span>
          <Input name="companyName" autoComplete="organization" required />
        </label>
        <label className="block">
          <span className={labelStyle}>{copy.tax}</span>
          <Input name="taxNumber" inputMode="numeric" autoComplete="off" required aria-describedby="tax-hint" />
          <span id="tax-hint" className="mt-1.5 block text-xs/5 text-muted">{copy.taxHint}</span>
        </label>
        <label className="block">
          <span className={labelStyle}>{copy.city}</span>
          <Select name="city" defaultValue="" autoComplete="address-level1" required>
            <option value="" disabled>{copy.selectCity}</option>
            {provinces.map((city) => <option key={city}>{city}</option>)}
          </Select>
        </label>
        <Consent />
      </AuthForm>
    </Panel>
  );
}
