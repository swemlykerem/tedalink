"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { apiJson, ApiRequestError } from "@/lib/client";
import { messages as m } from "./messages";

export function Retry({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-rose-800">
      {message}
      <Button variant="secondary" size="sm" onClick={retry}>{m.retry}</Button>
    </div>
  );
}

export function useSubmission<Body extends object>(path: string, onSuccess: (body: Body) => void) {
  const [pending, setPending] = useState<Body | null>(null);
  const [submitted, setSubmitted] = useState<Body | null>(null);
  const [failure, setFailure] = useState<{ body: Body; message: string } | null>(null);

  async function send(body: Body) {
    setFailure(null);
    setPending(body);
    try {
      await apiJson(path, { body });
      setSubmitted(body);
      onSuccess(body);
    } catch (error) {
      setFailure({ body, message: error instanceof ApiRequestError ? error.message : m.saveError });
    } finally {
      setPending(null);
    }
  }

  return {
    pending, submitted, send, clearError: () => setFailure(null),
    error: failure && <Retry message={failure.message} retry={() => send(failure.body)} />,
  };
}
