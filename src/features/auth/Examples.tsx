"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Factory, Truck } from "lucide-react";
import { Button, Card, Spinner } from "@/components/ui";
import { ApiRequestError } from "@/lib/client";
import { ActionLink, Issue, Panel } from "./Controls";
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
  const buyer = accounts.find((item) => item.kind === "buyer");
  const suppliers = accounts.filter((item) => item.kind === "supplier");
  if (!accounts.length) return <p className="text-muted">{copy.noExamples}</p>;

  return (
    <div className="space-y-4 wrap-anywhere">
      {buyer && <Link href="/demo/gecis?hesap=buyer" prefetch={false}
        className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 py-2 hover:border-ink">
        <Factory size={19} className="shrink-0 text-accent" aria-hidden />
        <span><span className="block text-xs text-muted">{copy.buyer}</span>{buyer.label}</span>
        <ArrowRight className="ml-auto shrink-0" size={16} aria-hidden />
      </Link>}
      {!!suppliers.length && <div>
        <h3 className="mb-1 text-xs text-muted">{copy.suppliers}</h3>
        <ul className="max-h-36 divide-y divide-line overflow-y-auto">
          {suppliers.map(({ account, label }) => (
            <li key={account}>
              <Link href={"/demo/gecis?hesap=" + encodeURIComponent(account)} prefetch={false}
                className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 hover:bg-paper focus-visible:-outline-offset-2">
                <Truck size={17} className="shrink-0 text-muted" aria-hidden />
                {label}
                <ArrowRight className="ml-auto shrink-0" size={16} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>}
    </div>
  );
}

export function SwitchAccount() {
  const params = useSearchParams();
  const account = params.get("hesap")?.trim() ?? "";
  const next = params.get("sonra");
  const [attempt, setAttempt] = useState(0);
  return <SwitchRequest key={JSON.stringify([account, next, attempt])}
    account={account} next={next} retry={() => setAttempt(attempt + 1)} />;
}

function SwitchRequest({ account, next, retry }: {
  account: string; next: string | null; retry: () => void;
}) {
  const [error, setError] = useState("");
  const request = useRef<Promise<string> | null>(null);

  useEffect(() => {
    if (!account) return;
    let active = true;
    // Strict Mode may reconnect the effect. Share a single session write per selection.
    request.current ??= switchAccount(account, next);
    request.current.then((path) => {
      if (active) window.location.replace(path);
    }).catch((caught) => {
      if (!active) return;
      setError(caught instanceof ApiRequestError && caught.status === 404 ? copy.noExamples : errors.generic);
    });
    return () => { active = false; };
  }, [account, next]);

  if (!account || error) {
    return (
      <Panel title={copy.examples} subtitle={error || copy.noAccount}>
        {error === errors.generic && <Button variant="secondary" onClick={retry}>{copy.retry}</Button>}
        <ActionLink href="/giris#ornek">{copy.pick}</ActionLink>
      </Panel>
    );
  }
  return <Panel title={copy.switching}><Spinner /></Panel>;
}
