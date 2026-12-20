"use client";

import { Bell, BellOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button, EmptyState, Spinner } from "@/components/ui";
import { messages as m } from "@/features/notifications/messages";
import { useNotifications } from "@/features/notifications/useNotifications";
import { RetryNote } from "@/features/overview/ApiContent";

export function NotificationBell() {
  const { items, failed, reload, mark } = useNotifications();
  const unread = items?.filter(item => item.unread) ?? [];
  const ref = useRef<HTMLDetailsElement>(null);
  function close() {
    if (ref.current) ref.current.open = false;
  }
  useEffect(() => {
    function outside(event: Event) {
      if (!ref.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);

  return (
    <details ref={ref} className="text-sm" onKeyDown={event => {
      if (event.key === "Escape") {
        close();
        ref.current?.querySelector("summary")?.focus();
      }
    }}>
      <summary className="relative flex min-w-11 cursor-pointer list-none flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-[11px] font-medium text-muted hover:bg-paper hover:text-ink sm:min-w-16 [&::-webkit-details-marker]:hidden">
        <Bell size={20} strokeWidth={1.6} aria-hidden className="text-ink" />
        {m.title}
        <span aria-live="polite" className="sr-only">{m.unread(unread.length)}</span>
        {!!unread.length && (
          <span aria-hidden key={unread.length} className="count-bump absolute top-0 right-0 grid min-w-4.5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white sm:right-3">
            {unread.length}
          </span>
        )}
      </summary>
      <section aria-label={m.title} className="absolute right-0 z-40 mt-2 w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-line bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="text-xs font-semibold tracking-widest uppercase">{m.title}</h2>
          <Button size="sm" variant="ghost" disabled={!unread.length} onClick={() => mark(unread.map(i => i.id))}>
            {m.readAll}
          </Button>
        </div>
        <div className="max-h-[55dvh] overflow-y-auto overscroll-contain">
          {failed ? <RetryNote error={m.error} retry={reload} /> :
            !items ? <div className="grid h-32 place-items-center"><Spinner /></div> :
            !items.length ? <EmptyState title={m.empty} text={m.hint} icon={<BellOff aria-hidden />}
              action={<Button size="sm" variant="secondary" onClick={reload}>{m.refresh}</Button>} /> : (
              <ul className="divide-y divide-line">
                {items.map(item => (
                  <li key={item.id}>
                    <Link href={item.href} prefetch={false} onClick={() => {
                      if (item.unread) mark([item.id]);
                      close();
                    }} className="flex items-start gap-3 px-4 py-3 hover:bg-paper">
                      <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${item.unread ? "bg-accent" : "bg-line"}`} />
                      <span className="min-w-0">
                        <span className={`block wrap-anywhere ${item.unread ? "font-semibold" : ""}`}>{item.text}</span>
                        <span className="mt-1 block text-xs text-muted">{item.time}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
        </div>
      </section>
    </details>
  );
}
