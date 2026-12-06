import { Suspense } from "react";
import { MatchList, type MatchRow } from "@/components/matches/MatchList";
import { EditOnly } from "@/components/staff/EditOnly";
import { LinkButton, PageTitle, Skeleton } from "@/components/ui";
import { canEdit, requireScope } from "@/lib/auth";
import { listMatches } from "@/lib/data";

export const metadata = { title: "Matches" };

export default function MatchesPage() {
  return (
    <>
      <PageTitle
        action={
          <EditOnly>
            <LinkButton href="/matches/new" variant="ball" icon="plus">New match</LinkButton>
          </EditOnly>
        }
      >
        Matches
      </PageTitle>
      <Suspense fallback={<Skeleton />}>
        <Matches />
      </Suspense>
    </>
  );
}

async function Matches() {
  const [matches, scope] = await Promise.all([listMatches(), requireScope()]);
  return <MatchList matches={matches as MatchRow[]} canEdit={canEdit(scope)} />;
}
