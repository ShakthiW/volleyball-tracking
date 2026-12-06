"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { savedMatches, type SavedMatch } from "@/components/live/localLog";

/** Matches this phone can open offline: kept in storage, and with a saved copy of their page. */
export function SavedMatchList() {
  const [list, setList] = useState<SavedMatch[] | null>(null);
  useEffect(() => {
    (async () => {
      const all = savedMatches();
      const ok = await Promise.all(all.map(async (m) => !!(await caches?.match(`/matches/${m.id}`).catch(() => undefined))));
      setList(all.filter((_, i) => ok[i]));
    })();
  }, []);
  if (!list?.length) return null;
  return (
    <>
      <h2 className="mb-2 mt-6 font-display text-2xl font-bold">On this phone</h2>
      <ul className="space-y-2">
        {list.map((m) => (
          // a full page load, so the service worker answers it from its copy
          <li key={m.id}>
            <a href={`/matches/${m.id}`} className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-surface px-4 font-semibold">
              <span className="truncate">{m.home} <span className="text-muted">vs</span> {m.away}</span>
              <Icon name="next" className="text-muted" />
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
