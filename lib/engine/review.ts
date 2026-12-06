// Point-by-point review: one rally at a time, one touch at a time. Each step is a still frame of the same timeline
// the 3D replay plays (see ./replay), so the 2D diagram and the 3D view always agree.
import type { MatchState, Rally } from "./engine";
import { actorAt, ballAt, type Replay } from "./replay";
import type { Pt, Side } from "./types";

export interface RallyRef {
  set: number;
  /** position of the rally within its set, from 0 */
  i: number;
  rally: Rally;
}

/** Every finished rally of the match, in order. */
export function allRallies(state: MatchState): RallyRef[] {
  return state.sets.flatMap((s) => s.rallies.filter((r) => r.winner).map((rally, i) => ({ set: s.n, i, rally })));
}

/** Steps of a rally: one per touch, then the outcome. A rally with no recorded touch has only the outcome. */
export const stepCount = (r: Rally) => r.touches.length + 1;

export interface Frame {
  /** where each player stands */
  players: { key: string; side: Side; jersey: number; libero: boolean; p: Pt; up: boolean }[];
  /** the ball now; null before anything happened */
  ball: Pt | null;
  /** the flights so far, oldest first; the last one led to this step */
  trail: [Pt, Pt][];
  /** the player touching the ball at this step */
  active: string | null;
  /** true on the outcome step: the ball has landed or the rally died */
  end: boolean;
}

const flat = (p: { x: number; y: number }): Pt => ({ x: p.x, y: p.y });

export function frameAt(replay: Replay, rally: Rally, step: number): Frame {
  const last = stepCount(rally) - 1;
  const s = Math.max(0, Math.min(last, step));
  const end = s === last;
  // the outcome is shown where the last flight lands (before the small bounce the 3D replay adds)
  const landT = replay.ball.length >= 2 ? replay.ball[replay.ball.length - 2].t1 : (replay.ball.at(-1)?.t1 ?? 0);
  const t = end ? landT : replay.beats[s].t;
  const trail = replay.ball.filter((b) => b.t1 <= t + 1e-6).map((b) => [flat(b.from), flat(b.to)] as [Pt, Pt]);
  const ball = replay.ball.length ? flat(ballAt(replay, t)!) : null;
  const touch = end ? null : rally.touches[s];
  const active = touch ? `${touch.side}:${touch.jersey}` : null;
  return {
    players: replay.actors.map((a) => {
      const { p, lift } = actorAt(a, t);
      return { key: a.key, side: a.side, jersey: a.jersey, libero: a.libero, p, up: lift > 0.15 };
    }),
    ball,
    trail,
    active,
    end,
  };
}

export type RallyFilter = "all" | "home" | "away" | "kill" | "ace" | "error" | "block";

const ERRORS = new Set(["attack_error", "serve_error", "reception_error", "fault"]);

export function matches(r: Rally, f: RallyFilter): boolean {
  switch (f) {
    case "all":
      return true;
    case "home":
    case "away":
      return r.winner === f;
    case "error":
      return ERRORS.has(r.reason ?? "");
    default:
      return r.reason === f;
  }
}
