import { Suspense } from "react";
import { TeamList } from "@/components/teams/TeamList";
import { PageTitle, Skeleton } from "@/components/ui";
import { canEdit, requireScope } from "@/lib/auth";
import { listTeams } from "@/lib/data";

export const metadata = { title: "Teams" };

export default function TeamsPage() {
  return (
    <>
      <PageTitle>Teams</PageTitle>
      <Suspense fallback={<Skeleton />}>
        <Teams />
      </Suspense>
    </>
  );
}

async function Teams() {
  const [teams, scope] = await Promise.all([listTeams(), requireScope()]);
  return (
    <TeamList
      canEdit={canEdit(scope)}
      teams={teams.map((t) => ({ id: t.id, name: t.name, shortName: t.shortName, color: t.color, isOwn: t.isOwn, jerseys: t.players.map((p) => p.jersey) }))}
    />
  );
}
