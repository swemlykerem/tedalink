import type { ReactNode } from "react";

type EmptyStateProps = {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
};

export function EmptyState({ icon, title, text, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-2 py-12 text-center">
      <div aria-hidden="true" className="mb-5 text-muted">
        {icon}
      </div>
      <h2 className="text-[15px] font-semibold tracking-[0.08em] text-ink uppercase">{title}</h2>
      <p className="mt-2 max-w-md text-sm/6 text-muted">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
