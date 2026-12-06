"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useOffline } from "next/offline";
import { browser } from "react-dom";
import { loadEvents } from "@/app/actions";
import type { MatchEvent, MatchSetup, Side } from "@/lib/engine/types";
import { LiveMatch } from "./LiveMatch";
import { readLocal, rememberMatch, writeLocal } from "./localLog";

interface Props {
  matchId: string;
  setup: MatchSetup;
  colors: Record<Side, string>;
  /** how many events the server holds, and the id of the newest: enough to tell whether the phone's copy is current */
  eventCount: number;
  lastEventId: string | null;
}

type Plan = { events: MatchEvent[] } | { fetchFrom: number; local: MatchEvent[] | null };

/** Use the phone's copy when it already covers everything on the server; otherwise fetch only what is missing. */
function plan(local: MatchEvent[] | null, count: number, lastId: string | null): Plan {
  if (count === 0) return { events: local ?? [] };
  if (local && local.length >= count && local[count - 1]?.id === lastId) return { events: local };
  // fetch from the phone's last event: if the first one returned matches it, the phone's copy is a valid prefix
  if (local?.length && local.length < count) return { fetchFrom: local.length - 1, local };
  return { fetchFrom: 0, local: null };
}

export function LiveMatchLoader({ matchId, setup, colors, eventCount, lastEventId }: Props) {
  use(browser("The match log is kept in this phone's storage."));
  // decided once: later server re-renders (after a set ends) must not reload the log under the coach's fingers
  const [start] = useState(() => plan(readLocal(matchId), eventCount, lastEventId));
  const [events, setEvents] = useState<MatchEvent[] | null>("events" in start ? start.events : null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => rememberMatch(matchId, setup.home.name, setup.away.name), [matchId, setup]);

  useEffect(() => {
    if ("events" in start) return;
    let live = true;
    (async () => {
      try {
        let r = await loadEvents(matchId, start.fetchFrom);
        let all: MatchEvent[] | null = null;
        if (r.ok && start.local && start.fetchFrom > 0 && r.data[0]?.id === start.local.at(-1)?.id) all = start.local.concat(r.data.slice(1));
        else if (r.ok && start.fetchFrom > 0) r = await loadEvents(matchId, 0); // the phone's copy diverged: take the server's
        if (!all && r.ok) all = r.data;
        if (!live) return;
        if (!all) return setError(r.ok ? "Could not load the match." : r.error);
        writeLocal(matchId, all);
        setEvents(all);
      } catch {
        if (live) setError("No connection. Open this match again when you are back online.");
      }
    })();
    return () => {
      live = false;
    };
  }, [matchId, start]);

  if (error)
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-fzd p-6 text-center text-white">
        <p className="font-display text-2xl font-bold">{error}</p>
        <Link href="/" className="min-h-11 rounded-lg bg-white px-4 py-2.5 font-semibold text-navy">Back to matches</Link>
      </div>
    );
  if (!events) return <MatchLoading />;
  return <LiveMatch matchId={matchId} setup={setup} colors={colors} initialEvents={events} savedCount={Math.min(eventCount, events.length)} />;
}

export function MatchLoading() {
  const offline = useOffline();
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-2 bg-fzd p-6 text-center text-white">
      <p className="font-display text-2xl font-bold">{offline ? "Waiting for a connection…" : "Loading match…"}</p>
      {offline && <p className="text-[#cfdcff]">This phone does not have the newest rallies of this match yet. It loads as soon as you are back online.</p>}
    </div>
  );
}
