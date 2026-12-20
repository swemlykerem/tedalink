import type { ReactNode } from "react";

const trends = {
  good: "text-emerald-700",
  bad: "text-rose-700",
  neutral: "text-muted",
};

type StatProps = {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  trend?: keyof typeof trends;
  /** Recent values, oldest first, drawn as a small line; nulls are skipped. */
  spark?: (number | null)[];
};

/** Points for a 100 × 28 sparkline; null when fewer than two values exist. */
export function sparkPath(values: (number | null)[]): { line: string; area: string; last: { x: number; y: number } } | null {
  const known = values.flatMap((value, i) => (value === null ? [] : [[i, value] as const]));
  if (known.length < 2) return null;
  const min = Math.min(...known.map(([, v]) => v));
  const max = Math.max(...known.map(([, v]) => v));
  const span = max - min || 1;
  const width = Math.max(values.length - 1, 1);
  const points = known.map(([i, v]) => ({ x: (i / width) * 100, y: 26 - ((v - min) / span) * 24 }));
  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const tangent = points.map((_, i) => i === 0 ? slopes[0] : i === points.length - 1 ? slopes[i - 1] :
    slopes[i - 1] * slopes[i] <= 0 ? 0 : 2 / (1 / slopes[i - 1] + 1 / slopes[i]));
  const fmt = (n: number) => n.toFixed(1);
  const segments = points.slice(1).map((p, i) => {
    const prev = points[i], dx = p.x - prev.x;
    return `C ${fmt(prev.x + dx / 3)},${fmt(prev.y + tangent[i] * dx / 3)} ${fmt(p.x - dx / 3)},${fmt(p.y - tangent[i + 1] * dx / 3)} ${fmt(p.x)},${fmt(p.y)}`;
  });
  const first = points[0], lastPoint = points[points.length - 1];
  const line = `M ${fmt(first.x)},${fmt(first.y)} ${segments.join(" ")}`;
  return { line, area: `${line} L ${fmt(lastPoint.x)},28 L ${fmt(first.x)},28 Z`, last: lastPoint };
}

export function Stat({ label, value, hint, trend = "neutral", spark }: StatProps) {
  const path = spark ? sparkPath(spark) : null;
  return (
    <div className="min-w-0 rounded-xl border border-line bg-white p-5">
      <dl>
        <dt className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">{label}</dt>
        <dd className="mt-2 flex items-end justify-between gap-3">
          <span className="text-[28px] leading-none font-light tracking-tight text-ink tabular-nums">{value}</span>
          {path && (
            <svg aria-hidden viewBox="0 0 100 28" preserveAspectRatio="none" className="h-8 w-24 shrink-0 overflow-visible text-accent">
              <defs><linearGradient id="stat-spark-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".1" /><stop offset="100%" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
              <path d={path.area} fill="url(#stat-spark-fill)" />
              <path d={path.line} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <circle cx={path.last.x} cy={path.last.y} r="1.8" fill="currentColor" />
            </svg>
          )}
        </dd>
      </dl>
      {hint && <div className={`mt-2 text-sm ${trends[trend]}`}>{hint}</div>}
    </div>
  );
}
