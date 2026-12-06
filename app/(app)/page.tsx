import Link from "next/link";
import { Suspense } from "react";
import { EditOnly } from "@/components/staff/EditOnly";
import { PageTitle, Skeleton } from "@/components/ui";
import { listMatches } from "@/lib/data";

export const metadata = { title: "Matches" };

export default function MatchesPage() {
  return (
    <>
      <PageTitle
        action={
          <EditOnly>
            <Link href="/matches/new" className="flex min-h-11 items-center rounded-lg bg-ball px-4 font-bold text-navy">
              New match
            </Link>
          </EditOnly>
        }
      >
        Matches
      </PageTitle>
      <Suspense fallback={<Skeleton />}>
        <MatchList />
      </Suspense>
    </>
  );
}

async function MatchList() {
  const matches = await listMatches();
  if (!matches.length)
    return (
      <div className="rounded-xl border border-dashed border-line p-6 text-center">
        <p className="font-display text-2xl font-bold">No matches yet</p>
        <p className="mt-1 text-muted">Add the two teams under Teams, then start a match to scout it live.</p>
        <Link href="/teams" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-fz px-4 font-semibold text-white">Go to Teams</Link>
      </div>
    );
  return (
    <ul className="space-y-3">
      {matches.map((m) => {
        const sw = m.summary?.setsWon ?? { home: 0, away: 0 };
        return (
          <li key={m.id}>
            <Link href={`/matches/${m.id}`} className="block rounded-xl border border-line bg-surface p-4 active:bg-bg">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-display text-xl font-bold">{m.setup.home.name} <span className="text-muted">vs</span> {m.setup.away.name}</p>
                  <p className="text-sm text-muted">
                    {m.playedAt.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                    {m.venue ? ` · ${m.venue}` : ""}
                    {m.summary?.sets.length ? ` · ${m.summary.sets.map(([a, b]) => `${a}–${b}`).join(", ")}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="whitespace-nowrap font-display text-3xl font-extrabold tabular-nums">{sw.home}–{sw.away}</p>
                  <p className={`text-xs font-bold ${m.status === "live" ? "text-opp" : "text-muted"}`}>{m.status === "live" ? "LIVE" : "Final"}</p>
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
