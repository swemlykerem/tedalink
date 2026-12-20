import type { ComponentProps } from "react";

const field = "block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-ink focus:ring-2 focus:ring-ink/10 focus:outline-none disabled:cursor-not-allowed disabled:bg-paper disabled:text-muted aria-invalid:border-rose-600 aria-invalid:ring-rose-100";

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={`${field} h-10 ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: ComponentProps<"textarea">) {
  return <textarea rows={4} className={`${field} resize-y ${className}`} {...props} />;
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select className={`${field} h-10 cursor-pointer ${className}`} {...props} />;
}
