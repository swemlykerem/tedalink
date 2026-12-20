"use client";

import { Mail, Users } from "lucide-react";
import { useCallback, useState } from "react";
import { Badge, Button, Card, EmptyState, Input, Select } from "@/components/ui";
import { useMember } from "@/features/session/SessionProvider";
import { authClient } from "@/lib/auth-client";
import type { MemberRole } from "@/lib/session-types";
import { AuthContent, check, FormError, useAction } from "./feedback";
import { assignable, canEditMember, canManage, roles, validEmail, type Assignable } from "./helpers";
import { getInvitations, getMembers, inviteMember, type TeamMember } from "./team-data";

const m = {
  members: "Ekip üyeleri", invite: "Ekibine davet et", email: "E-posta", send: "Davet gönder",
  role: "Rol", invalid: "Geçerli bir e-posta adresi gir.", invited: "Davet gönderildi.",
  pending: "Bekleyen davetler", cancel: "Daveti iptal et", cancelled: "Davet iptal edildi.",
  save: "Rolü değiştir", updated: "Rol güncellendi.", remove: "Ekipten çıkar", removed: "Üye ekipten çıkarıldı.",
  confirm: "Bu kişi şirket hesabına erişimini kaybedecek.", yes: "Evet, çıkar", back: "Vazgeç",
  me: "Sen", empty: "Bekleyen davet yok", start: "Yeni bir ekip üyesi için yukarıdan davet gönder.",
  noMembers: "Üye bulunamadı", retry: "Üye listesini yeniden yükle.", reload: "Yenile",
  readOnly: "Ekibi şirket sahibi ve yöneticiler yönetir.", unknown: "Rol belirtilmedi",
};

function RoleSelect({ value, change, disabled, label }: {
  value: string; change: (value: Assignable) => void; disabled: boolean; label: string;
}) {
  return (
    <Select aria-label={label} value={value} disabled={disabled}
      onChange={(event) => change(event.target.value as Assignable)}>
      {assignable.map((role) => <option key={role} value={role}>{roles[role]}</option>)}
    </Select>
  );
}

function InviteForm({ organizationId, refresh }: { organizationId: string; refresh: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Assignable>("member");
  const invite = useAction();
  return (
    <Card title={m.invite}>
      <form className="space-y-3" noValidate onChange={invite.clear} onSubmit={(event) => {
        event.preventDefault();
        void invite.run(m.invited, async () => {
          if (!validEmail(email)) throw new FormError(m.invalid);
          check(await inviteMember(organizationId, email.trim(), role));
          setEmail("");
          setRole("member");
          refresh();
        });
      }}>
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_9rem_auto]">
          <label>{m.email}
            <Input type="email" autoComplete="off" className="mt-1" value={email} disabled={invite.pending}
              onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="grid gap-1">{m.role}
            <RoleSelect label={m.role} value={role} change={setRole} disabled={invite.pending} />
          </label>
          <Button type="submit" loading={invite.pending}>{m.send}</Button>
        </div>
        {invite.feedback}
      </form>
    </Card>
  );
}

export function MemberRow({ member, busy, remove, save }: {
  member: TeamMember; busy: boolean; remove: () => void; save: (role: Assignable) => void;
}) {
  const { me } = useMember();
  const [confirm, setConfirm] = useState(false);
  const [role, setRole] = useState<Assignable>(member.role as Assignable);
  const editable = canEditMember(me.role, me.user.id, member);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0">
        <p className="font-medium">{member.user.name} {me.user.id === member.userId && <Badge>{m.me}</Badge>}</p>
        <p className="mt-1 text-xs text-muted">{member.user.email}</p>
      </div>
      {!editable ? <Badge>{roles[member.role as MemberRole] ?? m.unknown}</Badge> : confirm ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="w-full text-xs" role="alert">{m.confirm}</p>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>{m.back}</Button>
          <Button size="sm" loading={busy} onClick={remove}>{m.yes}</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-32"><RoleSelect label={m.role + " · " + member.user.name} value={role} change={setRole} disabled={busy} /></div>
          <Button size="sm" variant="secondary" disabled={role === member.role} loading={busy} onClick={() => save(role)}>{m.save}</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm(true)}>{m.remove}</Button>
        </div>
      )}
    </li>
  );
}

function Members({ organizationId }: { organizationId: string }) {
  const load = useCallback(() => getMembers(organizationId), [organizationId]);
  const action = useAction();
  return (
    <Card title={m.members}>
      {action.feedback}
      <AuthContent load={load}>{(members, reload) => members.length ? (
        <ul className="divide-y divide-line">
          {members.map((member) => (
            <MemberRow key={member.id} member={member} busy={action.pending}
              remove={() => void action.run(m.removed, async () => {
                check(await authClient.organization.removeMember({ organizationId, memberIdOrEmail: member.id }));
                reload();
              })}
              save={(role) => void action.run(m.updated, async () => {
                check(await authClient.organization.updateMemberRole({ organizationId, memberId: member.id, role }));
                reload();
              })} />
          ))}
        </ul>
      ) : (
        <EmptyState icon={<Users />} title={m.noMembers} text={m.retry} action={<Button onClick={reload}>{m.reload}</Button>} />
      )}</AuthContent>
    </Card>
  );
}

function Invitations({ organizationId }: { organizationId: string }) {
  const load = useCallback(() => getInvitations(organizationId), [organizationId]);
  const cancel = useAction();
  return (
    <Card title={m.pending}>
      {cancel.feedback}
      <AuthContent load={load}>{(invitations, reload) => invitations.length ? (
        <ul className="divide-y divide-line">
          {invitations.map(({ id, email, role }) => (
            <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p>{email}</p>
                <p className="mt-1 text-xs text-muted">{roles[role as MemberRole] ?? m.unknown}</p>
              </div>
              <Button size="sm" variant="secondary" loading={cancel.pending} onClick={() => void cancel.run(m.cancelled, async () => {
                check(await authClient.organization.cancelInvitation({ invitationId: id }));
                reload();
              })}>{m.cancel}</Button>
            </li>
          ))}
        </ul>
      ) : <EmptyState icon={<Mail />} title={m.empty} text={m.start} />}</AuthContent>
    </Card>
  );
}

export function Team() {
  const { me: { organization, role } } = useMember();
  const [version, setVersion] = useState(0);
  const manage = canManage(role);
  return (
    <>
      {manage ? <InviteForm organizationId={organization.id} refresh={() => setVersion((v) => v + 1)} />
        : <p className="text-muted">{m.readOnly}</p>}
      <Members organizationId={organization.id} />
      {manage && <Invitations key={version} organizationId={organization.id} />}
    </>
  );
}
