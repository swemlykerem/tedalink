"use client";

import type { ReactNode } from "react";
import { SessionShell } from "@/components/shell/SessionShell";
import { AccountLayout } from "@/features/account/AccountLayout";
import { useMe } from "@/features/session/SessionProvider";

function AccountFrame({ children }: { children: ReactNode }) {
  return useMe().status === "signedIn" ? <AccountLayout>{children}</AccountLayout> : children;
}

export default function Layout({ children }: { children: ReactNode }) {
  return <SessionShell area="account"><AccountFrame>{children}</AccountFrame></SessionShell>;
}
