"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { appendEvents } from "@/app/actions";
import { replay, undoInputs, type MatchState } from "@/lib/engine/engine";
import { makeBatch, type EventInput, type MatchEvent, type MatchSetup } from "@/lib/engine/types";
import { writeLocal } from "./localLog";

export type SyncState = "saved" | "saving" | "offline" | "error" | "stale";

/**
 * The match event log on the phone. Every entry is written to local storage at once and sent to the
 * server in the background, so a dropped gym connection never loses a rally.
 */
export function useMatchLog(matchId: string, setup: MatchSetup, initialEvents: MatchEvent[], savedCount: number) {
  const [events, setEvents] = useState<MatchEvent[]>(initialEvents);
  const saved = useRef(savedCount);
  const [sync, setSync] = useState<SyncState>(initialEvents.length > savedCount ? "saving" : "saved");
  const flushing = useRef(false);
  /** set when the server holds newer entries than this copy: saving stops until the match is reloaded */
  const stale = useRef(false);
  const [unsaved, setUnsaved] = useState(0);
  const latest = useRef(events);

  const state: MatchState = useMemo(() => replay(setup, events), [setup, events]);

  const flush = useCallback(async () => {
    if (flushing.current || stale.current) return;
    flushing.current = true;
    try {
      while (saved.current < latest.current.length) {
        if (!navigator.onLine) {
          setSync("offline");
          return;
        }
        setSync("saving");
        const all = latest.current;
        const from = saved.current;
        const batch = all.slice(from, from + 400);
        const s = replay(setup, all);
        const summary = {
          setsWon: s.setsWon,
          sets: s.sets.filter((x) => x.winner).map((x) => [x.score.home, x.score.away] as [number, number]),
        };
        const r = await appendEvents(matchId, from, batch, summary, s.finished);
        if (!r.ok) {
          if (r.code === "stale") {
            stale.current = true;
            setUnsaved(all.length - from);
          }
          setSync(r.code === "stale" ? "stale" : "error");
          return;
        }
        saved.current = from + batch.length;
      }
      setSync("saved");
    } catch {
      setSync(navigator.onLine ? "error" : "offline");
    } finally {
      flushing.current = false;
    }
  }, [matchId, setup]);

  // send anything left over from last time, and retry every few seconds while anything is unsaved
  useEffect(() => {
    const t = setInterval(() => {
      if (saved.current < latest.current.length) flush();
    }, 3000);
    const online = () => flush();
    window.addEventListener("online", online);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", online);
    };
  }, [flush]);

  const push = useCallback(
    (inputs: EventInput[]) => {
      if (!inputs.length) return;
      const next = latest.current.concat(makeBatch(inputs));
      latest.current = next;
      setEvents(next);
      writeLocal(matchId, next);
      if ("vibrate" in navigator) navigator.vibrate?.(12);
      flush();
    },
    [flush, matchId],
  );

  const undo = useCallback(() => push(undoInputs(latest.current)), [push]);
  const canUndo = useMemo(() => undoInputs(events).length > 0, [events]);

  return { events, state, push, undo, canUndo, sync, unsaved };
}

/** Keep the phone screen on during a match where the browser allows it. */
export function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const get = async () => {
      try {
        if (document.visibilityState === "visible") lock = (await nav.wakeLock?.request("screen")) ?? null;
      } catch {
        // not allowed: the screen just follows the phone's normal timeout
      }
    };
    get();
    document.addEventListener("visibilitychange", get);
    return () => {
      document.removeEventListener("visibilitychange", get);
      lock?.release().catch(() => {});
    };
  }, []);
}
