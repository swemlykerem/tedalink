"use client";
// The sidebar assistant: a button at the bottom right opens a panel on the right edge. It
// answers from the app's data through /api/chat and only links to pages; it never acts.
import { MessageCircle, RotateCcw, SendHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ChatRequestBody, ChatResponse, ChatRole, ChatTurn } from "@/lib/api-types";
import { apiJson } from "@/lib/client";
import { useSupplierArea } from "@/features/supplier-area/SupplierContext";
import { chatMessages as m } from "./messages";
import { parseReply, replyBlocks } from "./reply";

type Turn = ChatTurn & { aiUsed?: boolean; failed?: boolean };

type ReplyProps = { text: string; onNavigate: () => void };

function InlineReply({ text, onNavigate }: ReplyProps) {
  return (
    <>
      {parseReply(text).map((part, index) =>
        part.kind === "text" ? (
          <span key={index}>
            {part.text.split(/(\*\*[^*\n]+\*\*)/).map((chunk, i) =>
              i % 2 ? <strong key={i}>{chunk.slice(2, -2)}</strong> : chunk.replaceAll("*", ""),
            )}
          </span>
        ) : (
          <Link
            key={index}
            href={part.href}
            onClick={onNavigate}
            className="font-semibold text-accent underline underline-offset-2 hover:text-accent-dark"
          >
            {part.label.replaceAll("*", "")}
          </Link>
        ),
      )}
    </>
  );
}

export function Reply({ text, onNavigate }: ReplyProps) {
  return replyBlocks(text).map(({ list, lines }, index) => list ? (
    <ul className="my-1 list-disc space-y-1 pl-5" key={index}>
      {lines.map((line, i) => <li key={i}><InlineReply text={line} onNavigate={onNavigate} /></li>)}
    </ul>
  ) : (
    <p key={index} className="whitespace-pre-line">
      <InlineReply text={lines.join("\n")} onNavigate={onNavigate} />
    </p>
  ));
}

export function ChatPanel({ role, supplierId }: { role: ChatRole; supplierId?: string }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const suggestions = role === "buyer" ? m.buyerSuggestions : m.supplierSuggestions;

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [turns, busy]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    const history: Turn[] = [...turns, { role: "user", text }];
    setTurns(history);
    setDraft("");
    setBusy(true);
    try {
      const body: ChatRequestBody = {
        role,
        supplierId,
        // Failed turns are not sent back; the API wants a clean user/assistant exchange.
        turns: history.filter((t) => !t.failed).map(({ role: r, text: t }) => ({ role: r, text: t })),
      };
      const response = await apiJson<ChatResponse>("/api/chat", { body });
      setTurns([...history, { role: "assistant", text: response.reply, aiUsed: response.aiUsed }]);
    } catch {
      setTurns([...history, { role: "assistant", text: m.failed, failed: true }]);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(draft);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void ask(draft);
    }
    if (event.key === "Escape") setOpen(false);
  }

  const closeOnSmallScreens = () => {
    if (window.matchMedia("(max-width: 639px)").matches) setOpen(false);
  };
  const lastAssistant = [...turns].reverse().find((t) => t.role === "assistant" && !t.failed);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-white transition-[background-color,scale] duration-150 ease-out hover:bg-accent-dark motion-safe:active:scale-96 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <MessageCircle aria-hidden className="size-5" />
        {m.open}
      </button>
    );
  }

  return (
    <aside
      aria-label={m.title}
      className="fixed inset-0 z-40 flex flex-col border-line bg-white shadow-2xl panel-in sm:inset-y-0 sm:right-0 sm:left-auto sm:w-[400px] sm:border-l"
    >
      <header className="flex items-start gap-3 border-b border-line px-5 py-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <MessageCircle aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base">{m.title}</h2>
          <p className="text-xs text-muted">{role === "buyer" ? m.subtitle : m.supplierSubtitle}</p>
        </div>
        {turns.length > 0 && (
          <button
            type="button"
            onClick={() => setTurns([])}
            disabled={busy}
            title={m.clear}
            className="grid size-9 cursor-pointer place-items-center rounded-lg text-muted hover:bg-paper hover:text-ink disabled:opacity-50"
          >
            <RotateCcw aria-hidden className="size-4" />
            <span className="sr-only">{m.clear}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen(false)}
          title={m.close}
          className="grid size-9 cursor-pointer place-items-center rounded-lg text-muted hover:bg-paper hover:text-ink"
        >
          <X aria-hidden className="size-5" />
          <span className="sr-only">{m.close}</span>
        </button>
      </header>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4" aria-live="polite">
        {turns.length === 0 && (
          <div className="space-y-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => void ask(suggestion)}
                className="block w-full cursor-pointer rounded-lg border border-line px-3 py-2 text-left text-sm text-ink transition-colors hover:border-accent hover:bg-accent-soft"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
        {turns.map((turn, index) =>
          turn.role === "user" ? (
            <p key={index} className="ml-8 rounded-2xl rounded-br-sm bg-accent px-4 py-2.5 text-sm whitespace-pre-line text-white">
              <span className="sr-only">{m.you}: </span>
              {turn.text}
            </p>
          ) : (
            <div
              key={index}
              className={`mr-8 rounded-2xl rounded-bl-sm px-4 py-2.5 text-sm whitespace-pre-line ${turn.failed ? "bg-rose-50 text-rose-800" : "bg-paper text-ink"}`}
            >
              <span className="sr-only">{m.assistant}: </span>
              <Reply text={turn.text} onNavigate={closeOnSmallScreens} />
            </div>
          ),
        )}
        {busy && (
          <p role="status" className="enter-up mr-8 inline-flex items-center gap-2.5 rounded-2xl bg-paper px-4 py-2.5 text-sm text-muted">
            <span aria-hidden className="typing-dots inline-flex gap-1">
              <span /><span /><span />
            </span>
            {m.thinking}
          </p>
        )}
      </div>

      <form onSubmit={submit} className="border-t border-line px-5 py-4">
        {lastAssistant && lastAssistant.aiUsed === false && <p className="mb-2 text-xs text-muted">{m.rulesNote}</p>}
        <div className="flex items-end gap-2">
          <label htmlFor="chat-input" className="sr-only">
            {m.placeholder}
          </label>
          <textarea
            id="chat-input"
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            rows={2}
            maxLength={2000}
            placeholder={m.placeholder}
            className="min-h-11 flex-1 resize-none rounded-lg border border-line px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            title={m.send}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg bg-accent text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            <SendHorizontal aria-hidden className="size-5" />
            <span className="sr-only">{m.send}</span>
          </button>
        </div>
        <p className="mt-2 text-[11px] text-muted">{m.privacy}</p>
      </form>
    </aside>
  );
}

/** The supplier side: the signed-in supplier comes from the area's URL. */
export function SupplierChatPanel() {
  const { supplierId } = useSupplierArea();
  return <ChatPanel role="supplier" supplierId={supplierId} />;
}
