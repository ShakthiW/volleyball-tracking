import Link from "next/link";
import { Suspense } from "react";
import { NewTeamForm } from "@/components/TeamForms";
import { EditOnly } from "@/components/staff/EditOnly";
import { PageTitle, Skeleton } from "@/components/ui";
import { listTeams } from "@/lib/data";

export const metadata = { title: "Teams" };

export default function TeamsPage() {
  return (
    <>
      <PageTitle>Teams</PageTitle>
      <EditOnly>
        <NewTeamForm />
      </EditOnly>
      <Suspense fallback={<Skeleton />}>
        <TeamList />
      </Suspense>
    </>
  );
}

async function TeamList() {
  const teams = await listTeams();
  if (!teams.length) return <p className="mt-6 text-center text-muted">Add your own team and the teams you play against. Each one keeps its roster and history.</p>;
  return (
    <ul className="mt-5 space-y-3">
      {teams.map((t) => (
        <li key={t.id}>
          <Link href={`/teams/${t.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4 active:bg-bg">
            <span className="h-10 w-10 shrink-0 rounded-full border-2 border-white shadow" style={{ background: t.color }} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-xl font-bold">{t.name}{t.isOwn && <span className="ml-2 rounded bg-ball px-1.5 py-0.5 align-middle font-sans text-xs font-bold text-navy">My team</span>}</span>
              <span className="block truncate text-sm text-muted">
                {t.players.length ? `${t.players.length} players · ${t.players.map((p) => `#${p.jersey}`).join(" ")}` : "No players yet"}
              </span>
            </span>
            <span aria-hidden="true" className="text-muted">›</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
