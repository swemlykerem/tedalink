import type { ReactNode } from "react";

type CardProps = {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  /** "plain": no padding, for edge-to-edge tables and lists. */
  tone?: "default" | "plain" | "muted";
  id?: string;
};

export function Card({ title, actions, children, tone = "default", id }: CardProps) {
  const surface = tone === "muted" ? "bg-paper" : "bg-white";
  const padding = tone === "plain" ? "" : "p-5 sm:p-6";
  return (
    <section id={id} className={`min-w-0 scroll-mt-24 rounded-xl border border-line ${surface} ${padding}`}>
      {(title || actions) && (
        <div className={`mb-5 flex flex-wrap items-center gap-3 ${tone === "plain" ? "px-5 pt-5 sm:px-6" : ""}`}>
          {title && (
            <h2 className="text-[13px] font-semibold tracking-[0.12em] text-ink uppercase">{title}</h2>
          )}
          {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
