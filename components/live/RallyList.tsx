"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { ReplayDialog } from "@/components/replay/ReplayDialog";
import type { MatchState, Rally } from "@/lib/engine/engine";
import type { Side } from "@/lib/engine/types";
import { lift } from "@/lib/chart-colors";
import { describeTouch, REASON } from "./describe";

export function RallyList({ matchId, state, names, colors }: { matchId: string; state: MatchState; names: Record<Side, string>; colors: Record<Side, string> }) {
  const [open, setOpen] = useState<Rally | null>(null);
  const sets = [...state.sets].reverse();
  if (!state.sets.some((s) => s.rallies.length)) return <p className="p-6 text-center text-[#cfdcff]">Finished rallies show up here.</p>;
  return (
    <div className="h-full overflow-y-auto px-3 py-3">
      <Link href={`/matches/${matchId}/review`} className="mb-4 flex min-h-12 items-center gap-3 rounded-xl bg-ball px-4 font-bold text-navy active:bg-ball/85">
        <Icon name="steps" size={22} />
        <span className="flex-1">Step through the match</span>
        <span className="text-sm font-semibold opacity-75">point by point</span>
      </Link>
      {sets.map((set) => (
        <section key={set.n} className="mb-5">
          <h3 className="mb-2 font-display text-2xl font-bold">Set {set.n} · {set.score.home}–{set.score.away}</h3>
          <ol className="space-y-2">
            {[...set.rallies].reverse().map((r) => {
              const after = { ...r.scoreBefore, [r.winner!]: r.scoreBefore[r.winner!] + 1 };
              return (
                <li key={r.index} className="flex items-stretch rounded-lg bg-white/5 transition-colors duration-150 has-[a:active]:bg-white/10">
                  <Link href={`/matches/${matchId}/review?set=${set.n}&rally=${r.index + 1}`} className="min-w-0 flex-1 p-2.5" aria-label={`Step through rally ${r.index + 1} of set ${set.n}, ${after.home}–${after.away}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-lg font-bold tabular-nums">{after.home}–{after.away}</span>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-semibold">
                        <span style={{ color: lift(colors[r.winner!]) }}>{names[r.winner!]}</span> · {REASON[r.reason ?? "other"]}
                      </span>
                    </span>
                  </div>
                  {r.touches.length > 0 && <p className="mt-1 text-xs leading-relaxed text-[#cfdcff]">{r.touches.map(describeTouch).join(" · ")}</p>}
                  </Link>
                  {r.touches.length > 0 && (
                    <button onClick={() => setOpen(r)} className="m-1.5 flex min-h-11 min-w-12 shrink-0 items-center justify-center gap-1 self-start rounded-lg bg-white/10 px-2.5 text-sm font-bold text-ball active:bg-white/20" aria-label={`Replay rally at ${after.home}–${after.away} in 3D`}>
                      <Icon name="cube" size={18} /> 3D
                    </button>
                  )}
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
