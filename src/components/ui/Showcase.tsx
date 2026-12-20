// Storefront building blocks: editorial section titles, quick-access tiles, breadcrumbs and
// toggle chips. Plain links (no client state) so they work in any page.
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/** Centered capitals, a muted line under it and an underlined link: the storefront section head. */
export function SectionTitle({ title, subtitle, action }: {
  title: string;
  subtitle?: ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 text-center">
      <h2 className="text-[20px] font-semibold tracking-[0.1em] text-ink uppercase">{title}</h2>
      {subtitle && <p className="mt-1.5 text-[15px] text-muted">{subtitle}</p>}
      {action && (
        <Link href={action.href} className="mt-2 inline-block text-[13px] font-medium tracking-[0.06em] text-ink underline underline-offset-4 hover:text-accent">
          {action.label}
        </Link>
      )}
    </div>
  );
}

export type QuickLink = { href: string; label: string; icon: ReactNode; count?: number };

/** A row of round icon tiles for the most used destinations. */
export function QuickLinks({ items }: { items: QuickLink[] }) {
  return (
    <ul className="flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible md:grid-cols-6">
      {items.map(({ href, label, icon, count }) => (
        <li key={href + label} className="min-w-24">
          <Link href={href} className="group flex flex-col items-center gap-2 rounded-xl p-2 text-center">
            <span className="relative grid size-16 place-items-center rounded-full border border-line bg-paper text-ink transition-[color,background-color,border-color,scale] duration-150 ease-out group-hover:border-accent group-hover:bg-accent-soft motion-safe:group-active:scale-96">
              {icon}
              {!!count && (
                <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-white">
                  {count}
                </span>
              )}
            </span>
            <span className="text-[12px]/4 font-medium text-ink">{label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Konum" className="text-[12px] text-muted">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map(({ href, label }, index) => (
          <li key={label} className="flex items-center gap-1">
            {index > 0 && <ChevronRight aria-hidden size={12} />}
            {href ? <Link href={href} className="hover:text-ink hover:underline">{label}</Link> : <span className="text-ink">{label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** A filter or sort toggle. */
export function Chip({ active, className = "", ...props }: ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium whitespace-nowrap transition-[color,background-color,border-color,scale] duration-150 ease-out motion-safe:enabled:active:scale-96 ${
        active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink"
      } ${className}`}
      {...props}
    />
  );
}
