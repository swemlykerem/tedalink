"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, Eye, EyeOff, Factory, Truck } from "lucide-react";
import { Button, Card, Input, PageHeader, buttonClass } from "@/components/ui";
import type { OrganizationKind } from "@/lib/session-types";
import { copy, errors } from "./messages";
import { validPassword } from "./validation";

export const linkStyle = "font-semibold text-accent underline-offset-4 hover:underline";
export const labelStyle = "mb-1.5 block text-[13px] font-semibold";

export function Panel({ title, subtitle, children }: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="enter-up wrap-anywhere">
      <Card>
        <div className="sm:p-2 [&_h1]:font-display [&_h1]:text-[22px] sm:[&_h1]:text-[26px]">
          <PageHeader title={title} subtitle={subtitle} />
          <div className="space-y-5">{children}</div>
        </div>
      </Card>
    </div>
  );
}

export function ActionLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className={buttonClass("accent") + " w-full"} href={href}>{children}</Link>;
}

export function Issue({ text }: { text: string }) {
  return text ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-[13px]/5 text-rose-800">{text}</p> : null;
}

export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);

  async function run(task: () => Promise<string | void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      setError((await task()) || "");
    } catch {
      setError(errors.generic);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return { busy, error, run };
}

export function AuthForm({ submit, action, children }: {
  submit: (data: FormData) => Promise<string | void>;
  action: string;
  children: ReactNode;
}) {
  const { busy, error, run } = useTask();
  return (
    <form noValidate method="post" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      void run(() => submit(data));
    }}>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        {children}
        <Issue text={error} />
        <Button type="submit" variant="accent" loading={busy} className="w-full">{action}</Button>
      </fieldset>
    </form>
  );
}

export function Email({ work = false }: { work?: boolean }) {
  return (
    <label className="block">
      <span className={labelStyle}>{work ? copy.workEmail : copy.email}</span>
      <Input name="email" type="email" autoComplete="email" required />
    </label>
  );
}

export function Password({ fresh = false, repeat = false, label = copy.password }: {
  fresh?: boolean; repeat?: boolean; label?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [enough, setEnough] = useState(false);
  const id = repeat ? "repeat" : "password";
  const hint = fresh && !repeat;
  const Icon = visible ? EyeOff : Eye;
  return (
    <div>
      <label htmlFor={id} className={labelStyle}>{label}</label>
      <div className="relative">
        <Input id={id} name={id} type={visible ? "text" : "password"} required
          autoComplete={fresh ? "new-password" : "current-password"} className="pr-12"
          minLength={fresh ? 8 : undefined} aria-describedby={hint ? "password-hint" : undefined}
          onChange={(e) => setEnough(validPassword(e.target.value))} />
        <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? copy.hide : copy.show}
          className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center rounded-lg text-muted hover:text-ink">
          <Icon size={18} aria-hidden />
        </button>
      </div>
      {hint && <p id="password-hint" aria-live="polite" className="mt-1.5 flex items-center gap-1 text-xs text-muted">
        {enough && <Check size={14} className="text-emerald-700" aria-hidden />}
        {enough ? copy.enough : copy.hint}
      </p>}
    </div>
  );
}

export function KindPicker({ initial }: { initial: OrganizationKind }) {
  return (
    <fieldset className="min-w-0">
      <legend className={labelStyle}>{copy.kind}</legend>
      <div className="grid grid-cols-2 gap-2">
        {(["buyer", "supplier"] as const).map((kind) => {
          const Icon = kind === "buyer" ? Factory : Truck;
          return (
            <label key={kind} className="cursor-pointer rounded-xl border border-line p-3 hover:border-ink has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-accent">
              <span className="mb-2 flex items-center justify-between">
                <Icon size={20} aria-hidden />
                <input type="radio" name="kind" value={kind} defaultChecked={initial === kind} className="size-4 accent-accent" />
              </span>
              <strong>{copy[kind]}</strong>
              <span className="mt-1 block text-xs/5 text-muted">{kind === "buyer" ? copy.buyerHint : copy.supplierHint}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Consent() {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-[13px]/5">
      <input className="mt-0.5 size-4 shrink-0 accent-accent" type="checkbox" name="acceptTerms" required />
      <span>{copy.terms} <Link className={linkStyle} target="_blank" rel="noopener" href="/kvkk">{copy.notice}</Link> {copy.read}</span>
    </label>
  );
}
