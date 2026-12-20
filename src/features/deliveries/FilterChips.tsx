"use client";

import { Chip } from "@/components/ui";

type Props<K extends string> = {
  label: string;
  labels: Record<K, string>;
  counts?: Record<K, number>;
  value: K;
  onChange: (value: K) => void;
};

export function FilterChips<K extends string>({ label, labels, counts, value, onChange }: Props<K>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {(Object.keys(labels) as K[]).map((key) => (
        <Chip
          key={key}
          active={key === value}
          onClick={() => onChange(key)}
        >
          {labels[key]}
          {counts && <span className="tabular-nums">{counts[key].toLocaleString("tr-TR")}</span>}
        </Chip>
      ))}
    </div>
  );
}
