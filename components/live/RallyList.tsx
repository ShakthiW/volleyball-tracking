"use client";

import { useState } from "react";
import { ReplayDialog } from "@/components/replay/ReplayDialog";
import type { MatchState, Rally } from "@/lib/engine/engine";
import type { Side } from "@/lib/engine/types";
import { describeTouch, REASON } from "./describe";

export function RallyList({ state, names, colors }: { state: MatchState; names: Record<Side, string>; colors: Record<Side, string> }) {
  const [open, setOpen] = useState<Rally | null>(null);
  const sets = [...state.sets].reverse();
  if (!state.sets.some((s) => s.rallies.length)) return <p className="p-6 text-center text-[#cfdcff]">Finished rallies show up here.</p>;
  return (
    <div className="h-full overflow-y-auto px-3 py-3">
      {sets.map((set) => (
        <section key={set.n} className="mb-5">
          <h3 className="mb-2 font-display text-2xl font-bold">Set {set.n} · {set.score.home}–{set.score.away}</h3>
          <ol className="space-y-2">
            {[...set.rallies].reverse().map((r) => {
              const after = { ...r.scoreBefore, [r.winner!]: r.scoreBefore[r.winner!] + 1 };
              return (
                <li key={r.index} className="rounded-lg bg-white/5 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-lg font-bold tabular-nums">{after.home}–{after.away}</span>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-semibold">
                        <span className={r.winner === "home" ? "text-ball" : "text-[#ffb3bd]"}>{names[r.winner!]}</span> · {REASON[r.reason ?? "other"]}
                      </span>
                      {r.touches.length > 0 && (
                        <button onClick={() => setOpen(r)} className="min-h-10 shrink-0 rounded-lg bg-white/10 px-3 text-sm font-bold text-ball active:bg-white/20" aria-label={`Replay rally at ${after.home}–${after.away} in 3D`}>
                          3D
                        </button>
                      )}
                    </span>
                  </div>
                  {r.touches.length > 0 && <p className="mt-1 text-xs leading-relaxed text-[#cfdcff]">{r.touches.map(describeTouch).join(" · ")}</p>}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {open && <ReplayDialog state={state} rally={open} names={names} colors={colors} onClose={() => setOpen(null)} />}
    </div>
  );
}
