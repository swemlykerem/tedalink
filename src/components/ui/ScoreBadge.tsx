import { Badge } from "./Badge";

export function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) {
    const reason = "Puan için yeterli veri yok";
    return (
      <Badge title={reason} aria-label={reason}>
        —
      </Badge>
    );
  }

  const variant = score >= 85 ? "good" : score >= 70 ? "warn" : "bad";
  return (
    <Badge variant={variant} className="tabular-nums">
      {score.toLocaleString("tr-TR")}
    </Badge>
  );
}
