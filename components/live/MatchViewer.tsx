"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { loadEvents } from "@/app/actions";
import { useIsOffline } from "@/components/OfflineBanner";
import { replay } from "@/lib/engine/engine";
import type { MatchEvent, MatchSetup, Side } from "@/lib/engine/types";
import { RallyList } from "./RallyList";
import { StatsView } from "./StatsView";

const POLL_MS = 8000;

/**
 * The match for staff with view-only access: score, rallies and stats, no entry. While the match is live it fetches
 * new rallies every few seconds, so an assistant on the bench follows what the scorer records.
 */
export function MatchViewer({ matchId, setup, colors, live }: { matchId: string; setup: MatchSetup; colors: Record<Side, string>; live: boolean }) {
  const [events, setEvents] = useState<MatchEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"rallies" | "stats">("stats");
  const have = useRef<MatchEvent[]>([]);
  const state = useMemo(() => (events ? replay(setup, events) : null), [setup, events]);
  const finished = !live || !!state?.finished;
  // polling stops once the match is over
  const finishedRef = useRef(finished);
  useEffect(() => {
    finishedRef.current = finished;
  }, [finished]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const get = async () => {
      try {
        const cur = have.current;
        // fetch from our last event: if it comes back first, the new ones follow it; otherwise start again
        const r = await loadEvents(matchId, Math.max(0, cur.length - 1));
        if (!alive) return;
        if (!r.ok) return setError(r.error);
        let next = r.data;
        if (cur.length && r.data[0]?.id === cur.at(-1)!.id) next = cur.concat(r.data.slice(1));
        else if (cur.length) {
          const all = await loadEvents(matchId, 0);
          if (!alive || !all.ok) return;
          next = all.data;
        }
        if (next.length !== cur.length || next.at(-1)?.id !== cur.at(-1)?.id) {
          have.current = next;
          setEvents(next);
        } else if (!cur.length) setEvents(next);
        setError(null);
      } catch {
        if (alive && !have.current.length) setError("No connection. This match loads when you are back online.");
      }
      if (alive && !finishedRef.current) timer = setTimeout(get, POLL_MS);
    };
    get();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [matchId]);

  const offline = useIsOffline();
  const names = { home: setup.home.name, away: setup.away.name };
  const set = state?.sets.at(-1);
  return (
    <div className="fixed inset-0 flex flex-col bg-fzd text-white">
      <header className="flex items-center gap-1 bg-navy px-2 pb-2 pt-[max(8px,env(safe-area-inset-top))]">
        <Link href="/" aria-label="Back to matches" className="flex h-11 w-9 items-center justify-center text-2xl">‹</Link>
        <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <Score name={names.home} sets={state?.setsWon.home ?? 0} pts={set?.score.home ?? 0} align="right" />
          <span className="text-center text-xs font-semibold text-[#9fb0cc]">
            Set {set?.n ?? 1}
            <span className={`mt-1 block font-bold ${finished ? "" : "text-opp"}`}>{finished ? "Final" : "LIVE"}</span>
          </span>
          <Score name={names.away} sets={state?.setsWon.away ?? 0} pts={set?.score.away ?? 0} align="left" />
        </div>
        <a href={`/export/match/${matchId}`} download aria-label="Download every touch as CSV" className="flex h-11 w-11 items-center justify-center rounded-lg">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
        </a>
      </header>
      <p className="bg-ball/90 px-3 py-1 text-center text-xs font-bold text-navy">View only{offline ? " · offline, showing what was loaded" : finished ? "" : " · updates every few seconds"}</p>
      <div className="relative min-h-0 flex-1">
        {error && !state ? (
          <p className="p-6 text-center text-[#cfdcff]">{error}</p>
        ) : !state ? (
          <p className="p-6 text-center font-display text-2xl font-bold">Loading match…</p>
        ) : view === "rallies" ? (
          <RallyList state={state} names={names} colors={colors} />
        ) : (
          <StatsView state={state} names={names} colors={colors} />
        )}
      </div>
      <nav className="grid grid-cols-2 border-t border-white/10 bg-navy pb-[env(safe-area-inset-bottom)]" aria-label="Match views">
        {(["stats", "rallies"] as const).map((v) => (
          <button key={v} aria-current={view === v ? "page" : undefined} onClick={() => setView(v)} className={`min-h-12 text-sm font-bold ${view === v ? "text-ball" : "text-[#9fb0cc]"}`}>
            {v === "stats" ? "Stats" : "Rallies"}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Score({ name, sets, pts, align }: { name: string; sets: number; pts: number; align: "left" | "right" }) {
  return (
    <div className={`flex min-w-0 items-center gap-2 ${align === "right" ? "flex-row-reverse text-right" : ""}`}>
      <span className="font-display text-4xl font-extrabold tabular-nums leading-none">{pts}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{name}</span>
        <span className="text-xs text-[#9fb0cc]">sets {sets}</span>
      </span>
    </div>
  );
}
