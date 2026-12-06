"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { deleteMatch } from "@/app/actions";
import { ActionSheet, ConfirmSheet } from "@/components/sheet";
import { toast } from "@/components/Toaster";
import { Chips, EmptyState, IconButton, LinkButton } from "@/components/ui";
import { useDateFormat } from "@/components/useHydrated";
import type { MatchSetup } from "@/lib/engine/types";

export type MatchRow = {
  id: string;
  setup: MatchSetup;
  status: "live" | "finished";
  summary: { setsWon: { home: number; away: number }; sets: [number, number][] } | null;
  playedAt: Date;
  venue: string | null;
  homeColor: string | null;
  awayColor: string | null;
};

type Filter = "all" | "live" | "finished";

export function MatchList({ matches, canEdit }: { matches: MatchRow[]; canEdit: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [menuFor, setMenuFor] = useState<MatchRow | null>(null);
  const [confirm, setConfirm] = useState<MatchRow | null>(null);
  const [pending, start] = useTransition();
  const fmt = useDateFormat();
  // the card leaves at once; if the server refuses, it comes back
  const [list, remove] = useOptimistic(matches, (cur: MatchRow[], id: string) => cur.filter((m) => m.id !== id));

  if (!list.length)
    return (
      <EmptyState
        title="No matches yet"
        action={canEdit ? <LinkButton href="/teams" variant="primary" icon="users">Set up teams</LinkButton> : undefined}
      >
        {canEdit ? "Add the two teams under Teams, then start a match to scout it live." : "Matches scouted in this club will show up here."}
      </EmptyState>
    );

  const live = list.filter((m) => m.status === "live").length;
  const shown = list.filter((m) => filter === "all" || m.status === filter);
  const title = (m: MatchRow) => `${m.setup.home.name} vs ${m.setup.away.name}`;

  const doDelete = (m: MatchRow) =>
    start(async () => {
      remove(m.id);
      const r = await deleteMatch(m.id);
      setConfirm(null);
      if (r.ok) toast("Match deleted");
      else toast(r.error, "error");
    });

  return (
    <>
      {list.length > 2 && (
        <div className="mb-3">
          <Chips
            label="Show matches"
            value={filter}
            onChange={setFilter}
            options={[
              ["all", `All ${list.length}`],
              ["live", `Live ${live}`],
              ["finished", `Finished ${list.length - live}`],
            ]}
          />
        </div>
      )}
      {!shown.length && <p className="py-6 text-center text-muted">No {filter} matches.</p>}
      <ul className="space-y-3">
        {shown.map((m) => (
          <li key={m.id}>
            <MatchCard m={m} when={dateLine(m, fmt)} onMenu={() => setMenuFor(m)} />
          </li>
        ))}
      </ul>

      {menuFor && (
        <ActionSheet
          title={title(menuFor)}
          description={dateLine(menuFor, fmt)}
          onClose={() => setMenuFor(null)}
          actions={[
            { label: menuFor.status === "live" && canEdit ? "Continue scouting" : "Open match", icon: "court", href: `/matches/${menuFor.id}` },
            { label: "Step through rallies", icon: "steps", href: `/matches/${menuFor.id}/review`, hint: "Point by point, touch by touch" },
            { label: "Download every touch (CSV)", icon: "download", href: `/export/match/${menuFor.id}`, download: true },
            ...(canEdit
              ? [{ label: "Delete match", icon: "trash" as const, danger: true, onSelect: () => { setConfirm(menuFor); setMenuFor(null); } }]
              : []),
          ]}
        />
      )}
      {confirm && (
        <ConfirmSheet title="Delete this match?" confirm="Delete" pending={pending} onClose={() => setConfirm(null)} onConfirm={() => doDelete(confirm)}>
          <p>
            <strong className="text-ink">{title(confirm)}</strong> and every rally recorded in it will be deleted for everyone in this club. Scouting
            reports will no longer include it. This cannot be undone.
          </p>
        </ConfirmSheet>
      )}
    </>
  );
}

type Fmt = ReturnType<typeof useDateFormat>;
const dateLine = (m: MatchRow, fmt: Fmt) => `${fmt(m.playedAt, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}${m.venue ? ` · ${m.venue}` : ""}`;

function MatchCard({ m, when, onMenu }: { m: MatchRow; when: string; onMenu: () => void }) {
  const sw = m.summary?.setsWon ?? { home: 0, away: 0 };
  const live = m.status === "live";
  const sets = m.summary?.sets ?? [];
  const homeWon = !live && sw.home > sw.away;
  const awayWon = !live && sw.away > sw.home;
  return (
    <div className="relative flex items-stretch rounded-xl border border-line bg-surface transition-colors duration-150 has-[a:active]:bg-bg">
      <Link href={`/matches/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-l-xl p-4 pr-1" aria-label={`${m.setup.home.name} ${sw.home}, ${m.setup.away.name} ${sw.away}, ${live ? "live" : "final"}. ${when}`}>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-muted">
            {live ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-opp/12 px-2 py-0.5 font-bold text-opp">
                <span className="h-1.5 w-1.5 rounded-full bg-opp" aria-hidden="true" /> LIVE
              </span>
            ) : (
              <span className="rounded-full bg-line/70 px-2 py-0.5 font-bold">FINAL</span>
            )}
            <span className="truncate">{when}</span>
          </div>
          <TeamLine name={m.setup.home.name} color={m.homeColor} sets={sw.home} won={homeWon} lost={awayWon} />
          <TeamLine name={m.setup.away.name} color={m.awayColor} sets={sw.away} won={awayWon} lost={homeWon} />
          {sets.length > 0 && <p className="mt-1 truncate text-xs tabular-nums text-muted">{sets.map(([a, b]) => `${a}–${b}`).join("  ")}</p>}
        </div>
      </Link>
      <div className="flex items-start p-1.5">
        <IconButton icon="more" label={`Options for ${m.setup.home.name} vs ${m.setup.away.name}`} onClick={onMenu} />
      </div>
    </div>
  );
}

function TeamLine({ name, color, sets, won, lost }: { name: string; color: string | null; sets: number; won: boolean; lost: boolean }) {
  // the winner reads strongest; the loser steps back, so the result shows without any extra mark
  return (
    <p className={`flex items-center gap-2 ${lost ? "text-muted" : ""}`}>
      <span className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white dark:ring-white/30" style={{ background: color ?? "#8a94a6" }} aria-hidden="true" />
      <span className={`min-w-0 flex-1 truncate font-display text-xl ${won ? "font-extrabold" : "font-bold"}`}>{name}</span>
      <span className={`w-6 text-right font-display text-2xl tabular-nums ${won ? "font-extrabold" : "font-bold"}`}>{sets}</span>
    </p>
  );
}
