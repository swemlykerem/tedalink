"use client";

import {
  Area, Bar, CartesianGrid, ComposedChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { OverviewResponse } from "@/lib/api-types";
import { formatPercent } from "@/lib/format";
import { monthlyPoints } from "./overview";

const messages = {
  rate: "Zamanında teslim",
  count: "Teslimat sayısı",
  empty: "Henüz tamamlanan teslimat yok.",
};

type ChartProps = {
  months: OverviewResponse["onTimeTrend"];
  showCounts?: boolean;
};

type TipProps = {
  active?: boolean;
  label?: string;
  payload?: Array<{ name?: string; value?: number | string | null; color?: string }>;
};

function ChartTip({ active, label, payload }: TipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-40 rounded-lg border border-line bg-white px-3 py-2 text-xs text-ink">
      <p className="mb-1 font-semibold">{label}</p>
      {payload.map(({ name, value, color }) => (
        <p key={name} className="flex items-center justify-between gap-4 tabular-nums">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="size-2 rounded-full" style={{ background: color }} />{name}
          </span>
          {value === null || value === undefined ? "—"
            : name === messages.rate ? formatPercent(Number(value) / 100) : Number(value).toLocaleString("tr-TR")}
        </p>
      ))}
    </div>
  );
}

export function MonthlyChart({ months, showCounts = false }: ChartProps) {
  const data = monthlyPoints(months);
  if (!data.some((point) => point.percent !== null || (showCounts && point.deliveries > 0))) {
    return <p className="text-sm text-muted">{messages.empty}</p>;
  }

  return (
    <div className="h-64 min-w-0 text-xs text-muted">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="rate-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--color-line)" strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="month" tickLine={false} axisLine={false} minTickGap={12} tickMargin={8} />
          <YAxis
            yAxisId="rate"
            orientation={showCounts ? "right" : "left"}
            width={46}
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={(n) => `%${n}`}
            tickLine={false}
            axisLine={false}
          />
          {showCounts && (
            <YAxis yAxisId="count" allowDecimals={false} width={32} tickLine={false} axisLine={false} />
          )}
          <Tooltip content={<ChartTip />} cursor={{ fill: "#f7f6f4" }} />
          {showCounts && <Legend iconType="circle" iconSize={8} wrapperStyle={{ paddingTop: 10 }} />}
          {showCounts && (
            <Bar
              yAxisId="count" dataKey="deliveries" name={messages.count}
              fill="#e7e5e2" maxBarSize={28} radius={[6, 6, 6, 6]} isAnimationActive={false}
            />
          )}
          <Area
            yAxisId="rate" dataKey="percent" name={messages.rate} type="monotone" stroke="var(--color-accent)"
            strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="url(#rate-area)" connectNulls
            dot={{ r: 3, fill: "#fff", stroke: "var(--color-accent)", strokeWidth: 1.5 }}
            activeDot={{ r: 4.5, fill: "var(--color-accent)", stroke: "#fff", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
