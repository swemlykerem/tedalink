"use client";

import { Badge, Card, ScoreBadge, ScoreBar } from "@/components/ui";
import type { SupplierScore } from "@/domain/types";
import type { SupplierListItem } from "@/lib/api-types";
import { scoreBars } from "./display";
import { confidence, hiddenReasons, messages as m, relations } from "./messages";

export function RelationBadge({ relation }: Pick<SupplierListItem, "relation">) {
  const { label, variant } = relations[relation];
  return <Badge variant={variant}>{label}</Badge>;
}

function MissingScore({ score }: { score: SupplierScore | null }) {
  return (
    <div className="space-y-1 text-sm text-muted">
      <Badge>{m.insufficient}</Badge>
      <p className="text-xs">{hiddenReasons[score?.hiddenReason ?? "no-deliveries"]}</p>
    </div>
  );
}

function DeliveryCount({ count }: { count: number }) {
  return <span className="text-xs whitespace-nowrap text-muted">{count.toLocaleString("tr-TR")} {m.deliveries}</span>;
}

export function ScoreCell({ score }: { score: SupplierScore | null }) {
  if (!score || score.score === null) return <MissingScore score={score} />;
  return (
    <div className="flex flex-col items-start gap-1">
      <ScoreBadge score={score.score} />
      {score.scope === "company" && <DeliveryCount count={score.deliveries} />}
    </div>
  );
}

export function ScoreCard({ title, score }: { title: string; score: SupplierScore | null }) {
  if (!score || score.score === null || !score.breakdown) {
    return <Card title={title}><MissingScore score={score} /></Card>;
  }
  return (
    <Card title={title} actions={<ScoreBadge score={score.score} />}>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <DeliveryCount count={score.deliveries} />
        <Badge variant={score.confidence === "low" ? "warn" : "info"}>
          {confidence[score.confidence]}
        </Badge>
      </div>
      <div className="space-y-4">
        {scoreBars(score.breakdown).map(({ label, value }) => (
          <ScoreBar key={label} label={label} value={value} />
        ))}
      </div>
    </Card>
  );
}
