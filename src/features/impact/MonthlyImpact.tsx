"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Impact } from "@/domain/impact";
import { formatDate, formatTry } from "@/lib/format";
import { messages as m } from "./messages";

const compact = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 });

export function MonthlyImpact({ monthly }: Pick<Impact, "monthly">) {
  const points = monthly.map(({ month, avoidedTry }) => ({
    label: formatDate(month + "-01").slice(2), avoidedTry,
  }));
  return (
    <div className="min-w-0">
      <h2 className="mb-4 text-xs font-semibold tracking-[0.1em] uppercase">{m.monthly}</h2>
      <ul className="sr-only">
        {points.map(point => <li key={point.label}>{point.label} · {formatTry(point.avoidedTry)}</li>)}
      </ul>
      <div className="h-44 text-xs text-muted" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ left: 0, top: 8, right: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="2 4" />
            <XAxis dataKey="label" tickFormatter={label => label.slice(0, 3)}
              axisLine={false} tickLine={false} interval={0} tickMargin={8} />
            <YAxis width={54} tickFormatter={n => compact.format(n)}
              axisLine={false} tickLine={false} tickCount={4} allowDecimals={false} />
            <Tooltip cursor={{ fill: "var(--color-paper)" }} content={({ active, label, payload }) =>
              active && payload?.length ? (
                <div className="rounded-lg border border-line bg-white px-3 py-2 text-ink">
                  <p className="text-muted">{label}</p>
                  <p className="mt-1 font-medium tabular-nums">{formatTry(Number(payload[0].value))}</p>
                </div>
              ) : null} />
            <Bar dataKey="avoidedTry" fill="var(--color-accent)" maxBarSize={40}
              radius={[6, 6, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
