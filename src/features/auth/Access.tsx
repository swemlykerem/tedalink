"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { apiJson } from "@/lib/client";
import type { MeResponse } from "@/lib/session-types";
import { ActionLink, AuthForm, Consent, Email, Issue, KindPicker, Panel, Password, labelStyle, linkStyle, useTask } from "./Controls";
import { Examples } from "./Examples";
import { copy } from "./messages";
import { home, localPath, withReturn } from "./navigation";
import { field, register, sendLink, signIn } from "./requests";
import { validEmail } from "./validation";

function Resend({ email, next }: { email: string; next: string | null }) {
  const [sent, setSent] = useState(false);

  async function send(data: FormData) {
    setSent(false);
    const address = email || field(data, "email").trim();
    const error = await sendLink("verify", address, next);
    if (error) return error;
    setSent(true);
  }

  return (
    <AuthForm submit={send} action={email ? copy.resend : copy.request}>
      {!email && <Email />}
      {sent && <p role="status" className="text-emerald-800">{copy.sent}</p>}
    </AuthForm>
  );
}

export function SignIn({ canRegister }: { canRegister: boolean }) {
  const next = useSearchParams().get("sonra");
  const [unverified, setUnverified] = useState("");
  return (
    <>
      <Panel title={copy.login}>
        <AuthForm action={copy.login} submit={(data) => {
          setUnverified("");
          return signIn(data, next, setUnverified);
        }}>
          <Email />
          <Password />
          {canRegister && <div className="text-right text-[13px]">
            <Link className={linkStyle} href={withReturn("/sifremi-unuttum", next)}>{copy.forgot}</Link>
          </div>}
        </AuthForm>
        {unverified && <Resend email={unverified} next={next} />}
        {canRegister && (
          <p className="text-center text-muted">
            {copy.newHere} <Link className={linkStyle} href={withReturn("/kayit", next)}>{copy.register}</Link>
          </p>
        )}
      </Panel>
      <Examples />
    </>
  );
}

export function Register() {
  const next = useSearchParams().get("sonra");
  return (
    <Panel title={copy.register}>
      <AuthForm action={copy.register} submit={(data) => register(data, next)}>
        <KindPicker initial="buyer" />
        <label className="block">
          <span className={labelStyle}>{copy.name}</span>
          <Input name="name" autoComplete="name" required />
        </label>
        <Email work />
        <Password fresh />
        <Consent />
      </AuthForm>
      <p className="text-center text-muted">
        {copy.hasAccount} <Link className={linkStyle} href={withReturn("/giris", next)}>{copy.login}</Link>
      </p>
    </Panel>
  );
}

export function VerifyEmail({ canRegister }: { canRegister: boolean }) {
  const query = useSearchParams();
  const next = query.get("sonra");
  const address = query.get("e") ?? "";
  const email = validEmail(address) ? address : "";
  return (
    <Panel title={copy.verify} subtitle={email ? copy.check : copy.missing}>
      {email && <p className="font-semibold">{email}</p>}
      <Resend email={email} next={next} />
      <div className="flex flex-wrap justify-between gap-3 text-[13px]">
        {canRegister && <Link className={linkStyle} href={withReturn("/kayit", next)}>{copy.change}</Link>}
        <Link className={linkStyle} href={withReturn("/giris", next)}>{copy.login}</Link>
      </div>
    </Panel>
  );
}

export function Verified() {
  const query = useSearchParams();
  const next = query.get("sonra");
  const { busy, error, run } = useTask();
  if (query.has("error")) {
    return (
      <Panel title={copy.verify} subtitle={copy.invalidLink}>
        <ActionLink href={withReturn("/eposta-dogrula", next)}>{copy.getLink}</ActionLink>
      </Panel>
    );
  }

  async function proceed() {
    const me = await apiJson<MeResponse>("/api/me");
    if (!me.user.emailVerified) {
      window.location.replace(withReturn("/eposta-dogrula?e=" + encodeURIComponent(me.user.email), next));
      return;
    }
    window.location.replace(localPath(next) ?? home(me));
  }

  return (
    <Panel title={copy.verified} subtitle={copy.verifiedBody}>
      <Issue text={error} />
      <Button variant="accent" className="w-full" loading={busy} onClick={() => run(proceed)}>
        {error ? copy.retry : copy.continue}
      </Button>
    </Panel>
  );
}
