import Link from "next/link";
import { Suspense } from "react";
import { RosterEditor } from "@/components/TeamForms";
import { Icon } from "@/components/icons";
import { BackLink, Skeleton } from "@/components/ui";
import { canEdit, requireScope } from "@/lib/auth";
import { getTeam } from "@/lib/data";

export default function TeamPage({ params }: PageProps<"/teams/[id]">) {
  return (
    <>
      <BackLink href="/teams">Teams</BackLink>
      <Suspense fallback={<Skeleton rows={5} />}>
        <Team params={params} />
      </Suspense>
    </>
  );
}

async function Team({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [t, scope] = await Promise.all([getTeam(id), requireScope()]);
  if (!canEdit(scope)) return <ReadOnlyTeam t={t} />;
  return (
    <>
      <RosterEditor
      team={{ id: t.id, name: t.name, shortName: t.shortName, color: t.color, isOwn: t.isOwn }}
      players={t.players.map((p) => ({ id: p.id, jersey: p.jersey, name: p.name, position: p.position }))}
      >
        <ReportLink id={t.id} own={t.isOwn} />
      </RosterEditor>
    </>
  );
}

function ReadOnlyTeam({ t }: { t: Awaited<ReturnType<typeof getTeam>> }) {
  return (
    <>
      <div className="mb-3 flex items-center gap-3">
        <span className="h-10 w-10 shrink-0 rounded-full border-2 border-white shadow" style={{ background: t.color }} aria-hidden="true" />
        <h1 className="font-display text-[34px] font-extrabold leading-none tracking-tight">{t.name}</h1>
      </div>
      <ReportLink id={t.id} own={t.isOwn} />
      <h2 className="mb-2 font-display text-2xl font-bold">Roster</h2>
      {t.players.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {t.players.map((p) => (
            <li key={p.id} className="flex min-h-12 items-center gap-3 px-4">
              <span className="w-10 font-display text-2xl font-bold tabular-nums">{p.jersey}</span>
              <span className="min-w-0 flex-1 truncate">{p.name ?? "–"}</span>
              <span className="text-sm text-muted">{p.position ?? ""}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">No players yet.</p>
      )}
    </>
  );
}

function ReportLink({ id, own }: { id: string; own: boolean }) {
  return (
    <Link href={`/teams/${id}/report`} className="mb-4 flex min-h-14 items-center gap-3 rounded-xl bg-navy px-4 font-semibold text-white transition-colors duration-150 active:bg-navy/85 dark:bg-white/10">
      <Icon name="report" size={22} className="text-ball" />
      <span className="flex-1">
        {own ? "Season report" : "Scouting report"}
        <span className="block text-xs font-normal text-[#cfdcff]">Tendencies, rotations, setter and shot charts</span>
      </span>
      <Icon name="next" />
    </Link>
  );
}
