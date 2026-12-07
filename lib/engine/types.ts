// Core domain types for the scouting engine. Pure data: no React, no DB.

export type Side = "home" | "away";
export const other = (s: Side): Side => (s === "home" ? "away" : "home");
export const SIDES: Side[] = ["home", "away"];

export type Skill = "serve" | "receive" | "set" | "attack" | "block" | "dig" | "freeball";

/** DataVolley-style grade: # perfect/point, + good, ! ok, - poor, / very poor or blocked, = error */
export type Grade = "#" | "+" | "!" | "-" | "/" | "=";
export const GRADES: Grade[] = ["#", "+", "!", "-", "/", "="];

export type Position = "S" | "OH" | "MB" | "OPP" | "L" | "DS";
export const POSITIONS: Position[] = ["S", "OH", "MB", "OPP", "L", "DS"];

export type ServeType = "float" | "jump" | "jumpfloat" | "underhand";
export type Tempo = "quick" | "high";

/**
 * Court point in metres, in one canonical frame for the whole match:
 * home half x 0..9, away half x 9..18, net at x = 9, sidelines at y = 0 and y = 9.
 * Home players face +x, so their left sideline is y = 0. Away players face -x, so their left is y = 9.
 * Screens map this frame however they like (vertical on phones, flipped, etc.).
 */
export interface Pt {
  x: number;
  y: number;
}

export interface BlockerAt {
  jersey: number;
  at: Pt;
}

export interface Touch {
  side: Side;
  jersey: number;
  skill: Skill;
  grade?: Grade;
  /** true when the app filled the grade in from what happened, not the coach */
  gradeInferred?: boolean;
  /** start of the action: approach start for an attack, contact point for a serve */
  from?: Pt;
  /** takeoff point for an attack */
  via?: Pt;
  /** where the ball went */
  to?: Pt;
  tempo?: Tempo;
  combo?: string;
  blockers?: BlockerAt[];
  serveType?: ServeType;
}

/** positions[0] is P1 (server) ... positions[5] is P6 */
export interface Lineup {
  positions: number[];
  liberos: number[];
  /** jerseys the libero comes on for when they rotate to the back row (usually the middles) */
  liberoReplaces: number[];
}

export interface RuleSet {
  name: string;
  setsToWin: number;
  pointsPerSet: number;
  decidingSetPoints: number;
  subsPerSet: number;
  timeoutsPerSet: number;
  liberoCanServe: boolean;
}

export const RULES: Record<string, RuleSet> = {
  FIVB: { name: "FIVB", setsToWin: 3, pointsPerSet: 25, decidingSetPoints: 15, subsPerSet: 6, timeoutsPerSet: 2, liberoCanServe: false },
  NCAA: { name: "NCAA", setsToWin: 3, pointsPerSet: 25, decidingSetPoints: 15, subsPerSet: 15, timeoutsPerSet: 2, liberoCanServe: true },
  "Best of 3": { name: "Best of 3", setsToWin: 2, pointsPerSet: 25, decidingSetPoints: 15, subsPerSet: 6, timeoutsPerSet: 2, liberoCanServe: false },
};

export interface RosterPlayer {
  jersey: number;
  name?: string | null;
  position?: Position | null;
}

export interface TeamSetup {
  name: string;
  roster: RosterPlayer[];
}

export interface MatchSetup {
  home: TeamSetup;
  away: TeamSetup;
  rules: RuleSet;
}

export type RallyReason =
  | "kill"
  | "ace"
  | "block"
  | "attack_error"
  | "serve_error"
  /** the pass failed: counted as the server's ace everywhere (see isAce) */
  | "reception_error"
  | "fault"
  | "other";

interface EventBase {
  id: string;
  /** ISO time the event was recorded (used later to line up with video) */
  t: string;
  /** events entered together share a group, so one undo removes the whole entry */
  g?: string;
}

export type MatchEvent = EventBase &
  (
    | { type: "set_start"; set: number; lineups: Record<Side, Lineup>; firstServer: Side }
    | { type: "touch"; touch: Touch }
    | { type: "rally_end"; winner: Side; reason: RallyReason }
    | { type: "sub"; side: Side; out: number; in: number }
    | { type: "timeout"; side: Side }
    | { type: "rotation_fix"; side: Side; positions: number[] }
    /** a corrected score for the current set, and who serves next when that was wrong too */
    | { type: "score_fix"; home: number; away: number; serving?: Side }
    | { type: "void"; target: string; /** set on voids made by the undo button; those are never undone again */ undo?: boolean }
  );

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type EventInput = DistributiveOmit<MatchEvent, "id" | "t">;

export function makeEvent(input: EventInput, now: Date = new Date(), g?: string): MatchEvent {
  return { ...input, id: crypto.randomUUID(), t: now.toISOString(), ...(g ? { g } : {}) } as MatchEvent;
}

/** Several events entered by one gesture: they undo together. */
export function makeBatch(inputs: EventInput[], now: Date = new Date()): MatchEvent[] {
  const g = inputs.length > 1 ? crypto.randomUUID() : undefined;
  return inputs.map((i) => makeEvent(i, now, g));
}

/** One rule for aces: the serve scored outright, or the receiver could not keep it in play (a shanked pass). */
export const isAce = (reason: RallyReason | undefined) => reason === "ace" || reason === "reception_error";

/** Grades in words, per skill, for anything a coach reads (rally text, CSV): the symbols are scouting shorthand. */
const PASS_WORDS: Record<Grade, string> = { "#": "perfect", "+": "good", "!": "OK", "-": "poor", "/": "overpass", "=": "error" };
export const GRADE_WORDS: Record<Skill, Record<Grade, string>> = {
  serve: { "#": "ace", "+": "tough", "!": "in play", "-": "easy", "/": "overpass forced", "=": "error" },
  receive: PASS_WORDS,
  dig: PASS_WORDS,
  freeball: PASS_WORDS,
  set: PASS_WORDS,
  attack: { "#": "kill", "+": "strong", "!": "covered", "-": "dug", "/": "blocked", "=": "error" },
  block: { "#": "stuff", "+": "touch", "!": "touch", "-": "touch", "/": "touch", "=": "error" },
};
export const gradeWord = (skill: Skill, grade: Grade | undefined) => (grade ? GRADE_WORDS[skill][grade] : "");
/** What each skill is called on screen. */
export const SKILL_NAME: Record<Skill, string> = { serve: "serve", receive: "pass", set: "set", attack: "attack", block: "block", dig: "dig", freeball: "free ball" };
