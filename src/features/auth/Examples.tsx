"use client";

import Link from "next/link";
import { redirect, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Factory, Truck } from "lucide-react";
import { Button, Card, Spinner } from "@/components/ui";
import { ApiRequestError } from "@/lib/client";
import { ActionLink, Issue, Panel } from "./Controls";
import { exampleAccounts, isExampleAccount } from "./exampleAccounts";
import { copy, errors } from "./messages";
import { examples, switchAccount, type Example } from "./requests";

type ListState = Example[] | "loading" | "error" | null;

export function Examples() {
  const [state, setState] = useState<ListState>("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    examples().then((result) => {
      if (active) setState(result);
    }).catch(() => {
      if (active) setState("error");
    });
    return () => { active = false; };
  }, [attempt]);

  if (state === null) return null;
  return (
    <Card id="ornek" title={copy.examples}>
      {state === "loading" ? <Spinner /> : state === "error" ? (
        <div className="space-y-3">
          <Issue text={errors.generic} />
          <Button variant="secondary" onClick={() => {
            setState("loading");
            setAttempt(attempt + 1);
          }}>{copy.retry}</Button>
        </div>
      ) : <AccountList accounts={state} />}
    </Card>
  );
}

export function AccountList({ accounts }: { accounts: Example[] }) {
  const visible = exampleAccounts.flatMap(id => accounts.find(item => item.account === id) ?? []);
  if (!visible.length) return <p className="text-muted">{copy.noExamples}</p>;

  return (
    <div className="space-y-3 wrap-anywhere">
      {visible.map(({ account, label, kind }) => {
        const Icon = kind === "buyer" ? Factory : Truck;
        return (
          <Link key={account} href={"/demo/gecis?hesap=" + account} prefetch={false}
            className="flex items-center gap-3 rounded-xl border border-line p-3 hover:border-ink">
            <Icon size={19} className="shrink-0 text-accent" aria-hidden />
            <span>
              <span className="block font-medium">{label} — {copy[kind]}</span>
              {kind === "buyer" && <span className="block text-xs text-muted">{copy.exampleBuyerSector}</span>}
              <span className="text-xs text-muted">{kind === "buyer" ? copy.tryBuyer : copy.trySupplier}</span>
            </span>
            <ArrowRight className="ml-auto shrink-0" size={16} aria-hidden />
          </Link>
        );
      })}
    </div>
  );
}

export function SwitchAccount() {
  const params = useSearchParams();
  const accounts = params.getAll("hesap");
  const account = accounts[0];
  const next = params.get("sonra");
  const [attempt, setAttempt] = useState(0);
  if (accounts.length !== 1 || !isExampleAccount(account)) redirect("/giris#ornek");
  return <SwitchRequest key={JSON.stringify([account, next, attempt])}
    account={account} next={next} retry={() => setAttempt(attempt + 1)} />;
}

function SwitchRequest({ account, next, retry }: {
  account: string; next: string | null; retry: () => void;
}) {
  const [error, setError] = useState("");
  const request = useRef<Promise<string> | null>(null);

  useEffect(() => {
    let active = true;
    // Strict Mode may reconnect the effect. Share a single session write per selection.
    request.current ??= switchAccount(account, next);
    request.current.then((path) => {
      if (active) window.location.replace(path);
    }).catch((caught) => {
      if (!active) return;
      const status = caught instanceof ApiRequestError ? caught.status : null;
      setError(status === 404 ? copy.noExamples : status === 429 ? errors.rate : errors.generic);
    });
    return () => { active = false; };
  }, [account, next]);

  if (error) {
    return (
      <Panel title={copy.examples} subtitle={error}>
        {error !== copy.noExamples && <Button variant="secondary" onClick={retry}>{copy.retry}</Button>}
        <ActionLink href="/giris#ornek">{copy.pick}</ActionLink>
      </Panel>
    );
  }
  return <Panel title={copy.switching}><Spinner /></Panel>;
}
