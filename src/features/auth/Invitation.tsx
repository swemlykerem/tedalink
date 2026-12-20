"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Spinner } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { apiJson } from "@/lib/client";
import type { MemberRole, MeResponse } from "@/lib/session-types";
import { ActionLink, Issue, Panel, linkStyle, useTask } from "./Controls";
import { authError, copy, errors } from "./messages";
import { home, withReturn } from "./navigation";

type Invite =
  | { state: "loading" | "guest" | "accepted" | "declined" }
  | { state: "error"; message: string; recovery: "retry" | "verify" | "exit" }
  | { state: "pending"; organizationName: string; role: string };

function inviteFailure(error: { status?: number; code?: string }): Invite {
  if (error.status === 401) return { state: "guest" };
  const message = authError(error);
  switch (error.code) {
    case "INVITATION_NOT_FOUND":
    case "ORGANIZATION_NOT_FOUND": return { state: "error", message, recovery: "exit" };
    case "EMAIL_NOT_VERIFIED":
    case "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION": return { state: "error", message, recovery: "verify" };
    default: return { state: "error", message, recovery: "retry" };
  }
}

export async function loadInvite(id: string): Promise<Invite> {
  const { data, error } = await authClient.organization.getInvitation({ query: { id } });
  if (error) return inviteFailure(error);
  if (!data) return inviteFailure({ code: "INVITATION_NOT_FOUND" });
  return { state: "pending", organizationName: data.organizationName, role: data.role };
}

export async function answerInvite(invitationId: string, choice: "accept" | "decline"): Promise<Invite> {
  const { error } = choice === "accept"
    ? await authClient.organization.acceptInvitation({ invitationId })
    : await authClient.organization.rejectInvitation({ invitationId });
  if (error) return inviteFailure(error);
  return { state: choice === "accept" ? "accepted" : "declined" };
}

export function Invitation({ canRegister }: { canRegister: boolean }) {
  const { id } = useParams<{ id: string }>();
  const [attempt, setAttempt] = useState(0);
  return <InvitationRequest key={id + ":" + attempt} id={id} canRegister={canRegister} retry={() => setAttempt(attempt + 1)} />;
}

function InvitationRequest({ id, retry, canRegister }: { id: string; retry: () => void; canRegister: boolean }) {
  const [invite, setInvite] = useState<Invite>({ state: "loading" });
  const [decision, setDecision] = useState<"accept" | "decline">("accept");
  const { busy, run, error } = useTask();
  const path = "/davet/" + encodeURIComponent(id);

  useEffect(() => {
    let active = true;
    loadInvite(id).then((result) => {
      if (active) setInvite(result);
    }).catch(() => {
      if (active) setInvite({ state: "error", message: errors.generic, recovery: "retry" });
    });
    return () => { active = false; };
  }, [id]);

  function respond(choice: "accept" | "decline") {
    setDecision(choice);
    void run(async () => {
      setInvite(await answerInvite(id, choice));
    });
  }

  if (invite.state === "loading") return <Panel title={copy.invitation}><Spinner /></Panel>;
  if (invite.state === "guest") return <GuestInvite path={path} canRegister={canRegister} />;
  if (invite.state === "error") {
    const verify = invite.recovery === "verify";
    return (
      <Panel title={copy.invitation}>
        <Issue text={invite.message} />
        {invite.recovery === "retry" && <Button variant="secondary" onClick={retry}>{copy.retry}</Button>}
        <ActionLink href={withReturn(verify ? "/eposta-dogrula" : "/giris", invite.recovery === "exit" ? null : path)}>
          {verify ? copy.verify : copy.login}
        </ActionLink>
      </Panel>
    );
  }
  if (invite.state === "pending") {
    return (
      <Panel title={copy.invitation}>
        <InviteDetails name={invite.organizationName} role={invite.role} />
        <Issue text={error} />
        <div className="flex flex-wrap gap-2">
          <Button variant="accent" disabled={busy} loading={busy && decision === "accept"}
            onClick={() => respond("accept")}>{copy.accept}</Button>
          <Button variant="secondary" disabled={busy} loading={busy && decision === "decline"}
            onClick={() => respond("decline")}>{copy.decline}</Button>
        </div>
      </Panel>
    );
  }
  return (
    <Panel title={copy.invitation} subtitle={invite.state === "accepted" ? copy.accepted : copy.declined}>
      <Issue text={error} />
      <Button variant="accent" loading={busy} onClick={() => run(async () => {
        window.location.replace(home(await apiJson<MeResponse>("/api/me")));
      })}>{error ? copy.retry : copy.continue}</Button>
    </Panel>
  );
}

export function GuestInvite({ path, canRegister }: { path: string; canRegister: boolean }) {
  return (
    <Panel title={copy.invitation} subtitle={canRegister ? copy.invitationBody : copy.invitationLogin}>
      <ActionLink href={withReturn("/giris", path)}>{copy.login}</ActionLink>
      {canRegister && <div className="text-center">
        <Link className={linkStyle} href={withReturn("/kayit", path)}>{copy.register}</Link>
      </div>}
    </Panel>
  );
}

export function InviteDetails({ name, role }: { name: string; role: string }) {
  return (
    <div className="rounded-xl border border-line bg-paper p-4">
      <p className="font-display text-lg">{name}</p>
      <p className="mt-1 text-muted">{copy.role} · {copy.roles[role as MemberRole] ?? copy.roles.member}</p>
    </div>
  );
}
