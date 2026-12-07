// Turns a recorded rally into a timeline for the 3D replay: where each player is and where the ball is at any moment.
// Pure and deterministic. Positions use the match's canonical court frame (see Pt in ./types); h is height in metres.
import { clamp, dist, fromLocal, NET_X, serverPoint, slotPoint, toLocal } from "./court";
import { roleBadge, type Rally } from "./engine";
import { other, type Lineup, type MatchSetup, type Pt, type Side, type Skill, type Touch } from "./types";

export interface P3 extends Pt {
  h: number;
}

interface Frame {
  t: number;
  p: Pt;
}

interface Jump {
  t: number;
  len: number;
  h: number;
}

export interface Actor {
  key: string;
  side: Side;
  jersey: number;
  libero: boolean;
  frames: Frame[];
  jumps: Jump[];
}

export interface BallSeg {
  t0: number;
  t1: number;
  from: P3;
  to: P3;
  /** highest point of the flight; null for a driven ball that travels in a straight line */
  apex: number | null;
}

export interface Beat {
  t: number;
  /** index into rally.touches */
  touch: number;
}

export interface Replay {
  actors: Actor[];
  ball: BallSeg[];
  beats: Beat[];
  duration: number;
}

export const BALL_R = 0.11;
const PRE_ROLL = 0.9;
const TAIL = 1.2;

const keyOf = (side: Side, jersey: number) => `${side}:${jersey}`;
const smooth = (u: number) => u * u * (3 - 2 * u);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** The six players on court at the start of the rally, with the libero in for a back-row middle. */
/** The six on court for a team when a rally starts, with the libero in for the player they replace. */
export function startingSix(rally: Rally, side: Side, lineup: Lineup, liberoCanServe: boolean) {
  const lib = lineup.liberos[0];
  return rally.rot[side].map((jersey, slot) => {
    const backRow = slot === 0 || slot === 4 || slot === 5;
    const blockedFromServing = slot === 0 && rally.serving === side && !liberoCanServe;
    const libero = lib !== undefined && backRow && !blockedFromServing && lineup.liberoReplaces.includes(jersey);
    return { jersey: libero ? lib : jersey, slot, libero };
  });
}

/** Where the setter takes the ball: just off the net, right of centre (between zones 3 and 2). */
const setSpot = (side: Side) => fromLocal(side, 0.7, 5.8);

/** How long the ball is in the air after a contact of this kind. */
function flight(skill: Skill, t: Touch, from: Pt, to: Pt) {
  const d = dist(from, to);
  switch (skill) {
    case "serve":
      return 0.75 + d * 0.025;
    case "set":
      return t.tempo === "quick" ? 0.5 : 0.95 + d * 0.02;
    case "attack":
      return 0.3 + d * 0.025;
    case "block":
      return 0.75;
    default:
      return 1.05;
  }
}

/** Peak height of the ball after a contact of this kind, or null for a straight drive. */
function apexOf(skill: Skill, t: Touch, h0: number, h1: number): number | null {
  switch (skill) {
    case "serve":
      return Math.max(h0, h1) + 1.2;
    case "set":
      return t.tempo === "quick" ? Math.max(h0, h1) + 0.6 : 5.6;
    case "attack":
      return null;
    case "block":
      return 3.6;
    default:
      return 4.6;
  }
}

export function buildReplay(rally: Rally, setup: MatchSetup, lineups: Record<Side, Lineup> = rally.lineups): Replay {
  const actors = new Map<string, Actor>();
  for (const side of [rally.serving, other(rally.serving)] as Side[])
    for (const p of startingSix(rally, side, lineups[side], setup.rules.liberoCanServe)) {
      const at = side === rally.serving && p.slot === 0 ? serverPoint(side) : slotPoint(side, p.slot);
      actors.set(keyOf(side, p.jersey), { key: keyOf(side, p.jersey), side, jersey: p.jersey, libero: p.libero, frames: [{ t: 0, p: at }], jumps: [] });
    }
  const actor = (side: Side, jersey: number, near: Pt) => {
    const k = keyOf(side, jersey);
    let a = actors.get(k);
    if (!a) {
      // someone the lineup did not have on court (a late sub): bring them in from the free zone
      a = { key: k, side, jersey, libero: false, frames: [{ t: 0, p: fromLocal(side, 9.5, clamp(toLocal(side, near).lateral, 0, 9)) }], jumps: [] };
      actors.set(k, a);
    }
    return a;
  };
  const posAt = (a: Actor) => a.frames[a.frames.length - 1].p;
  /** move so the player arrives at `p` at time `t`, leaving no earlier than `latest` seconds before */
  const moveTo = (a: Actor, p: Pt, t: number, latest = 1.1) => {
    const last = a.frames[a.frames.length - 1];
    const need = clamp(dist(last.p, p) / 5, 0.25, latest);
    const leave = Math.max(last.t, t - need);
    if (leave > last.t) a.frames.push({ t: leave, p: last.p });
    a.frames.push({ t: Math.max(t, leave + 0.01), p });
  };

  const ball: BallSeg[] = [];
  const beats: Beat[] = [];
  let tc = PRE_ROLL;
  let prev: { p: P3; touch: Touch } | null = null;

  rally.touches.forEach((touch, i) => {
    const a = actor(touch.side, touch.jersey, touch.via ?? touch.from ?? touch.to ?? setSpot(touch.side));
    let c: P3;
    switch (touch.skill) {
      case "serve": {
        const at = touch.from ?? serverPoint(touch.side);
        c = { ...at, h: touch.serveType === "float" || touch.serveType === "underhand" ? 2.3 : 2.9 };
        break;
      }
      case "set":
        c = { ...setSpot(touch.side), h: 2.5 };
        break;
      case "attack": {
        const at = touch.via ?? posAt(a);
        c = { ...at, h: touch.tempo === "quick" ? 2.95 : 3.1 };
        break;
      }
      case "block": {
        const y = touch.to?.y ?? posAt(a).y;
        c = { x: touch.side === "home" ? NET_X - 0.25 : NET_X + 0.25, y, h: 2.95 };
        break;
      }
      default: {
        const at = touch.from ?? (prev?.touch.to && prev.touch.skill !== "set" ? prev.touch.to : posAt(a));
        c = { ...at, h: 0.75 };
      }
    }

    if (prev) {
      const dur = flight(prev.touch.skill, prev.touch, prev.p, c);
      ball.push({ t0: tc, t1: tc + dur, from: prev.p, to: c, apex: apexOf(prev.touch.skill, prev.touch, prev.p.h, c.h) });
      tc += dur;
    }

    // bring the player to the contact
    if (touch.skill === "serve") {
      if (c.h > 2.5) a.jumps.push({ t: tc - 0.3, len: 0.7, h: 0.6 });
    } else if (touch.skill === "attack") {
      if (touch.from && dist(touch.from, c) > 0.6) moveTo(a, touch.from, tc - 0.95);
      // the approach: the last three steps into the takeoff spot
      const lastT = a.frames[a.frames.length - 1].t;
      const runFrom = Math.max(lastT, tc - 0.9);
      a.frames.push({ t: runFrom, p: posAt(a) });
      a.frames.push({ t: Math.max(runFrom + 0.05, tc - 0.3), p: c });
      a.jumps.push({ t: tc - 0.35, len: 0.75, h: 0.85 });
      for (const b of touch.blockers ?? []) {
        const ba = actor(other(touch.side), b.jersey, b.at);
        moveTo(ba, b.at, tc - 0.4, 0.9);
        ba.jumps.push({ t: tc - 0.3, len: 0.7, h: 0.7 });
      }
    } else if (touch.skill === "block") {
      if (!a.jumps.some((j) => Math.abs(j.t - (tc - 0.3)) < 0.5)) {
        moveTo(a, c, tc - 0.3, 0.9);
        a.jumps.push({ t: tc - 0.3, len: 0.7, h: 0.7 });
      }
    } else {
      moveTo(a, c, tc);
      if (touch.skill === "set") a.jumps.push({ t: tc - 0.15, len: 0.35, h: 0.2 });
    }
    beats.push({ t: tc, touch: i });
    prev = { p: c, touch };
  });

  // the last flight: to where the ball landed, or where the rally died
  const last = prev as { p: P3; touch: Touch } | null;
  if (last) {
    const t = last.touch;
    let end: Pt;
    if ((t.skill === "serve" || t.skill === "attack") && t.to) end = t.to;
    else if (t.skill === "serve") end = { x: t.side === "home" ? NET_X - 0.3 : NET_X + 0.3, y: last.p.y }; // into the net
    else if (t.skill === "block") end = fromLocal(other(t.side), 2, clamp(toLocal(other(t.side), last.p).lateral, 0.5, 8.5));
    else if (rally.winner === t.side) end = fromLocal(other(t.side), 5, 4.5);
    else {
      // shanked: the ball flies off towards the nearest sideline
      const away = t.side === "home" ? -1 : 1;
      end = { x: clamp(last.p.x + away * 2.5, -2, 20), y: last.p.y < 4.5 ? -1.2 : 10.2 };
    }
    const h = t.skill === "serve" && !t.to ? 1.4 : BALL_R;
    const dur = flight(t.skill, t, last.p, end);
    ball.push({ t0: tc, t1: tc + dur, from: last.p, to: { ...end, h }, apex: apexOf(t.skill, t, last.p.h, h) });
    tc += dur;
    // one small bounce so the landing reads clearly
    const dx = end.x - last.p.x;
    const dy = end.y - last.p.y;
    const L = Math.hypot(dx, dy) || 1;
    const fin = { x: end.x + (dx / L) * 1.2, y: end.y + (dy / L) * 1.2, h: BALL_R };
    ball.push({ t0: tc, t1: tc + 0.6, from: { ...end, h }, to: fin, apex: h > 1 ? null : 0.7 });
    tc += 0.6;
  }

  return { actors: [...actors.values()], ball, beats, duration: tc + TAIL };
}

/** Where a player stands and how high they are off the floor at time t. */
export function actorAt(a: Actor, t: number): { p: Pt; lift: number } {
  const f = a.frames;
  let p = f[0].p;
  if (t >= f[f.length - 1].t) p = f[f.length - 1].p;
  else
    for (let i = 1; i < f.length; i++)
      if (t < f[i].t) {
        const u = smooth(clamp((t - f[i - 1].t) / Math.max(1e-6, f[i].t - f[i - 1].t), 0, 1));
        p = { x: lerp(f[i - 1].p.x, f[i].p.x, u), y: lerp(f[i - 1].p.y, f[i].p.y, u) };
        break;
      }
  let lift = 0;
  for (const j of a.jumps) if (t > j.t && t < j.t + j.len) lift = Math.max(lift, j.h * Math.sin((Math.PI * (t - j.t)) / j.len));
  return { p, lift };
}

/** Where the ball is at time t. Before the serve it sits in the server's hand. */
export function ballAt(r: Replay, t: number): P3 | null {
  if (!r.ball.length) return null;
  if (t <= r.ball[0].t0) return r.ball[0].from;
  for (const s of r.ball) {
    if (t > s.t1) continue;
    const u = clamp((t - s.t0) / Math.max(1e-6, s.t1 - s.t0), 0, 1);
    const base = lerp(s.from.h, s.to.h, u);
    const h = s.apex === null ? base : base + 4 * Math.max(0, s.apex - Math.max(s.from.h, s.to.h)) * u * (1 - u);
    return { x: lerp(s.from.x, s.to.x, u), y: lerp(s.from.y, s.to.y, u), h };
  }
  return r.ball[r.ball.length - 1].to;
}

/** The touch on screen at time t: the latest contact already made. */
export function beatAt(r: Replay, t: number): number {
  let i = -1;
  for (const b of r.beats) if (b.t <= t + 1e-6) i = b.touch;
  return i;
}

/** Role letters (S, L) for everyone in a replay, keyed like its actors. */
export function roleMap(setup: MatchSetup, replay: Replay): Record<string, "S" | "L" | null> {
  return Object.fromEntries(replay.actors.map((a) => [a.key, roleBadge(setup, a.side, a.jersey, a.libero)]));
}
