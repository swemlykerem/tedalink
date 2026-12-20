import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** Small trail above the title, e.g. <Breadcrumbs />. */
  trail?: ReactNode;
};

export function PageHeader({ title, subtitle, actions, trail }: PageHeaderProps) {
  return (
    <header className="mb-8 border-b border-line pb-6">
      {trail && <div className="mb-3">{trail}</div>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[0.06em] text-ink uppercase">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[15px]/6 text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
