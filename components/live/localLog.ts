import type { MatchEvent } from "@/lib/engine/types";

// Match logs kept on the phone: entries survive a dropped connection, and reopening a match does not have to
// download every rally again. Only the most recently opened matches are kept, so storage never fills up.

const KEEP = 8;
const INDEX = "courtside:recent";
const key = (id: string) => `courtside:match:${id}`;

function recent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(INDEX) ?? "[]") as string[];
  } catch {
    return [];
  }
}

export function readLocal(id: string): MatchEvent[] | null {
  try {
    const raw = localStorage.getItem(key(id));
    return raw ? (JSON.parse(raw) as MatchEvent[]) : null;
  } catch {
    return null;
  }
}

export function writeLocal(id: string, events: MatchEvent[]) {
  const ids = [id, ...recent().filter((x) => x !== id)];
  for (const old of ids.splice(KEEP)) localStorage.removeItem(key(old));
  const data = JSON.stringify(events);
  // when storage is full, drop the oldest other match and try again
  for (;;) {
    try {
      localStorage.setItem(key(id), data);
      localStorage.setItem(INDEX, JSON.stringify(ids));
      return;
    } catch {
      const old = ids.length > 1 ? ids.pop()! : null;
      if (!old) return; // nothing left to drop: the server copy still gets every event
      localStorage.removeItem(key(old));
    }
  }
}

const NAMES = "courtside:names";
export type SavedMatch = { id: string; home: string; away: string };

/** Remember which teams a match on this phone is between, for the offline page. */
export function rememberMatch(id: string, home: string, away: string) {
  try {
    const keep = new Set(recent());
    const all = { ...(JSON.parse(localStorage.getItem(NAMES) ?? "{}") as Record<string, [string, string]>), [id]: [home, away] };
    for (const k of Object.keys(all)) if (k !== id && !keep.has(k)) delete all[k];
    localStorage.setItem(NAMES, JSON.stringify(all));
  } catch {
    // storage full or blocked: the offline page just lists fewer matches
  }
}

/** Matches kept on this phone, most recently opened first. */
export function savedMatches(): SavedMatch[] {
  try {
    const names = JSON.parse(localStorage.getItem(NAMES) ?? "{}") as Record<string, [string, string]>;
    return recent()
      .filter((id) => names[id])
      .map((id) => ({ id, home: names[id][0], away: names[id][1] }));
  } catch {
    return [];
  }
}
