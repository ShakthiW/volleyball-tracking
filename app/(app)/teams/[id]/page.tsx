import Link from "next/link";
import { Suspense } from "react";
import { RosterEditor } from "@/components/TeamForms";
import { Skeleton } from "@/components/ui";
import { getTeam } from "@/lib/data";

export default function TeamPage({ params }: PageProps<"/teams/[id]">) {
  return (
    <>
      <Link href="/teams" className="mb-3 inline-flex min-h-11 items-center font-semibold text-fz">‹ Teams</Link>
      <Suspense fallback={<Skeleton rows={5} />}>
        <Team params={params} />
      </Suspense>
    </>
  );
}

async function Team({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTeam(id);
  return (
    <>
      <Link href={`/teams/${t.id}/report`} className="mb-4 flex min-h-12 items-center justify-between rounded-xl bg-navy px-4 font-semibold text-white active:opacity-90">
        <span>{t.isOwn ? "Season report" : "Scouting report"}</span>
        <span aria-hidden="true">›</span>
      </Link>
      <RosterEditor
      team={{ id: t.id, name: t.name, shortName: t.shortName, color: t.color, isOwn: t.isOwn }}
      players={t.players.map((p) => ({ id: p.id, jersey: p.jersey, name: p.name, position: p.position }))}
      />
    </>
  );
}
