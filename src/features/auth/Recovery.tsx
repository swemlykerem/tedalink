"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ActionLink, AuthForm, Email, Panel, Password, linkStyle } from "./Controls";
import { copy } from "./messages";
import { withReturn } from "./navigation";
import { field, resetPassword, sendLink } from "./requests";

export function ForgotPassword() {
  const next = useSearchParams().get("sonra");
  const [sent, setSent] = useState(false);

  async function requestLink(data: FormData) {
    const error = await sendLink("reset", field(data, "email").trim(), next);
    if (error) return error;
    setSent(true);
  }

  return (
    <Panel title={sent ? copy.verify : copy.recovery} subtitle={sent ? copy.requested : copy.recoveryBody}>
      {sent ? (
        <button type="button" className={linkStyle} onClick={() => setSent(false)}>{copy.change}</button>
      ) : (
        <AuthForm submit={requestLink} action={copy.request}><Email /></AuthForm>
      )}
      <div><Link className={linkStyle} href={withReturn("/giris", next)}>{copy.login}</Link></div>
    </Panel>
  );
}

export function ResetPassword() {
  const query = useSearchParams();
  const token = query.get("token")?.trim() ?? "";
  const next = query.get("sonra");
  const [expired, setExpired] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!token || query.has("error") || expired) {
    return (
      <Panel title={copy.reset} subtitle={copy.invalidLink}>
        <ActionLink href={withReturn("/sifremi-unuttum", next)}>{copy.getLink}</ActionLink>
      </Panel>
    );
  }
  if (saved) {
    return (
      <Panel title={copy.saved} subtitle={copy.savedBody}>
        <ActionLink href={withReturn("/giris", next)}>{copy.login}</ActionLink>
      </Panel>
    );
  }

  async function reset(data: FormData) {
    const result = await resetPassword(token, data);
    if (result.error) return result.error;
    if (result.expired) setExpired(true);
    if (result.saved) setSaved(true);
  }

  return (
    <Panel title={copy.reset}>
      <AuthForm submit={reset} action={copy.save}>
        <Password fresh label={copy.newPassword} />
        <Password fresh repeat label={copy.repeat} />
      </AuthForm>
    </Panel>
  );
}
