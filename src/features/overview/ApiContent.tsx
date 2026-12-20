"use client";

import type { ReactNode } from "react";
import { Button, InfoNote } from "@/components/ui";
import { useApi } from "@/lib/client";

const messages = {
  retry: "Tekrar dene",
  empty: "Henüz veri yok.",
  loading: "Yükleniyor",
  connection: "Sunucuya ulaşılamadı.",
};

export function RetryNote({ error, retry }: { error: string; retry: () => void }) {
  return (
    <InfoNote>
      <div role="alert" className="flex flex-wrap items-center gap-3">
        {/failed to fetch|networkerror|load failed/i.test(error) ? messages.connection : error}
        <Button variant="secondary" size="sm" onClick={retry}>{messages.retry}</Button>
      </div>
    </InfoNote>
  );
}

type Props<T> = {
  path: string;
  children: (data: T, reload: () => void) => ReactNode;
};

export function ApiContent<T>({ path, children }: Props<T>) {
  const { data, loading, error, reload } = useApi<T>(path);
  if (loading) {
    return (
      <div role="status" aria-label={messages.loading} className="space-y-3 py-2">
        <div className="h-24 rounded-xl bg-paper motion-safe:animate-pulse" />
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-20 rounded-xl bg-paper motion-safe:animate-pulse" />)}
        </div>
      </div>
    );
  }
  if (error) return <RetryNote error={error} retry={reload} />;
  if (!data) return <InfoNote>{messages.empty}</InfoNote>;
  return children(data, reload);
}
