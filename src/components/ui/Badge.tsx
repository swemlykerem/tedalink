import type { ComponentProps } from "react";

const variants = {
  neutral: "bg-paper text-ink ring-line",
  good: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  warn: "bg-amber-50 text-amber-800 ring-amber-200",
  bad: "bg-rose-50 text-rose-800 ring-rose-200",
  accent: "bg-accent text-white ring-accent",
  info: "bg-white text-ink ring-ink/25",
};

export type BadgeVariant = keyof typeof variants;

type BadgeProps = ComponentProps<"span"> & { variant?: BadgeVariant };

export function Badge({ variant = "neutral", className = "", ...props }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
