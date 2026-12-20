"use client";

import Link from "next/link";
import { redirect, usePathname, useSearchParams } from "next/navigation";
import { createContext, lazy, Suspense, useContext, type ReactNode } from "react";
import { buttonClass, Spinner } from "@/components/ui";
import { ChatPanel, SupplierChatPanel } from "@/features/chat/ChatPanel";
import { RetryNote } from "@/features/overview/ApiContent";
import { SessionProvider, useMe } from "@/features/session/SessionProvider";
import { SignOut } from "@/features/session/SignOut";
import { destination } from "@/features/session/session";
import { SupplierProvider } from "@/features/supplier-area/SupplierContext";
import type { OrganizationKind } from "@/lib/session-types";
import { BuyerHeader } from "./BuyerHeader";
import { SupplierHeader } from "./SupplierHeader";
import { SiteFooter, Wordmark } from "./parts";
import styles from "./shell.module.css";

const m = {
  login: "Giriş yap", register: "Hesap oluştur", setup: "Şirketini oluştur",
  failed: "Hesabın yüklenemedi.",
};

type Props = { area: OrganizationKind | "account"; children: ReactNode };
const main = "mx-auto max-w-7xl px-5 py-8 lg:px-8";
const loading = <div className="grid min-h-64 place-items-center"><Spinner /></div>;
const NotificationTarget = lazy(() => import("@/features/notifications/NotificationTarget"));

function SignedInContent({ children }: { children: ReactNode }) {
  const path = usePathname();
  const id = useSearchParams().get("bildirim");
  if (!id || !/^\/(uretici|talepler|suppliers\/[^/]+|tedarikci\/(talepler|itirazlar))$/.test(path)) return children;
  return (
    <Suspense fallback={loading}>
      <NotificationTarget key={path + ":" + id} path={path} id={id} />
    </Suspense>
  );
}

// Render the route segment immediately, but mount its data hooks only after the session check.
const SessionPending = createContext(false);

export function SessionPage({ children }: { children: ReactNode }) {
  return useContext(SessionPending) ? loading : children;
}

export function PublicHeader({ onboarding }: { onboarding: boolean }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4">
        <Link href="/"><Wordmark /></Link>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {onboarding ? (
            <>
              <Link className={buttonClass("primary", "sm")} href="/firma-olustur">{m.setup}</Link>
              <SignOut compact />
            </>
          ) : (
            <>
              <Link className={buttonClass("ghost", "sm")} href="/giris">{m.login}</Link>
              <Link className={buttonClass("primary", "sm")} href="/kayit">{m.register}</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

// Give the launcher its own row so even sticky actions stop above it.
function Page({ children, chat }: { children: ReactNode; chat?: ReactNode }) {
  const content = <>{children}<SiteFooter /></>;
  if (!chat) return content;
  return (
    <div className="grid h-dvh grid-rows-[minmax(0,1fr)_auto]">
      <div className="min-w-0 overflow-y-auto">{content}</div>
      <div className="flex justify-end border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {chat}
      </div>
    </div>
  );
}

function Shell({ area, children }: Props) {
  const session = useMe();
  const path = usePathname();
  const target = destination(session, area, path);
  if (target) redirect(target);
  if (session.status === "loading") {
    return (
      <Page><main id="main" className={main}>
        <SessionPending value={true}>{children}</SessionPending>
      </main></Page>
    );
  }
  if (session.status === "error") {
    return (
      <Page><main id="main" className={main}>
        <RetryNote error={m.failed} retry={session.reload} />
        {(path === "/yardim" || path === "/kvkk") && children}
      </main></Page>
    );
  }
  if (session.status !== "signedIn") {
    return (
      <Page>
        <PublicHeader onboarding={session.status === "noCompany"} />
        <main id="main" className={main}>{children}</main>
      </Page>
    );
  }

  const { organization, user } = session.me;
  const key = user.id + ":" + organization.id;
  if (organization.kind === "supplier") {
    return (
      <SupplierProvider key={key}>
        <Page chat={area !== "account" && <SupplierChatPanel />}>
          <SupplierHeader />
          <main id="main" className={main}><SignedInContent>{children}</SignedInContent></main>
        </Page>
      </SupplierProvider>
    );
  }
  return (
    <Page key={key} chat={area !== "account" && <ChatPanel role="buyer" />}>
      <BuyerHeader />
      <main id="main" className={main + (organization.isDemo ? "" : " " + styles.realCompany)}>
        <SignedInContent>{children}</SignedInContent>
      </main>
    </Page>
  );
}

export function SessionShell(props: Props) {
  return (
    <SessionProvider>
      <Suspense fallback={loading}><Shell {...props} /></Suspense>
    </SessionProvider>
  );
}
