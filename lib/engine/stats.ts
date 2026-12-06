import { rotationNumber, type MatchState, type Rally } from "./engine";
import { zoneOf } from "./court";
import { other, type Grade, type RallyReason, type Side, type Touch } from "./types";

export const PASS_RATING: Record<Grade, number> = { "#": 3, "+": 2, "!": 1.5, "-": 1, "/": 0.5, "=": 0 };

export interface RotSplit {
  soAtt: number;
  soWon: number;
  bpAtt: number;
  bpWon: number;
}

export interface TeamStats extends RotSplit {
  points: number;
  /** side-outs won on the first attack after the pass */
  fbsoWon: number;
  byRot: Record<number, RotSplit>;
  reasons: Partial<Record<RallyReason, number>>;
}

export interface PlayerStats {
  serve: { att: number; ace: number; err: number };
  receive: { n: number; sum: number; err: number };
  attack: { att: number; kill: number; err: number; blocked: number };
  block: { stuff: number; touch: number };
  dig: { n: number };
}

/** Where a setter's sets went. Keys are attacker roles: OH, MB, OPP, Pipe, Dump, Other */
export type Dist = Record<string, number>;
export interface SetterStats {
  total: number;
  byPass: { good: Dist; poor: Dist };
  byRot: Record<number, Dist>;
  late: Dist; // when either team has 20+ points
}

export interface MatchStats {
  team: Record<Side, TeamStats>;
  players: Record<Side, Record<number, PlayerStats>>;
  setter: Record<Side, Record<number, SetterStats>>;
}

const split = (): RotSplit => ({ soAtt: 0, soWon: 0, bpAtt: 0, bpWon: 0 });
const team = (): TeamStats => ({ ...split(), points: 0, fbsoWon: 0, byRot: {}, reasons: {} });
const player = (): PlayerStats => ({
  serve: { att: 0, ace: 0, err: 0 },
  receive: { n: 0, sum: 0, err: 0 },
  attack: { att: 0, kill: 0, err: 0, blocked: 0 },
  block: { stuff: 0, touch: 0 },
  dig: { n: 0 },
});
const bump = (d: Dist, k: string) => (d[k] = (d[k] ?? 0) + 1);

/** Every rally of the match that has finished, in order. */
export function allRallies(s: MatchState): Rally[] {
  return s.sets.flatMap((set) => set.rallies);
}

export function attackRole(s: MatchState, t: Touch): string {
  const pos = s.setup[t.side].roster.find((p) => p.jersey === t.jersey)?.position;
  if (pos === "S") return "Dump";
  const z = t.via ? zoneOf(t.side, t.via)?.zone : undefined;
  if (z !== undefined && [1, 5, 6, 7, 8, 9].includes(z)) return "Pipe";
  return pos === "OH" || pos === "MB" || pos === "OPP" ? pos : "Other";
}

export function computeStats(s: MatchState): MatchStats {
  const out: MatchStats = {
    team: { home: team(), away: team() },
    players: { home: {}, away: {} },
    setter: { home: {}, away: {} },
  };
  const P = (side: Side, j: number) => (out.players[side][j] ??= player());

  for (const set of s.sets) {
    for (const r of set.rallies) {
      const recv = other(r.serving);
      const tS = out.team[r.serving];
      const tR = out.team[recv];
      const rotS = rotationNumber(s.setup, r.serving, r.rot[r.serving], set.lineups[r.serving]);
      const rotR = rotationNumber(s.setup, recv, r.rot[recv], set.lineups[recv]);
      const bS = (tS.byRot[rotS] ??= split());
      const bR = (tR.byRot[rotR] ??= split());
      tS.bpAtt++;
      bS.bpAtt++;
      tR.soAtt++;
      bR.soAtt++;
      if (r.winner) {
        out.team[r.winner].points++;
        if (r.reason) out.team[r.winner].reasons[r.reason] = (out.team[r.winner].reasons[r.reason] ?? 0) + 1;
        if (r.winner === recv) {
          tR.soWon++;
          bR.soWon++;
          const firstAttack = r.touches.find((t) => t.skill === "attack" && t.side === recv);
          const firstAttackIsLast = firstAttack && r.touches.filter((t) => t.skill === "attack").at(-1) === firstAttack;
          if (firstAttack?.grade === "#" && firstAttackIsLast) tR.fbsoWon++;
        } else {
          tS.bpWon++;
          bS.bpWon++;
        }
      }
      countTouches(s, r, set.lineups, P, out);
    }
  }
  return out;
}

function countTouches(
  s: MatchState,
  r: Rally,
  lineups: MatchState["sets"][number]["lineups"],
  P: (side: Side, j: number) => PlayerStats,
  out: MatchStats,
) {
  r.touches.forEach((t, i) => {
    const p = P(t.side, t.jersey);
    switch (t.skill) {
      case "serve":
        p.serve.att++;
        if (t.grade === "#") p.serve.ace++;
        if (t.grade === "=") p.serve.err++;
        break;
      case "receive":
        p.receive.n++;
        p.receive.sum += PASS_RATING[t.grade ?? "+"];
        if (t.grade === "=") p.receive.err++;
        break;
      case "attack": {
        p.attack.att++;
        if (t.grade === "#") p.attack.kill++;
        if (t.grade === "=") p.attack.err++;
        if (t.grade === "/") p.attack.blocked++;
        // setter distribution: who set this ball, after what kind of first contact
        const before = r.touches.slice(0, i).reverse();
        const setTouch = before.find((b) => b.side === t.side && b.skill === "set");
        const first = before.find((b) => b.side === t.side && (b.skill === "receive" || b.skill === "dig" || b.skill === "freeball"));
        const setterJ =
          setTouch?.jersey ?? s.setup[t.side].roster.find((x) => x.position === "S" && r.rot[t.side].includes(x.jersey))?.jersey;
        if (setterJ !== undefined) {
          const st = (out.setter[t.side][setterJ] ??= { total: 0, byPass: { good: {}, poor: {} }, byRot: {}, late: {} });
          const role = attackRole(s, t);
          st.total++;
          const good = !first?.grade || first.grade === "#" || first.grade === "+";
          bump(good ? st.byPass.good : st.byPass.poor, role);
          const rot = rotationNumber(s.setup, t.side, r.rot[t.side], lineups[t.side]);
          bump((st.byRot[rot] ??= {}), role);
          if (r.scoreBefore.home >= 20 || r.scoreBefore.away >= 20) bump(st.late, role);
        }
        break;
      }
      case "block":
        if (t.grade === "#") p.block.stuff++;
        else p.block.touch++;
        break;
      case "dig":
        p.dig.n++;
        break;
    }
  });
}

export const pct = (won: number, att: number) => (att ? Math.round((won / att) * 100) : null);
export const eff = (a: PlayerStats["attack"]) => (a.att ? (a.kill - a.err - a.blocked) / a.att : null);
