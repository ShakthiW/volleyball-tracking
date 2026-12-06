import { Suspense } from "react";
import { LiveMatchLoader, MatchLoading } from "@/components/live/LiveMatchLoader";
import { MatchViewer } from "@/components/live/MatchViewer";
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
  let home = m.homeColor ?? "#0d1b33";
  let away = m.awayColor ?? "#d7263d";
  if (home.toLowerCase() === away.toLowerCase()) away = home.toLowerCase() === "#d7263d" ? "#0d1b33" : "#d7263d";
  if (home.toLowerCase() === "#1c4fa3") home = "#0d1b33"; // free-zone blue would hide the tokens
  if (away.toLowerCase() === "#1c4fa3") away = "#d7263d";
  if (!m.canEdit) return <MatchViewer matchId={m.id} setup={m.setup} colors={{ home, away }} live={m.status === "live"} />;
  return <LiveMatchLoader matchId={m.id} setup={m.setup} colors={{ home, away }} eventCount={m.eventCount} lastEventId={m.lastEventId} />;
}
