"use client";

import { Monitor, MonitorSmartphone } from "lucide-react";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { SignOut } from "@/features/session/SignOut";
import { authClient } from "@/lib/auth-client";
import { AuthContent, check, useAction } from "./feedback";

const m = {
  sessions: "Açık oturumlar", current: "Bu cihaz", last: "Son etkinlik", unknown: "Bilinmeyen cihaz",
  revoke: "Diğer oturumları kapat", revoked: "Diğer oturumlar kapatıldı.", only: "Başka açık oturumun yok.",
  empty: "Oturum bulunamadı", retry: "Oturum listesini yeniden yükle.", refresh: "Yenile",
  logout: "Bu cihazdaki oturumun",
};
const timestamp = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul",
});

export function device(agent = "") {
  const browser = /Edg/i.test(agent) ? "Edge" : /OPR\//.test(agent) ? "Opera"
    : /Firefox|FxiOS/.test(agent) ? "Firefox" : /Chrome|CriOS/.test(agent) ? "Chrome"
    : /Safari/.test(agent) ? "Safari" : "";
  const os = /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iOS"
    : /Windows/.test(agent) ? "Windows" : /Macintosh/.test(agent) ? "macOS" : /Linux/.test(agent) ? "Linux" : "";
  return [browser, os].filter(Boolean).join(" · ") || m.unknown;
}

export async function loadSessions() {
  const [current, list] = await Promise.all([authClient.getSession(), authClient.listSessions()]);
  check(current);
  check(list);
  if (!current.data || !list.data) throw new Error("Missing sessions");
  const currentId = current.data.session.id;
  return list.data.map(({ id, updatedAt, userAgent }) => ({
    id, current: id === currentId, last: timestamp.format(new Date(updatedAt)), device: device(userAgent ?? ""),
  })).sort((a, b) => Number(b.current) - Number(a.current));
}

export function Security() {
  const revoke = useAction();
  return (
    <>
      <Card title={m.sessions}>
        {revoke.feedback}
        <AuthContent load={loadSessions}>{(sessions, reload) => sessions.length ? (
          <>
            <ul className="mb-4 divide-y divide-line">
              {sessions.map((session) => (
                <li key={session.id} className="flex flex-wrap items-center gap-3 py-4">
                  <Monitor aria-hidden size={21} strokeWidth={1.5} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{session.device}</p>
                    <p className="mt-1 text-xs text-muted">{m.last} · {session.last}</p>
                  </div>
                  {session.current && <Badge variant="good">{m.current}</Badge>}
                </li>
              ))}
            </ul>
            {sessions.some((session) => !session.current)
              ? <Button loading={revoke.pending} onClick={() => void revoke.run(m.revoked, async () => {
                check(await authClient.revokeOtherSessions());
                reload();
              })}>{m.revoke}</Button>
              : <p className="text-xs text-muted">{m.only}</p>}
          </>
        ) : <EmptyState icon={<MonitorSmartphone />} title={m.empty} text={m.retry}
          action={<Button onClick={reload}>{m.refresh}</Button>} />}</AuthContent>
      </Card>
      <Card title={m.logout}><SignOut /></Card>
    </>
  );
}
