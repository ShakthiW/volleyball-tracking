"use client";

import { currentSet, type MatchState } from "@/lib/engine/engine";
import { buildReport, insights } from "@/lib/engine/report";
import { pct } from "@/lib/engine/stats";
import { other, type Side } from "@/lib/engine/types";

/**
 * Facts from the current set, for the 30 seconds of a timeout. The team that did not call the timeout comes first:
 * that is usually who the coach needs to talk about.
 */
export function TimeoutCard({ state, caller, names }: { state: MatchState; caller: Side; names: Record<Side, string> }) {
  const set = currentSet(state);
  if (!set) return null;
  const thisSet: MatchState = { ...state, sets: [set], rally: null };
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Set {set.n} · {names.home} {set.score.home}–{set.score.away} {names.away} · {set.rallies.length} rallies so far
      </p>
      {[other(caller), caller].map((side) => {
        const r = buildReport([{ state: thisSet, side }]);
        const facts = insights(r, (j) => `#${j}`, 0.6).slice(0, 3);
        return (
          <section key={side}>
            <h3 className="font-display text-xl font-bold">{names[side]}</h3>
            <p className="mb-1 text-sm">
              Side-out <b>{rateText(r.team.soWon, r.team.soAtt)}</b> · Break point <b>{rateText(r.team.bpWon, r.team.bpAtt)}</b>
            </p>
            {facts.length ? (
              <ul className="list-disc space-y-1 pl-5">{facts.map((f) => <li key={f}>{f}</li>)}</ul>
            ) : (
              <p className="text-sm text-muted">No clear pattern yet this set.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** "54% (7/13)", or "no rallies yet" before there is anything to divide. */
const rateText = (won: number, att: number) => (att ? `${pct(won, att)}% (${won}/${att})` : "no rallies yet");
