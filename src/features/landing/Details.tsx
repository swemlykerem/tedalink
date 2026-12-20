"use client";

import { Plus, X } from "lucide-react";
import { useId, useRef } from "react";
import { copy } from "./messages";

export function Details({ title, detail }: { title: string; detail: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  return (
    <>
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-label={`${copy.details} — ${title}`}
        className="absolute right-5 bottom-5 grid size-11 cursor-pointer place-items-center rounded-full border border-current/25 hover:border-current focus-visible:outline-2 focus-visible:outline-offset-2"
        onClick={() => dialog.current?.showModal()}
      >
        <Plus aria-hidden size={22} />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={id}
        aria-describedby={`${id}-description`}
        onClose={() => trigger.current?.focus()}
        className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-auto overscroll-contain rounded-3xl bg-white p-7 text-left text-ink backdrop:bg-ink/50 sm:p-10"
      >
        <form method="dialog" className="flex justify-end">
          <button
            type="submit"
            aria-label={copy.close}
            className="grid size-11 cursor-pointer place-items-center rounded-full bg-paper hover:bg-line"
            // This is the only tab stop. showModal makes the page inert and handles Escape.
            onKeyDown={(event) => {
              if (event.key === "Tab") event.preventDefault();
            }}
          >
            <X aria-hidden size={21} />
          </button>
        </form>
        <h2 id={id} className="mt-4 font-display text-3xl tracking-tight">{title}</h2>
        <p id={`${id}-description`} className="mt-5 text-[15px]/7">{detail}</p>
      </dialog>
    </>
  );
}
