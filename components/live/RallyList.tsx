"use client";

import type { MatchState } from "@/lib/engine/engine";
import { zoneOf } from "@/lib/engine/court";
import { other, type Side, type Touch } from "@/lib/engine/types";

const REASON: Record<string, string> = {
  kill: "Kill",
  ace: "Ace",
  block: "Block",
  attack_error: "Attack error",
  serve_error: "Serve error",
  reception_error: "Pass error",
  fault: "Fault",
  other: "Point",
};

export function describeTouch(t: Touch): string {
  const g = t.grade && !t.gradeInferred ? ` ${t.grade}` : "";
  switch (t.skill) {
    case "serve":
      return `#${t.jersey} serve${t.to ? ` to ${zoneOf(other(t.side), t.to)?.zone ?? "out"}` : ""}${g}`;
    case "attack": {
      const land = t.to ? zoneOf(other(t.side), t.to) : null;
      const blk = t.blockers?.length ? ` vs ${t.blockers.length}-block` : "";
      return `#${t.jersey} ${t.combo ?? "attack"}${blk}${t.to ? ` → ${land ? land.zone + land.sub : "out"}` : ""} ${t.grade ?? ""}`;
    }
    default:
      return `#${t.jersey} ${t.skill}${g}`;
  }
}

export function RallyList({ state, names }: { state: MatchState; names: Record<Side, string> }) {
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
                    <span className="truncate text-sm font-semibold">
                      <span className={r.winner === "home" ? "text-ball" : "text-[#ffb3bd]"}>{names[r.winner!]}</span> · {REASON[r.reason ?? "other"]}
                    </span>
                  </div>
                  {r.touches.length > 0 && <p className="mt-1 text-xs leading-relaxed text-[#cfdcff]">{r.touches.map(describeTouch).join(" · ")}</p>}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
