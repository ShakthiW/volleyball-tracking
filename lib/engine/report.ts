// Scouting report for one team across many matches. Pure: give it replayed matches, get numbers and sentences back.
import { zoneOf, shotDirection, type Direction } from "./court";
import type { MatchState, Rally } from "./engine";
import { startingSix } from "./replay";
import { computeStats, type Dist, type PlayerStats, type RotSplit, type SetterStats, type TeamStats } from "./stats";
import { other, type Grade, type Pt, type Side, type Tempo } from "./types";

/** An attack drawn as if the attacking team played on the home half (x < 9) and hit towards x > 9. */
/** Every attack, whether or not its takeoff and landing were drawn (points are drawn as if attacking from home). */
export interface Attack {
  jersey: number;
  via?: Pt;
  to?: Pt;
  grade?: Grade;
  tempo?: Tempo;
  blockers: number;
  /** quality of the first contact before the set: true for # or +, or when it was not graded */
  goodPass: boolean;
}

/** An attack with its takeoff and landing drawn: what the shot charts and directions need. */
export interface Shot extends Attack {
  via: Pt;
  to: Pt;
}

/** A serve drawn as if served from the home half, landing at x > 9 (to is missing for serves into the net). */
export interface Serve {
  jersey: number;
  to?: Pt;
  grade?: Grade;
  /** how the other team passed it, when a pass was recorded */
  pass?: Grade;
  /** whether the serving team won the rally */
  won?: boolean;
}

/** One serve received: who passed it and how well (ungraded passes count as good, as in the stats). */
export interface Reception {
  jersey: number;
  grade?: Grade;
}

export interface SetterTargets {
  good: Record<number, number>;
  poor: Record<number, number>;
  late: Record<number, number>;
}

export interface TeamReport {
  matches: number;
  won: number;
  lost: number;
  sets: { won: number; lost: number };
  rallies: number;
  team: TeamStats;
  players: Record<number, PlayerStats>;
  setters: Record<number, SetterStats>;
  /** who each setter set, by jersey */
  setterTargets: Record<number, SetterTargets>;
  shots: Shot[];
  /** every attack, drawn or not, for rates that don't need a landing (kill rate by pass, tempo, block) */
  attacks: Attack[];
  serves: Serve[];
  receives: Reception[];
  /** time on court and plus/minus, by jersey */
  court: Record<number, CourtTime>;
  /** when this team received: which of its passers the opponent served, and how they passed */
  servedAt: Record<number, number>;
}

/** A player's time on court: rallies played, and how the team did in them. */
export interface CourtTime {
  rallies: number;
  sets: number;
  won: number;
  lost: number;
  /** rallies on court when the team received, and the side-outs won */
  soAtt: number;
  soWon: number;
  /** rallies on court when the team served, and the points won */
  bpAtt: number;
  bpWon: number;
}

export interface ReportInput {
  state: MatchState;
  side: Side;
}

/** Flip a point so that `side` plays on the home half. */
export const asHome = (side: Side, p: Pt): Pt => (side === "home" ? p : { x: 18 - p.x, y: 9 - p.y });

const emptySplit = (): RotSplit => ({ soAtt: 0, soWon: 0, bpAtt: 0, bpWon: 0 });
const emptyTeam = (): TeamStats => ({ ...emptySplit(), points: 0, fbsoWon: 0, byRot: {}, reasons: {} });
const addSplit = (a: RotSplit, b: RotSplit) => {
  a.soAtt += b.soAtt;
  a.soWon += b.soWon;
  a.bpAtt += b.bpAtt;
  a.bpWon += b.bpWon;
};
const addDist = (a: Dist, b: Dist) => {
  for (const [k, v] of Object.entries(b)) a[k] = (a[k] ?? 0) + v;
};
const addNums = <T extends Record<string, number>>(a: T, b: T) => {
  for (const k of Object.keys(b) as (keyof T)[]) (a[k] as number) += b[k];
};
const bump = (m: Record<number, number>, k: number) => (m[k] = (m[k] ?? 0) + 1);

export function buildReport(inputs: ReportInput[]): TeamReport {
  const r: TeamReport = {
    matches: inputs.length,
    won: 0,
    lost: 0,
    sets: { won: 0, lost: 0 },
    rallies: 0,
    team: emptyTeam(),
    players: {},
    setters: {},
    setterTargets: {},
    shots: [],
    attacks: [],
    serves: [],
    receives: [],
    court: {},
    servedAt: {},
  };

  for (const { state, side } of inputs) {
    if (state.finished && state.winner) {
      if (state.winner === side) r.won++;
      else r.lost++;
    }
    r.sets.won += state.setsWon[side];
    r.sets.lost += state.setsWon[other(side)];
    const st = computeStats(state);

    const t = st.team[side];
    addSplit(r.team, t);
    r.team.points += t.points;
    r.team.fbsoWon += t.fbsoWon;
    for (const [rot, s] of Object.entries(t.byRot)) addSplit((r.team.byRot[Number(rot)] ??= emptySplit()), s);
    for (const [k, v] of Object.entries(t.reasons)) r.team.reasons[k as keyof TeamStats["reasons"]] = (r.team.reasons[k as keyof TeamStats["reasons"]] ?? 0) + (v ?? 0);

    for (const [j, p] of Object.entries(st.players[side])) {
      const into = (r.players[Number(j)] ??= {
        serve: { att: 0, ace: 0, err: 0 },
        receive: { n: 0, sum: 0, err: 0 },
        attack: { att: 0, kill: 0, err: 0, blocked: 0 },
        block: { stuff: 0, touch: 0 },
        dig: { n: 0 },
      });
      addNums(into.serve, p.serve);
      addNums(into.receive, p.receive);
      addNums(into.attack, p.attack);
      addNums(into.block, p.block);
      addNums(into.dig, p.dig);
    }

    for (const [j, s] of Object.entries(st.setter[side])) {
      const into = (r.setters[Number(j)] ??= { total: 0, byPass: { good: {}, poor: {} }, byRot: {}, late: {} });
      into.total += s.total;
      addDist(into.byPass.good, s.byPass.good);
      addDist(into.byPass.poor, s.byPass.poor);
      addDist(into.late, s.late);
      for (const [rot, d] of Object.entries(s.byRot)) addDist((into.byRot[Number(rot)] ??= {}), d);
    }

    for (const set of state.sets) {
      const played = new Set<number>();
      for (const rally of set.rallies) {
        r.rallies++;
        walkRally(r, state, rally, side);
        if (!rally.winner) continue;
        const won = rally.winner === side;
        const serving = rally.serving === side;
        for (const { jersey } of startingSix(rally, side, rally.lineups[side], state.setup.rules.liberoCanServe)) {
          const c = (r.court[jersey] ??= { rallies: 0, sets: 0, won: 0, lost: 0, soAtt: 0, soWon: 0, bpAtt: 0, bpWon: 0 });
          c.rallies++;
          if (won) c.won++;
          else c.lost++;
          if (serving) {
            c.bpAtt++;
            if (won) c.bpWon++;
          } else {
            c.soAtt++;
            if (won) c.soWon++;
          }
          played.add(jersey);
        }
      }
      for (const j of played) r.court[j].sets++;
    }
  }
  return r;
}

function walkRally(r: TeamReport, state: MatchState, rally: Rally, side: Side) {
  rally.touches.forEach((t, i) => {
    if (t.skill === "serve" && t.side === side) {
      const next = rally.touches[i + 1];
      r.serves.push({
        jersey: t.jersey,
        to: t.to ? asHome(side, t.to) : undefined,
        grade: t.grade,
        pass: next?.skill === "receive" && next.side !== side ? next.grade : undefined,
        won: rally.winner ? rally.winner === side : undefined,
      });
    }
    if (t.skill === "receive" && t.side === side) {
      bump(r.servedAt, t.jersey);
      r.receives.push({ jersey: t.jersey, grade: t.grade });
    }
    if (t.skill !== "attack" || t.side !== side) return;
    const before = rally.touches.slice(0, i).reverse();
    const first = before.find((b) => b.side === side && (b.skill === "receive" || b.skill === "dig" || b.skill === "freeball"));
    const goodPass = !first?.grade || first.grade === "#" || first.grade === "+";
    const a: Attack = { jersey: t.jersey, via: t.via && asHome(side, t.via), to: t.to && asHome(side, t.to), grade: t.grade, tempo: t.tempo, blockers: t.blockers?.length ?? 0, goodPass };
    r.attacks.push(a);
    if (a.via && a.to) r.shots.push(a as Shot);
    const setTouch = before.find((b) => b.side === side && b.skill === "set");
    const setter = setTouch?.jersey ?? state.setup[side].roster.find((p) => p.position === "S" && rally.rot[side].includes(p.jersey))?.jersey;
    if (setter === undefined || setter === t.jersey) return;
    const tg = (r.setterTargets[setter] ??= { good: {}, poor: {}, late: {} });
    bump(goodPass ? tg.good : tg.poor, t.jersey);
    if (rally.scoreBefore.home >= 20 || rally.scoreBefore.away >= 20) bump(tg.late, t.jersey);
  });
}

// ---------- reading the numbers ----------

export const share = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

const top = (m: Record<number | string, number>) => {
  const entries = Object.entries(m).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  return entries.length ? { key: entries[0][0], n: entries[0][1], total } : null;
};

export function directions(shots: Shot[]): Record<Direction, number> {
  const d: Record<Direction, number> = { line: 0, straight: 0, cross: 0, "sharp cross": 0, tip: 0 };
  for (const s of shots) d[shotDirection(s.via, s.to)]++;
  return d;
}

/** Where serves land, by zone of the receiving half (serves drawn from home, so the receiver is "away"). */
export function serveZones(serves: Serve[]): Record<number, number> {
  const z: Record<number, number> = {};
  for (const s of serves) {
    const hit = s.to ? zoneOf("away", s.to) : null;
    if (hit) bump(z, hit.zone);
  }
  return z;
}

export type Label = (jersey: number) => string;

/**
 * Plain-language findings, most useful first. Each one needs a minimum sample so a coach is not sent chasing noise.
 * `min` scales those samples down for short windows such as a single set.
 */
export function insights(r: TeamReport, label: Label = (j) => `#${j}`, min = 1): string[] {
  const out: string[] = [];
  // never fewer than three cases, however short the window
  const need = (n: number) => Math.max(3, Math.round(n * min));

  // setter habits under pressure
  for (const [setter, tg] of Object.entries(r.setterTargets)) {
    const poor = top(tg.poor);
    if (poor && poor.total >= need(5) && share(poor.n, poor.total) >= 40)
      out.push(`On poor passes, setter ${label(Number(setter))} goes to ${label(Number(poor.key))} ${share(poor.n, poor.total)}% of the time (${poor.n} of ${poor.total}).`);
    const late = top(tg.late);
    if (late && late.total >= need(4) && share(late.n, late.total) >= 40)
      out.push(`At 20+ points, setter ${label(Number(setter))} trusts ${label(Number(late.key))}: ${share(late.n, late.total)}% of sets (${late.n} of ${late.total}).`);
  }
  for (const s of Object.values(r.setters)) {
    const good = Object.values(s.byPass.good).reduce((a, b) => a + b, 0);
    const poor = Object.values(s.byPass.poor).reduce((a, b) => a + b, 0);
    const mg = share(s.byPass.good.MB ?? 0, good);
    const mp = share(s.byPass.poor.MB ?? 0, poor);
    if (good >= need(8) && poor >= need(5) && mg - mp >= 15)
      out.push(`Middles get ${mg}% of sets on good passes but ${mp}% on poor ones: when the pass is off, the block can commit outside.`);
  }

  // attackers
  const byHitter = new Map<number, Shot[]>();
  for (const s of r.shots) byHitter.set(s.jersey, [...(byHitter.get(s.jersey) ?? []), s]);
  const totalAtt = Object.values(r.players).reduce((a, p) => a + p.attack.att, 0);
  const hitters = Object.entries(r.players)
    .filter(([, p]) => p.attack.att >= need(6))
    .sort((a, b) => b[1].attack.att - a[1].attack.att)
    .slice(0, 2);
  for (const [j, p] of hitters) {
    const shots = byHitter.get(Number(j)) ?? [];
    const d = top(directions(shots));
    const dir = d && d.total >= need(5) && share(d.n, d.total) >= 45 ? `, mostly ${d.key} (${share(d.n, d.total)}%)` : "";
    out.push(`${label(Number(j))} takes ${share(p.attack.att, totalAtt)}% of attacks and kills ${share(p.attack.kill, p.attack.att)}%${dir}.`);
  }

  // rotations
  const rots = Object.entries(r.team.byRot).filter(([, s]) => s.soAtt >= need(5));
  if (rots.length >= 2) {
    const so = (s: RotSplit) => s.soWon / s.soAtt;
    const sorted = [...rots].sort((a, b) => so(a[1]) - so(b[1]));
    const [wr, ws] = sorted[0];
    const [br, bs] = sorted[sorted.length - 1];
    if (so(bs) - so(ws) >= 0.15)
      out.push(`Side-out is weakest in rotation ${wr} (${share(ws.soWon, ws.soAtt)}%, ${ws.soWon}/${ws.soAtt}) and best in rotation ${br} (${share(bs.soWon, bs.soAtt)}%).`);
  }

  // passing
  const passers = Object.entries(r.players).filter(([, p]) => p.receive.n >= need(6));
  if (passers.length >= 2) {
    const avg = (p: PlayerStats) => p.receive.sum / p.receive.n;
    const [wj, wp] = [...passers].sort((a, b) => avg(a[1]) - avg(b[1]))[0];
    const teamAvg = passers.reduce((a, [, p]) => a + p.receive.sum, 0) / passers.reduce((a, [, p]) => a + p.receive.n, 0);
    if (teamAvg - avg(wp) >= 0.25)
      out.push(`${label(Number(wj))} is the weakest passer (${avg(wp).toFixed(2)} on ${wp.receive.n} serves, team ${teamAvg.toFixed(2)}): serve them.`);
  }

  // serving
  const sz = top(serveZones(r.serves));
  if (sz && sz.total >= need(10) && share(sz.n, sz.total) >= 30) out.push(`Their serves land in zone ${sz.key} most often (${share(sz.n, sz.total)}%).`);
  const errs = r.serves.filter((s) => s.grade === "=").length;
  if (r.serves.length >= need(15) && share(errs, r.serves.length) >= 15) out.push(`They miss ${share(errs, r.serves.length)}% of serves: keep the rally alive and let them make the error.`);

  return out;
}
