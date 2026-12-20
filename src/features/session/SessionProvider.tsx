"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { loadSession, type MemberSession, type Session } from "./session";

type SessionValue = Session & {
  reload: () => void;
  update: (change: (me: MemberSession) => MemberSession) => void;
};

const Context = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ status: "loading" });
  const [version, setVersion] = useState(0);
  function reload() {
    setSession({ status: "loading" });
    setVersion((v) => v + 1);
  }

  useEffect(() => {
    let latest = 0;
    async function check() {
      const id = ++latest;
      const result = await loadSession();
      if (id === latest) setSession(result);
    }
    void check();
    // A second tab may have switched accounts or signed out.
    window.addEventListener("focus", check);
    return () => {
      latest++;
      window.removeEventListener("focus", check);
    };
  }, [version]);

  function update(change: (me: MemberSession) => MemberSession) {
    if (session.status !== "signedIn") return;
    // A late form response must never restore a previous tab's identity.
    setSession((current) => {
      if (current.status !== "signedIn" || current.me.user.id !== session.me.user.id ||
        current.me.organization.id !== session.me.organization.id) return current;
      return { status: "signedIn", me: change(current.me) };
    });
  }

  return (
    <Context value={{ ...session, reload, update }}>
      {children}
    </Context>
  );
}

export function useMe() {
  const session = useContext(Context);
  if (!session) throw new Error("SessionProvider is missing");
  return session;
}

/** Only used inside the signed-in shell. */
export function useMember() {
  const session = useMe();
  if (session.status !== "signedIn") throw new Error("A company is required");
  return session;
}
