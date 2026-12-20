"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { messages as m } from "@/features/portal/messages";
import { PortalContent } from "@/features/portal/PortalContent";
import { Score, ScoreBasis } from "@/features/portal/Score";

export default function ScorePage() {
  return (
    <SessionPage>
      <PortalContent title={m.score}>
        {({ networkScore, scoreBasis }, { reload }) => (
          <div className="space-y-8">
            <Score score={networkScore} />
            <ScoreBasis scoreBasis={scoreBasis} deliveries={networkScore.deliveries} reload={reload} />
          </div>
        )}
      </PortalContent>
    </SessionPage>
  );
}
