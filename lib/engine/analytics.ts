import type { MatchState, Rally } from "./engine";
import { buildReport } from "./report";
import { eff } from "./stats";
import { other, SIDES, type RallyReason, type Side } from "./types";

// Match-level numbers for the Stats charts. Pure functions of the replayed state, so they work live and after.

/** The score after every rally of a set, starting from 0–0. */
export interface FlowPoint {
  rally: number;
  home: number;
  away: number;
  /** who won this rally (none for the 0–0 start) */
  winner?: Side;
}

export function scoreFlow(state: MatchState): { n: number; points: FlowPoint[] }[] {
  return state.sets.map((s) => {
    const done = s.rallies.filter((r) => r.winner);
    const points: FlowPoint[] = [{ rally: 0, home: 0, away: 0 }];
    for (const r of done) {
      const after = { ...r.scoreBefore, [r.winner!]: r.scoreBefore[r.winner!] + 1 };
      points.push({ rally: points.length, home: after.home, away: after.away, winner: r.winner });
    }
    return { n: s.n, points };
  });
}

/** How a team's points came: earned (kills, aces, blocks) or given by the other side's errors. */
export type PointKind = "kill" | "ace" | "block" | "error";
export const POINT_KINDS: [PointKind, string][] = [
  ["kill", "Kills"],
  ["ace", "Aces"],
  ["block", "Blocks"],
  ["error", "Opponent errors"],
];
const KIND: Record<RallyReason, PointKind> = {
  kill: "kill",
  ace: "ace",
  block: "block",
  attack_error: "error",
  serve_error: "error",
  reception_error: "ace", // a shanked pass is the server's ace
  fault: "error",
  other: "error",
};

const finished = (state: MatchState): Rally[] => state.sets.flatMap((s) => s.rallies.filter((r) => r.winner));

export function pointsBy(state: MatchState): Record<Side, Record<PointKind, number>> {
  const out = { home: { kill: 0, ace: 0, block: 0, error: 0 }, away: { kill: 0, ace: 0, block: 0, error: 0 } };
  for (const r of finished(state)) out[r.winner!][KIND[r.reason ?? "other"]]++;
  return out;
}

/** Longest run of points in a row, and the biggest lead held, for each team. */
export function runs(state: MatchState): Record<Side, { run: number; runSet: number; lead: number; leadSet: number }> {
  const out = { home: { run: 0, runSet: 0, lead: 0, leadSet: 0 }, away: { run: 0, runSet: 0, lead: 0, leadSet: 0 } };
  for (const s of state.sets) {
    let streak = 0;
    let who: Side | null = null;
    for (const r of s.rallies) {
      if (!r.winner) continue;
      streak = r.winner === who ? streak + 1 : 1;
      who = r.winner;
      if (streak > out[who].run) out[who] = { ...out[who], run: streak, runSet: s.n };
      const after = { ...r.scoreBefore, [r.winner]: r.scoreBefore[r.winner] + 1 };
      const lead = after[who] - after[other(who)];
      if (lead > out[who].lead) out[who] = { ...out[who], lead, leadSet: s.n };
    }
  }
  return out;
}

/** Head-to-head rows: each row is one measure on its own scale, so only the two teams in a row are compared. */
export interface CompareRow {
  label: string;
  home: number | null;
  away: number | null;
  /** how to print a value */
  unit: "%" | "/3" | "";
  /** what each value counts, for the tooltip */
  detail: Record<Side, string>;
}

export function compare(state: MatchState): CompareRow[] {
  const per = Object.fromEntries(
    SIDES.map((side) => {
      const r = buildReport([{ state, side }]);
      const ps = Object.values(r.players);
      const sum = (f: (p: (typeof ps)[number]) => number) => ps.reduce((a, p) => a + f(p), 0);
      const attack = { att: sum((p) => p.attack.att), kill: sum((p) => p.attack.kill), err: sum((p) => p.attack.err), blocked: sum((p) => p.attack.blocked) };
      return [
        side,
        {
          so: [r.team.soWon, r.team.soAtt],
          bp: [r.team.bpWon, r.team.bpAtt],
          kill: [attack.kill, attack.att],
          eff: eff(attack),
          serves: sum((p) => p.serve.att),
          aces: sum((p) => p.serve.ace),
          serr: sum((p) => p.serve.err),
          recv: [sum((p) => p.receive.sum), sum((p) => p.receive.n)],
        },
      ];
    }),
  ) as Record<Side, { so: number[]; bp: number[]; kill: number[]; eff: number | null; serves: number; aces: number; serr: number; recv: number[] }>;
  const p = ([won, att]: number[]) => (att ? Math.round((won / att) * 100) : null);
  const of = ([won, att]: number[]) => `${won} of ${att}`;
  return [
    { label: "Side-out", unit: "%", home: p(per.home.so), away: p(per.away.so), detail: { home: of(per.home.so), away: of(per.away.so) } },
    { label: "Break point", unit: "%", home: p(per.home.bp), away: p(per.away.bp), detail: { home: of(per.home.bp), away: of(per.away.bp) } },
    { label: "Kill rate", unit: "%", home: p(per.home.kill), away: p(per.away.kill), detail: { home: `${of(per.home.kill)} attacks`, away: `${of(per.away.kill)} attacks` } },
    {
      label: "Attack efficiency",
      unit: "",
      home: per.home.eff === null ? null : Math.round(per.home.eff * 1000) / 1000,
      away: per.away.eff === null ? null : Math.round(per.away.eff * 1000) / 1000,
      detail: { home: "(kills − errors − blocked) ÷ attacks", away: "(kills − errors − blocked) ÷ attacks" },
    },
    { label: "Ace rate", unit: "%", home: p([per.home.aces, per.home.serves]), away: p([per.away.aces, per.away.serves]), detail: { home: `${per.home.aces} aces in ${per.home.serves} serves`, away: `${per.away.aces} aces in ${per.away.serves} serves` } },
    { label: "Serve errors", unit: "%", home: p([per.home.serr, per.home.serves]), away: p([per.away.serr, per.away.serves]), detail: { home: `${per.home.serr} in ${per.home.serves} serves`, away: `${per.away.serr} in ${per.away.serves} serves` } },
    {
      label: "Pass rating",
      unit: "/3",
      home: per.home.recv[1] ? Math.round((per.home.recv[0] / per.home.recv[1]) * 100) / 100 : null,
      away: per.away.recv[1] ? Math.round((per.away.recv[0] / per.away.recv[1]) * 100) / 100 : null,
      detail: { home: `${per.home.recv[1]} serves received`, away: `${per.away.recv[1]} serves received` },
    },
  ];
}

/** Lower is better for these rows; the bar for the better side is the highlighted one. */
export const LOWER_IS_BETTER = new Set(["Serve errors"]);

/** One team's attackers: kills, hitting errors, blocked and balls kept in play, most attempts first. */
export function attackers(state: MatchState, side: Side) {
  const r = buildReport([{ state, side }]);
  return Object.entries(r.players)
    .map(([j, p]) => ({ jersey: Number(j), kill: p.attack.kill, error: p.attack.err, blocked: p.attack.blocked, play: p.attack.att - p.attack.kill - p.attack.err - p.attack.blocked, att: p.attack.att, eff: eff(p.attack) }))
    .filter((a) => a.att > 0)
    .sort((a, b) => b.att - a.att || a.jersey - b.jersey);
}

/** Side-out and break-point percentages in each of one team's six rotations. */
export function rotations(state: MatchState, side: Side) {
  const r = buildReport([{ state, side }]);
  return [1, 2, 3, 4, 5, 6].map((n) => {
    const s = r.team.byRot[n];
    return {
      rot: n,
      so: s?.soAtt ? Math.round((s.soWon / s.soAtt) * 100) : null,
      bp: s?.bpAtt ? Math.round((s.bpWon / s.bpAtt) * 100) : null,
      soN: s ? `${s.soWon} of ${s.soAtt}` : "none",
      bpN: s ? `${s.bpWon} of ${s.bpAtt}` : "none",
    };
  });
}
