import {
  other,
  type Lineup,
  type MatchEvent,
  type MatchSetup,
  type RallyReason,
  type Side,
  type Touch,
} from "./types";

export type Score = Record<Side, number>;

export interface Rally {
  index: number;
  set: number;
  scoreBefore: Score;
  serving: Side;
  /** rotation of each team when the rally started (positions[0] = P1) */
  rot: Record<Side, number[]>;
  /** each team's lineup as it stood for this rally: a later substitution changes who the libero replaces from then on only */
  lineups: Record<Side, Lineup>;
  touches: Touch[];
  winner?: Side;
  reason?: RallyReason;
}

export interface SetState {
  n: number;
  firstServer: Side;
  lineups: Record<Side, Lineup>;
  score: Score;
  serving: Side;
  rot: Record<Side, number[]>;
  rallies: Rally[];
  timeouts: Score;
  subs: Score;
  winner?: Side;
}

export interface MatchState {
  setup: MatchSetup;
  sets: SetState[];
  setsWon: Score;
  /** the rally being entered right now; null between sets or after the match */
  rally: Rally | null;
  finished: boolean;
  winner?: Side;
}

const zero = (): Score => ({ home: 0, away: 0 });

/** Rotate one place clockwise: the player in P2 moves to P1 and serves. */
export const rotate = (positions: number[]): number[] => [...positions.slice(1), positions[0]];

export function setTarget(setup: MatchSetup, setNo: number): number {
  const deciding = setNo === setup.rules.setsToWin * 2 - 1;
  return deciding ? setup.rules.decidingSetPoints : setup.rules.pointsPerSet;
}

/**
 * Ids of events still in effect. A "void" cancels its target; voiding a void brings the target back,
 * so an entry that corrects an earlier touch can itself be undone cleanly.
 */
export function activeIds(events: MatchEvent[]): Set<string> {
  const voiders = new Map<string, string[]>();
  for (const e of events) if (e.type === "void") voiders.set(e.target, [...(voiders.get(e.target) ?? []), e.id]);
  const memo = new Map<string, boolean>();
  const active = (id: string, depth = 0): boolean => {
    const m = memo.get(id);
    if (m !== undefined) return m;
    const r = depth > 50 ? true : !(voiders.get(id) ?? []).some((v) => active(v, depth + 1));
    memo.set(id, r);
    return r;
  };
  return new Set(events.filter((e) => active(e.id)).map((e) => e.id));
}

/** The newest entry an undo should cancel, if any. Voids made by undo itself are skipped. */
export function lastUndoable(events: MatchEvent[], act: Set<string> = activeIds(events)): MatchEvent | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (!act.has(e.id) || (e.type === "void" && e.undo)) continue;
    return e;
  }
  return undefined;
}

/** Void events for one undo: the newest entry, including every event entered with it. */
export function undoInputs(events: MatchEvent[]): { type: "void"; target: string; undo: true }[] {
  const act = activeIds(events);
  const last = lastUndoable(events, act);
  if (!last) return [];
  const group = last.g ? events.filter((e) => e.g === last.g && act.has(e.id)) : [last];
  return group.map((e) => ({ type: "void" as const, target: e.id, undo: true as const }));
}

/** The newest touch still in effect, with its event id (for corrections such as turning a serve into an ace). */
export function lastTouchEvent(events: MatchEvent[]): Extract<MatchEvent, { type: "touch" }> | undefined {
  const act = activeIds(events);
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.type === "touch" && act.has(e.id)) return e;
    if (e.type === "rally_end" && act.has(e.id)) return undefined;
  }
  return undefined;
}

/** Rebuild the whole match from the event log. Everything on screen derives from this. */
export function replay(setup: MatchSetup, events: MatchEvent[]): MatchState {
  const s: MatchState = { setup, sets: [], setsWon: zero(), rally: null, finished: false };
  const act = activeIds(events);
  for (const e of events) {
    if (e.type === "void" || !act.has(e.id)) continue;
    apply(s, e);
  }
  return s;
}

function newRally(set: SetState): Rally {
  return {
    index: set.rallies.length,
    set: set.n,
    scoreBefore: { ...set.score },
    serving: set.serving,
    rot: { home: [...set.rot.home], away: [...set.rot.away] },
    lineups: set.lineups,
    touches: [],
  };
}

function apply(s: MatchState, e: MatchEvent): void {
  const set = s.sets.at(-1);
  switch (e.type) {
    case "set_start": {
      if (s.finished) return;
      const ns: SetState = {
        n: e.set,
        firstServer: e.firstServer,
        lineups: e.lineups,
        score: zero(),
        serving: e.firstServer,
        rot: { home: [...e.lineups.home.positions], away: [...e.lineups.away.positions] },
        rallies: [],
        timeouts: zero(),
        subs: zero(),
      };
      s.sets.push(ns);
      s.rally = newRally(ns);
      return;
    }
    case "touch": {
      if (!s.rally) return;
      s.rally.touches.push(e.touch);
      return;
    }
    case "rally_end": {
      if (!set || !s.rally || set.winner) return;
      const w = e.winner;
      s.rally.winner = w;
      s.rally.reason = e.reason;
      set.rallies.push(s.rally);
      set.score[w] += 1;
      if (w !== set.serving) {
        // side-out: the receiving team wins the right to serve and rotates
        set.rot[w] = rotate(set.rot[w]);
        set.serving = w;
      }
      if (!endSetIfWon(s, set)) s.rally = newRally(set);
      return;
    }
    case "sub": {
      if (!set) return;
      const pos = set.rot[e.side];
      const i = pos.indexOf(e.out);
      if (i < 0) return;
      pos[i] = e.in;
      set.subs[e.side] += 1;
      const lu = set.lineups[e.side];
      if (lu.liberoReplaces.includes(e.out)) {
        set.lineups = {
          ...set.lineups,
          [e.side]: { ...lu, liberoReplaces: lu.liberoReplaces.map((j) => (j === e.out ? e.in : j)) },
        };
      }
      if (s.rally) {
        s.rally.rot[e.side] = [...pos];
        s.rally.lineups = set.lineups;
      }
      return;
    }
    case "timeout": {
      if (set) set.timeouts[e.side] += 1;
      return;
    }
    case "rotation_fix": {
      if (!set) return;
      set.rot[e.side] = [...e.positions];
      if (s.rally) s.rally.rot[e.side] = [...e.positions];
      return;
    }
    case "score_fix": {
      if (!set || set.winner) return;
      set.score = { home: e.home, away: e.away };
      if (e.serving) set.serving = e.serving;
      // a corrected score can finish the set, just as a rally would
      if (endSetIfWon(s, set)) return;
      if (s.rally) {
        s.rally.scoreBefore = { ...set.score };
        s.rally.serving = set.serving;
      }
      return;
    }
  }
}

export const currentSet = (s: MatchState): SetState | undefined => s.sets.at(-1);

/** Who serves the rally being entered: the player in P1, or the libero in their place where the rules allow it. */
export function currentServer(s: MatchState): { side: Side; jersey: number } | null {
  const set = currentSet(s);
  if (!set || !s.rally) return null;
  const p1 = onCourt(s, set.serving).find((p) => p.slot === 0);
  return { side: set.serving, jersey: p1?.jersey ?? set.rot[set.serving][0] };
}

export interface OnCourtPlayer {
  jersey: number;
  /** 0 = P1 ... 5 = P6 */
  slot: number;
  isLibero: boolean;
  /** the player the libero is in for */
  replaces?: number;
}

/** The six players actually on court for a side, with the libero swapped in for back-row middles. */
export function onCourt(s: MatchState, side: Side): OnCourtPlayer[] {
  const set = currentSet(s);
  if (!set) return [];
  const lu = set.lineups[side];
  const lib = lu.liberos[0];
  const serving = set.serving === side;
  return set.rot[side].map((jersey, slot) => {
    const backRow = slot === 0 || slot === 4 || slot === 5;
    const blockedFromServing = slot === 0 && serving && !s.setup.rules.liberoCanServe;
    if (lib !== undefined && backRow && !blockedFromServing && lu.liberoReplaces.includes(jersey)) {
      return { jersey: lib, slot, isLibero: true, replaces: jersey };
    }
    return { jersey, slot, isLibero: false };
  });
}

/** Ends the set (and maybe the match) when a side has reached the target with a two-point lead. */
function endSetIfWon(s: MatchState, set: SetState): boolean {
  const target = setTarget(s.setup, set.n);
  const w = SIDES_BY_SCORE(set.score).find((side) => set.score[side] >= target && set.score[side] - set.score[other(side)] >= 2);
  if (!w) return false;
  set.winner = w;
  s.setsWon[w] += 1;
  s.rally = null;
  if (s.setsWon[w] >= s.setup.rules.setsToWin) {
    s.finished = true;
    s.winner = w;
  }
  return true;
}
const SIDES_BY_SCORE = (score: Score): Side[] => (score.home >= score.away ? ["home", "away"] : ["away", "home"]);

export const isFrontSlot = (slot: number) => slot === 1 || slot === 2 || slot === 3;

/**
 * Rotation number named by the setter's position (rotation 1 = setter in P1). With no setter on court (the setter
 * was substituted, or nobody is listed as one), it follows the seat the starting setter (or the first-listed
 * starter) began the set in: substitutes take over a seat, so counting how far the team has rotated since the set
 * started finds that seat whoever sits in it now.
 */
export function rotationNumber(setup: MatchSetup, side: Side, rot: number[], lineup: Lineup): number {
  const setter = setup[side].roster.find((p) => p.position === "S" && rot.includes(p.jersey));
  if (setter) return rot.indexOf(setter.jersey) + 1;
  const start = lineup.positions;
  const n = rot.length || 6;
  // how many places the team has rotated: the shift that lines up the most unchanged players
  let turns = 0;
  let best = -1;
  for (let k = 0; k < n; k++) {
    const same = rot.filter((j, i) => j === start[(i + k) % n]).length;
    if (same > best) [best, turns] = [same, k];
  }
  const seatAtStart = Math.max(0, start.findIndex((j) => setup[side].roster.some((p) => p.jersey === j && p.position === "S")));
  return ((seatAtStart - turns + n) % n) + 1;
}

export function setterOnCourt(s: MatchState, side: Side): number | undefined {
  const set = currentSet(s);
  if (!set) return undefined;
  return s.setup[side].roster.find((p) => p.position === "S" && set.rot[side].includes(p.jersey))?.jersey;
}

export function positionOf(setup: MatchSetup, side: Side, jersey: number) {
  return setup[side].roster.find((p) => p.jersey === jersey)?.position ?? null;
}

/** The letter on a player's token for the roles a coach looks for first: S for the setter, L for a libero. */
export function roleBadge(setup: MatchSetup, side: Side, jersey: number, libero = false): "S" | "L" | null {
  const pos = positionOf(setup, side, jersey);
  if (libero || pos === "L") return "L";
  return pos === "S" ? "S" : null;
}
