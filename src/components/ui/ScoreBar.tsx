"use client";

import { useEffect, useState } from "react";
import { formatPercent } from "@/lib/format";

type ScoreBarProps = { label: string; value: number };

/** A labelled score: the native progress element for assistive tech, a drawn bar that fills once. */
export function ScoreBar({ label, value }: ScoreBarProps) {
  const percent = formatPercent(value);
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <span>{label}</span>
        <span className="font-semibold text-ink tabular-nums">{percent}</span>
      </div>
      <progress aria-label={label} aria-valuetext={percent} value={value} max={1} className="sr-only" />
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-line">
        <div
          className="h-full origin-left rounded-full bg-ink transition-[scale] duration-700 ease-[cubic-bezier(0.2,0,0,1)]"
          style={{ width: `${Math.min(Math.max(value, 0), 1) * 100}%`, scale: filled ? "1 1" : "0 1" }}
        />
      </div>
    </div>
  );
}
