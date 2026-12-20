import type { ComponentProps } from "react";
import { Spinner } from "./Spinner";

const variants = {
  primary: "bg-ink text-white hover:bg-black",
  accent: "bg-accent text-white hover:bg-accent-dark",
  secondary: "border border-ink bg-white text-ink hover:bg-paper",
  ghost: "text-ink hover:bg-paper",
};

const sizes = {
  sm: "min-h-8 px-3 py-1.5 text-xs",
  md: "min-h-10 px-4 py-2 text-sm",
  lg: "min-h-12 px-6 py-3 text-sm tracking-[0.08em] uppercase",
};

type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  type = "button",
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg font-semibold transition-[color,background-color,border-color,scale] duration-150 ease-out motion-safe:enabled:active:scale-96 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

/** Link styles matching the buttons, for next/link. */
export const buttonClass = (variant: keyof typeof variants = "primary", size: keyof typeof sizes = "md") =>
  `inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-[color,background-color,border-color,scale] duration-150 ease-out motion-safe:active:scale-96 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${variants[variant]} ${sizes[size]}`;
