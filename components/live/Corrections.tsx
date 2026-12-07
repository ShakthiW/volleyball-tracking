"use client";

import { useState } from "react";
import { currentSet, rotate, setTarget, type MatchState } from "@/lib/engine/engine";
import { other, SIDES, type EventInput, type Side } from "@/lib/engine/types";

// Corrections for when the scoreboard and the app disagree: a missed point, or a team standing one rotation off.
// Both become ordinary events, so Undo takes them back like anything else.

const step = "grid h-12 w-12 place-items-center rounded-lg border border-line text-2xl font-bold active:bg-bg disabled:opacity-30";
const choice = (on: boolean) => `min-h-11 flex-1 rounded-lg px-2 text-sm font-semibold ${on ? "bg-navy text-white dark:bg-white dark:text-navy" : "border border-line active:bg-bg"}`;

export function ScoreFix({ state, names, push, onDone }: { state: MatchState; names: Record<Side, string>; push: (i: EventInput[]) => void; onDone: () => void }) {
  const set = currentSet(state)!;
  const [score, setScore] = useState({ ...set.score });
  const [serving, setServing] = useState<Side>(set.serving);
  const target = setTarget(state.setup, set.n);
  const ends = SIDES.find((s) => score[s] >= target && score[s] - score[other(s)] >= 2);
  const changed = score.home !== set.score.home || score.away !== set.score.away || serving !== set.serving;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Set {set.n}. Match the scoreboard, then save. Undo takes it back.</p>
      {SIDES.map((s) => (
        <div key={s} className="flex items-center gap-3">
          <span className="min-w-0 flex-1 truncate font-semibold">{names[s]}</span>
          <button className={step} aria-label={`${names[s]} one point less`} disabled={score[s] <= 0} onClick={() => setScore((x) => ({ ...x, [s]: x[s] - 1 }))}>−</button>
          <span className="w-12 text-center font-display text-4xl font-extrabold tabular-nums" aria-live="polite">{score[s]}</span>
          <button className={step} aria-label={`${names[s]} one point more`} onClick={() => setScore((x) => ({ ...x, [s]: x[s] + 1 }))}>+</button>
        </div>
      ))}
      <div>
        <p className="mb-1 text-sm font-semibold text-muted">Serving next</p>
        <div className="flex gap-2" role="radiogroup" aria-label="Serving next">
          {SIDES.map((s) => (
            <button key={s} role="radio" aria-checked={serving === s} className={choice(serving === s)} onClick={() => setServing(s)}>
              {names[s]}
            </button>
          ))}
        </div>
        {serving !== set.serving && <p className="mt-1 text-xs text-muted">Only the serve changes. If a team should also have rotated, fix the rotation too.</p>}
      </div>
      {ends && (
        <p className="rounded-lg bg-ball/25 p-2 text-sm font-semibold">
          This ends set {set.n}: {names[ends]} win it {score[ends]}–{score[other(ends)]}.
        </p>
      )}
      <button
        disabled={!changed}
        className="min-h-12 w-full rounded-lg bg-fz font-semibold text-white disabled:opacity-40"
        onClick={() => {
          push([{ type: "score_fix", home: score.home, away: score.away, ...(serving !== set.serving ? { serving } : {}) }]);
          onDone();
        }}
      >
        {changed ? `Save ${score.home}–${score.away}` : "No change yet"}
      </button>
    </div>
  );
}

/** Rotation order on court, drawn as the coach sees it from behind the end line: front row 4 3 2, back row 5 6 1. */
const GRID = [3, 2, 1, 4, 5, 0];

export function RotationFix({ state, names, push, onDone }: { state: MatchState; names: Record<Side, string>; push: (i: EventInput[]) => void; onDone: () => void }) {
  const set = currentSet(state)!;
  const [rot, setRot] = useState({ home: [...set.rot.home], away: [...set.rot.away] });
  const changed = SIDES.filter((s) => rot[s].join() !== set.rot[s].join());
  const back = (p: number[]) => [p[5], ...p.slice(0, 5)];
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">Move a team one place at a time until its players stand where they really are. Subs and libero swaps stay as they are.</p>
      {SIDES.map((s) => (
        <section key={s}>
          <h3 className="mb-1.5 font-semibold">{names[s]}</h3>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#ef8a3a] p-1.5" aria-label={`${names[s]} positions`}>
            {GRID.map((slot) => (
              <div key={slot} className="flex h-11 items-center justify-center gap-1 rounded bg-black/15 text-white">
                <span className="text-[11px] opacity-80">P{slot + 1}</span>
                <span className="font-display text-xl font-extrabold">#{rot[s][slot]}</span>
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-2">
            <button className={choice(false)} onClick={() => setRot((r) => ({ ...r, [s]: back(r[s]) }))}>Back one</button>
            <button className={choice(false)} onClick={() => setRot((r) => ({ ...r, [s]: rotate(r[s]) }))}>Forward one</button>
          </div>
          <p className="mt-1 text-xs text-muted">#{rot[s][0]} is in P1{set.serving === s ? " and serves" : ""}.</p>
        </section>
      ))}
      <button
        disabled={!changed.length}
        className="min-h-12 w-full rounded-lg bg-fz font-semibold text-white disabled:opacity-40"
        onClick={() => {
          push(changed.map((s) => ({ type: "rotation_fix" as const, side: s, positions: rot[s] })));
          onDone();
        }}
      >
        {changed.length ? "Save rotation" : "No change yet"}
      </button>
    </div>
  );
}
