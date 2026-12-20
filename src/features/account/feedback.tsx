"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Badge, Spinner } from "@/components/ui";
import { RetryNote } from "@/features/overview/ApiContent";

const m = {
  failed: "İşlem tamamlanamadı. Tekrar dene.", load: "Bilgiler yüklenemedi.",
  forbidden: "Bu işlem için yetkin yok.", password: "Mevcut şifren hatalı.",
  invited: "Bu adrese zaten bir davet gönderildi.", joined: "Bu kişi zaten ekibinde.",
};

export function check(result: { error: { status: number; code?: string } | null }) {
  if (!result.error) return;
  const { code, status } = result.error;
  if (status === 403) throw new FormError(m.forbidden);
  if (code === "INVALID_PASSWORD") throw new FormError(m.password);
  if (code === "USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION") throw new FormError(m.invited);
  if (code === "USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION") throw new FormError(m.joined);
  throw new FormError(m.failed);
}

export class FormError extends Error {}

export function useAction() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  async function run(success: string, action: () => Promise<void>) {
    setPending(true);
    setMessage(null);
    try {
      await action();
      setMessage({ error: false, text: success });
    } catch (error) {
      setMessage({ error: true, text: error instanceof FormError ? error.message : m.failed });
    } finally {
      setPending(false);
    }
  }
  const feedback = message && (message.error
    ? <p role="alert" className="text-sm text-rose-700">{message.text}</p>
    : <Badge role="status" variant="good">{message.text}</Badge>);
  return { pending, feedback, run, clear: () => setMessage(null) };
}

/** Keep the loader stable so editing a form never triggers a new read. */
export function AuthContent<T>({ load, children }: {
  load: () => Promise<T>;
  children: (value: T, reload: () => void) => ReactNode;
}) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ version: number; load: typeof load; data?: T }>();
  useEffect(() => {
    let active = true;
    load().then(
      (data) => { if (active) setState({ version, load, data }); },
      () => { if (active) setState({ version, load }); },
    );
    return () => { active = false; };
  }, [load, version]);
  function reload() {
    setVersion((value) => value + 1);
  }
  if (state?.version !== version || state.load !== load) return <Spinner />;
  if (state.data == null) return <RetryNote error={m.load} retry={reload} />;
  return children(state.data, reload);
}
