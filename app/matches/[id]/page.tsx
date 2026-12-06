import { Suspense } from "react";
import { LiveMatchLoader, MatchLoading } from "@/components/live/LiveMatchLoader";
import { MatchViewer } from "@/components/live/MatchViewer";
import { matchColors } from "@/lib/match-colors";
import { getMatch } from "@/lib/data";

export const metadata = { title: "Live match" };

export default function MatchPage({ params }: PageProps<"/matches/[id]">) {
  return (
    <Suspense fallback={<MatchLoading />}>
      <Match params={params} />
    </Suspense>
  );
}

async function Match({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await getMatch(id);
  const { home, away } = matchColors(m.homeColor, m.awayColor);
  if (!m.canEdit) return <MatchViewer matchId={m.id} setup={m.setup} colors={{ home, away }} live={m.status === "live"} />;
  return <LiveMatchLoader matchId={m.id} setup={m.setup} colors={{ home, away }} eventCount={m.eventCount} lastEventId={m.lastEventId} />;
}
