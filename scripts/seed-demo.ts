/**
 * Demo data for trying the app: three teams with full rosters, two finished matches and one live match,
 * played rally by rally through the real match engine so every stat, chart and tendency is consistent.
 *
 *   pnpm db:seed-demo "<name or email>"     (no argument: the only account, if there is just one)
 *   pnpm db:seed-demo "<name or email>" --reset   (removes this script's demo teams and matches first)
 */
import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";
import { and, eq, ilike, inArray, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../lib/db/schema";
import { clamp, dist, fromLocal, slotPoint, serverPoint } from "../lib/engine/court";
import { currentServer, isFrontSlot, onCourt, positionOf, replay, setterOnCourt, type MatchState, type OnCourtPlayer } from "../lib/engine/engine";
import { other, RULES, type EventInput, type Grade, type Lineup, type MatchEvent, type MatchSetup, type Position, type Pt, type Side, type Tempo, type Touch } from "../lib/engine/types";

config({ path: ".env.local", quiet: true });
const db = drizzle(neon(process.env.DATABASE_URL!), { schema });

// ---------------------------------------------------------------- random, seeded so runs repeat
let seed = 20261206;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a: number, b: number) => a + rnd() * (b - a);
const noise = (s: number) => (rnd() + rnd() + rnd() - 1.5) * s;
function pick<T extends string>(w: Partial<Record<T, number>>): T {
  const entries = Object.entries(w) as [T, number][];
  let r = rnd() * entries.reduce((a, [, v]) => a + v, 0);
  for (const [k, v] of entries) if ((r -= v) <= 0) return k;
  return entries[0][0];
}

// ---------------------------------------------------------------- teams and their habits
type Role = "OH" | "MB" | "OPP" | "Pipe" | "BackR" | "Dump";
interface Profile {
  name: string;
  short: string;
  color: string;
  own: boolean;
  roster: [number, Position, string][];
  starters: { S: number; OH: [number, number]; MB: [number, number]; OPP: number; L: number };
  strength: number; // base kill rate
  pass: Partial<Record<Grade, number>>;
  serveZones: Partial<Record<"1" | "5" | "6" | "7" | "9" | "short", number>>;
  setGood: Partial<Record<Role, number>>;
  setPoor: Partial<Record<Role, number>>;
  /** at 20+ points the setter goes to this player when they are in the front row */
  closer?: number;
  /** per player: chance of hitting cross / line / tip */
  shots: Record<number, { cross: number; line: number; tip: number }>;
}

const TEAMS: Profile[] = [
  {
    name: "Lions",
    short: "LIONS",
    color: "#0d1b33",
    own: true,
    roster: [
      [1, "S", "Asha Perera"], [7, "OH", "Ben Silva"], [12, "MB", "Chen Wei"], [4, "OPP", "Dev Kumar"],
      [9, "OH", "Eli Fernando"], [15, "MB", "Faiz Ali"], [5, "L", "Gus Mendis"], [20, "OH", "Hari Nair"],
      [18, "MB", "Ivan Costa"], [11, "S", "Jay Rao"], [3, "DS", "Kavi Jayasuriya"], [22, "OPP", "Leo Park"],
    ],
    starters: { S: 1, OH: [7, 9], MB: [12, 15], OPP: 4, L: 5 },
    strength: 0.47,
    pass: { "#": 0.26, "+": 0.34, "!": 0.2, "-": 0.14, "=": 0.06 },
    serveZones: { "1": 2, "5": 3, "6": 2, "7": 1, short: 1 },
    setGood: { OH: 0.36, MB: 0.28, OPP: 0.22, Pipe: 0.12, Dump: 0.02 },
    setPoor: { OH: 0.55, OPP: 0.4, Pipe: 0.05 },
    shots: { 7: { cross: 0.55, line: 0.3, tip: 0.15 }, 4: { cross: 0.4, line: 0.5, tip: 0.1 } },
  },
  {
    name: "City Hawks",
    short: "HAWKS",
    color: "#d7263d",
    own: false,
    roster: [
      [3, "S", "Nimal Dias"], [8, "OH", "Omar Haddad"], [11, "MB", "Pavel Novak"], [2, "OPP", "Quinn Lee"],
      [14, "OH", "Ravi Shah"], [6, "MB", "Sam Okafor"], [10, "L", "Tariq Aziz"], [17, "OH", "Uma Bose"],
      [19, "MB", "Victor Hugo"], [21, "DS", "Wes Tan"], [5, "S", "Xavi Ruiz"], [13, "OPP", "Yusuf Khan"],
    ],
    starters: { S: 3, OH: [8, 14], MB: [11, 6], OPP: 2, L: 10 },
    strength: 0.45,
    pass: { "#": 0.22, "+": 0.33, "!": 0.22, "-": 0.16, "=": 0.07 },
    serveZones: { "1": 4, "5": 1, "6": 1, short: 1 },
    // the scouting story: #8 is their go-to, especially late, and he loves the cross
    setGood: { OH: 0.48, MB: 0.18, OPP: 0.2, Pipe: 0.14 },
    setPoor: { OH: 0.68, OPP: 0.3, Pipe: 0.02 },
    closer: 8,
    shots: { 8: { cross: 0.74, line: 0.16, tip: 0.1 }, 2: { cross: 0.3, line: 0.6, tip: 0.1 }, 14: { cross: 0.5, line: 0.25, tip: 0.25 } },
  },
  {
    name: "Harbour Sharks",
    short: "SHARKS",
    color: "#0a8f5a",
    own: false,
    roster: [
      [6, "S", "Aaron Wu"], [10, "OH", "Bilal Raza"], [1, "MB", "Carlos Mena"], [9, "OPP", "Dinesh Rao"],
      [16, "OH", "Ethan Cole"], [4, "MB", "Felix Brandt"], [2, "L", "Gio Russo"], [7, "OH", "Hamid Noor"],
      [12, "MB", "Isaac Moyo"], [15, "DS", "Jon Ellis"], [3, "S", "Kenji Sato"], [23, "OPP", "Liam Ward"],
    ],
    starters: { S: 6, OH: [10, 16], MB: [1, 4], OPP: 9, L: 2 },
    strength: 0.42,
    pass: { "#": 0.2, "+": 0.32, "!": 0.24, "-": 0.17, "=": 0.07 },
    serveZones: { "5": 2, "6": 3, "9": 1, short: 2 },
    // their setter loves the middle off a good pass
    setGood: { OH: 0.3, MB: 0.4, OPP: 0.2, Pipe: 0.1 },
    setPoor: { OH: 0.5, OPP: 0.45, MB: 0.05 },
    shots: { 10: { cross: 0.45, line: 0.25, tip: 0.3 }, 9: { cross: 0.55, line: 0.4, tip: 0.05 } },
  },
];

const lineupOf = (p: Profile): Lineup => ({
  positions: [p.starters.S, p.starters.OH[0], p.starters.MB[0], p.starters.OPP, p.starters.OH[1], p.starters.MB[1]],
  liberos: [p.starters.L],
  liberoReplaces: [...p.starters.MB],
});

// ---------------------------------------------------------------- one match, rally by rally
interface Sim {
  setup: MatchSetup;
  prof: Record<Side, Profile>;
  events: MatchEvent[];
  clock: number;
}

function push(sim: Sim, inputs: EventInput[], gapSec = 2) {
  const g = inputs.length > 1 ? crypto.randomUUID() : undefined;
  for (const i of inputs) {
    sim.clock += gapSec * 1000;
    sim.events.push({ ...i, id: crypto.randomUUID(), t: new Date(sim.clock).toISOString(), ...(g ? { g } : {}) } as MatchEvent);
  }
}

const pt = (side: Side, depth: number, lateral: number): Pt => fromLocal(side, depth, lateral);

function serveTarget(sim: Sim, server: Side): Pt {
  const R = other(server);
  const z = pick(sim.prof[server].serveZones);
  const spot: Record<string, [number, number]> = { "1": [7.5, 7.8], "5": [7.5, 1.2], "6": [7.5, 4.5], "7": [4.5, 1.5], "9": [4.5, 7.5], short: [2, 4.5] };
  const [d, l] = spot[z];
  return pt(R, clamp(d + noise(1.2), 0.5, 8.8), clamp(l + noise(1.2), 0.3, 8.7));
}

function nearest(players: OnCourtPlayer[], side: Side, p: Pt) {
  return players.reduce((b, c) => (dist(slotPoint(side, c.slot), p) < dist(slotPoint(side, b.slot), p) ? c : b));
}

const ATTACK_SPOT: Record<Role, { via: [number, number]; from: [number, number]; tempo: Tempo }> = {
  OH: { via: [0.6, 0.9], from: [4.2, -0.4], tempo: "high" },
  MB: { via: [0.5, 4.0], from: [3.0, 5.2], tempo: "quick" },
  OPP: { via: [0.6, 8.1], from: [4.2, 9.4], tempo: "high" },
  Pipe: { via: [3.5, 4.5], from: [6.5, 4.6], tempo: "quick" },
  BackR: { via: [3.6, 7.6], from: [6.5, 8.2], tempo: "high" },
  Dump: { via: [0.4, 6.0], from: [0.8, 6.0], tempo: "quick" },
};

function chooseAttacker(sim: Sim, s: MatchState, A: Side, good: boolean, setter: number | undefined, exclude: number | undefined) {
  const court = onCourt(s, A).filter((p) => !p.isLibero && p.jersey !== exclude);
  const options: Partial<Record<Role, OnCourtPlayer>> = {};
  for (const p of court) {
    const pos = positionOf(sim.setup, A, p.jersey);
    const front = isFrontSlot(p.slot);
    if (p.jersey === setter) {
      if (front) options.Dump = p;
      continue;
    }
    if (front && (pos === "OH" || pos === "DS")) options.OH ??= p;
    if (front && pos === "MB") options.MB ??= p;
    if (front && pos === "OPP") options.OPP ??= p;
    if (!front && pos === "OH") options.Pipe ??= p;
    if (!front && pos === "OPP") options.BackR ??= p;
  }
  const prof = sim.prof[A];
  const set = s.sets.at(-1)!;
  const late = Math.max(set.score.home, set.score.away) >= 20;
  if (late && prof.closer !== undefined && rnd() < 0.6) {
    const c = court.find((p) => p.jersey === prof.closer);
    if (c) return { role: (isFrontSlot(c.slot) ? "OH" : "Pipe") as Role, p: c };
  }
  const weights: Partial<Record<Role, number>> = {};
  for (const [r, w] of Object.entries(good ? prof.setGood : prof.setPoor) as [Role, number][]) if (options[r]) weights[r] = w;
  if (!Object.keys(weights).length) {
    const any = court.find((p) => isFrontSlot(p.slot) && p.jersey !== setter) ?? court[0];
    return { role: "OH" as Role, p: any };
  }
  const role = pick(weights);
  return { role, p: options[role]! };
}

/** Plays one rally to its end. Returns false if the match is over. */
function playRally(sim: Sim) {
  let s = replay(sim.setup, sim.events);
  if (s.finished || !s.rally) return false;
  const server = currentServer(s)!;
  const S = server.side;
  const R = other(S);

  if (rnd() < 0.015) {
    push(sim, [{ type: "rally_end", winner: rnd() < 0.5 ? S : R, reason: "fault" }], between(20, 35));
    return true;
  }

  // serve
  const to = serveTarget(sim, S);
  const serveRoll = rnd();
  if (serveRoll < 0.08) {
    const out = pt(R, between(9.2, 10.2), between(0, 9));
    push(sim, [{ type: "touch", touch: { side: S, jersey: server.jersey, skill: "serve", from: serverPoint(S), to: out, grade: "=" } }, { type: "rally_end", winner: R, reason: "serve_error" }], between(20, 35));
    return true;
  }
  if (serveRoll < 0.14) {
    push(sim, [{ type: "touch", touch: { side: S, jersey: server.jersey, skill: "serve", from: serverPoint(S), to, grade: "#" } }, { type: "rally_end", winner: S, reason: "ace" }], between(20, 35));
    return true;
  }
  const receivers = onCourt(s, R).filter((p) => p.jersey !== setterOnCourt(s, R) && (!isFrontSlot(p.slot) || positionOf(sim.setup, R, p.jersey) === "OH"));
  const passer = nearest(receivers.length ? receivers : onCourt(s, R), R, to);
  const passGrade = pick(sim.prof[R].pass);
  if (passGrade === "=") {
    push(sim, [
      { type: "touch", touch: { side: S, jersey: server.jersey, skill: "serve", from: serverPoint(S), to, grade: "#" } },
      { type: "touch", touch: { side: R, jersey: passer.jersey, skill: "receive", grade: "=", from: to } },
      { type: "rally_end", winner: S, reason: "reception_error" },
    ], between(20, 35));
    return true;
  }
  push(sim, [{ type: "touch", touch: { side: S, jersey: server.jersey, skill: "serve", from: serverPoint(S), to, grade: passGrade === "#" ? "-" : passGrade === "-" ? "+" : "!", gradeInferred: true } }], between(20, 35));
  push(sim, [{ type: "touch", touch: { side: R, jersey: passer.jersey, skill: "receive", grade: passGrade, from: to } }]);

  // attack exchanges
  let A = R;
  let quality: Grade = passGrade;
  let lastToucher = passer.jersey;
  for (let n = 0; n < 9; n++) {
    s = replay(sim.setup, sim.events);
    const good = quality === "#" || quality === "+";
    const setter = setterOnCourt(s, A);
    const { role, p } = chooseAttacker(sim, s, A, good, setter, undefined);
    const spot = ATTACK_SPOT[role];
    const via = pt(A, clamp(spot.via[0] + noise(0.25), 0.3, 4), clamp(spot.via[1] + noise(0.5), 0.2, 8.8));
    const from = pt(A, clamp(spot.from[0] + noise(0.4), 0.5, 8), clamp(spot.from[1] + noise(0.5), -0.6, 9.6));
    const D = other(A);
    const pre: EventInput[] = [];
    if (setter !== undefined && setter !== lastToucher && setter !== p.jersey) pre.push({ type: "touch", touch: { side: A, jersey: setter, skill: "set", to: via } });

    // block
    const front = onCourt(s, D).filter((q) => isFrontSlot(q.slot) && !q.isLibero);
    const nBlock = spot.tempo === "quick" ? (rnd() < 0.7 ? 1 : 2) : role === "Dump" ? 1 : pick({ "1": 0.2, "2": 0.55, "3": 0.25 }) === "1" ? 1 : rnd() < 0.69 ? 2 : 3;
    const byClose = [...front].sort((a, b) => Math.abs(slotPoint(D, a.slot).y - via.y) - Math.abs(slotPoint(D, b.slot).y - via.y));
    const offsets = [0, 0.95, -0.95];
    const blockers = byClose.slice(0, Math.min(nBlock, byClose.length)).map((b, i) => ({
      jersey: b.jersey,
      at: { x: D === "home" ? 8.55 : 9.45, y: clamp(via.y + offsets[i] + noise(0.15), 0.4, 8.6) },
    }));

    // where it goes
    const shots = sim.prof[A].shots[p.jersey] ?? { cross: 0.55, line: 0.3, tip: 0.15 };
    const dir = pick(shots);
    const into = (depth: number, y: number): Pt => ({ x: D === "home" ? 9 - depth : 9 + depth, y: clamp(y, 0.2, 8.8) });
    let land =
      dir === "line" ? into(between(4, 8.6), via.y + noise(0.7)) : dir === "cross" ? into(between(2.5, 7.5), 9 - via.y + noise(1.2)) : into(between(0.8, 2.6), via.y + noise(1.4));

    // result
    const qBonus = { "#": 0.08, "+": 0.03, "!": -0.06, "-": -0.13, "/": -0.15, "=": 0 }[quality] ?? 0;
    const kill = clamp(sim.prof[A].strength + qBonus - 0.05 * (blockers.length - 1) + (spot.tempo === "quick" ? 0.05 : 0) + (dir === "tip" ? -0.08 : 0), 0.15, 0.75);
    const blocked = 0.03 + 0.03 * blockers.length;
    const outcome = n >= 8 ? "kill" : pick({ kill, error: 0.09, blocked, covered: 0.05, dug: Math.max(0.05, 1 - kill - 0.09 - blocked - 0.05) });
    if (outcome === "error") land = rnd() < 0.5 ? into(between(9.3, 10.4), land.y) : { x: land.x, y: land.y < 4.5 ? between(-1, -0.3) : between(9.3, 10) };
    const grade: Grade = { kill: "#", error: "=", blocked: "/", covered: "!", dug: "-" }[outcome] as Grade;
    const attack: Touch = { side: A, jersey: p.jersey, skill: "attack", grade, gradeInferred: true, from, via, to: land, tempo: spot.tempo, blockers };

    if (outcome === "kill") {
      push(sim, [...pre, { type: "touch", touch: attack }, { type: "rally_end", winner: A, reason: "kill" }]);
      return true;
    }
    if (outcome === "error") {
      push(sim, [...pre, { type: "touch", touch: attack }, { type: "rally_end", winner: D, reason: "attack_error" }]);
      return true;
    }
    if (outcome === "blocked") {
      const stuff = blockers.length ? blockers.reduce((b, c) => (Math.abs(c.at.y - via.y) < Math.abs(b.at.y - via.y) ? c : b)).jersey : front[0].jersey;
      push(sim, [...pre, { type: "touch", touch: { ...attack, to: via } }, { type: "touch", touch: { side: D, jersey: stuff, skill: "block", grade: "#", to: via } }, { type: "rally_end", winner: D, reason: "block" }]);
      return true;
    }
    if (outcome === "covered") {
      push(sim, [...pre, { type: "touch", touch: { ...attack, to: via } }]);
      quality = "-";
      lastToucher = p.jersey;
      continue;
    }
    // dug
    const defenders = onCourt(s, D).filter((q) => !blockers.some((b) => b.jersey === q.jersey));
    const digger = nearest(defenders.length ? defenders : onCourt(s, D), D, land);
    const digGrade = pick<Grade>({ "+": 0.3, "!": 0.32, "-": 0.28, "=": 0.1 });
    if (digGrade === "=") {
      push(sim, [...pre, { type: "touch", touch: { ...attack, grade: "#" } }, { type: "touch", touch: { side: D, jersey: digger.jersey, skill: "dig", grade: "=", from: land } }, { type: "rally_end", winner: A, reason: "kill" }]);
      return true;
    }
    push(sim, [...pre, { type: "touch", touch: attack }]);
    push(sim, [{ type: "touch", touch: { side: D, jersey: digger.jersey, skill: "dig", grade: digGrade, from: land } }]);
    A = D;
    quality = digGrade;
    lastToucher = digger.jersey;
  }
  return true;
}

function simulate(home: Profile, away: Profile, start: Date, stopWhen?: (s: MatchState) => boolean) {
  const setup: MatchSetup = {
    home: { name: home.name, roster: home.roster.map(([jersey, position, name]) => ({ jersey, position, name })) },
    away: { name: away.name, roster: away.roster.map(([jersey, position, name]) => ({ jersey, position, name })) },
    rules: RULES.FIVB,
  };
  const sim: Sim = { setup, prof: { home, away }, events: [], clock: start.getTime() };
  let lastRun: { side: Side; n: number } = { side: "home", n: 0 };
  for (let guard = 0; guard < 600; guard++) {
    const s = replay(setup, sim.events);
    if (s.finished || stopWhen?.(s)) break;
    if (!s.rally) {
      const n = s.sets.length + 1;
      const firstServer: Side = n === 5 ? (rnd() < 0.5 ? "home" : "away") : n % 2 ? "home" : "away";
      push(sim, [{ type: "set_start", set: n, lineups: { home: lineupOf(home), away: lineupOf(away) }, firstServer }], n === 1 ? 0 : 240);
      // one tactical sub for the home side in set 3
      if (n === 3) push(sim, [{ type: "sub", side: "home", out: home.starters.OPP, in: home.roster.find(([j, pos]) => pos === "OPP" && j !== home.starters.OPP)![0] }], 5);
      continue;
    }
    // timeouts: called after the other side scores three in a row
    const set = s.sets.at(-1)!;
    const last = set.rallies.at(-1);
    if (last?.winner) {
      lastRun = last.winner === lastRun.side ? { side: last.winner, n: lastRun.n + 1 } : { side: last.winner, n: 1 };
      const caller = other(lastRun.side);
      if (lastRun.n === 3 && set.timeouts[caller] < setup.rules.timeoutsPerSet && rnd() < 0.6) push(sim, [{ type: "timeout", side: caller }], 10);
    }
    playRally(sim);
  }
  return { setup, events: sim.events, state: replay(setup, sim.events) };
}

// ---------------------------------------------------------------- write it to the database
async function main() {
  const args = process.argv.slice(2);
  const reset = args.includes("--reset");
  const who = args.find((a) => !a.startsWith("--"));
  const users = who
    ? await db.select().from(schema.user).where(or(ilike(schema.user.email, who), ilike(schema.user.name, `%${who}%`)))
    : await db.select().from(schema.user);
  if (users.length !== 1) {
    console.error(users.length ? `Matched ${users.length} accounts. Pass a fuller name or the email.` : "No account matched.");
    process.exit(1);
  }
  const u = users[0];
  const names = TEAMS.map((t) => t.name);
  const existing = await db.select().from(schema.team).where(and(eq(schema.team.userId, u.id), inArray(schema.team.name, names)));
  if (existing.length) {
    if (!reset) {
      console.error(`${u.name} already has demo teams (${existing.map((t) => t.name).join(", ")}). Run again with --reset to replace them.`);
      process.exit(1);
    }
    const ids = existing.map((t) => t.id);
    await db.delete(schema.match).where(and(eq(schema.match.userId, u.id), or(inArray(schema.match.homeTeamId, ids), inArray(schema.match.awayTeamId, ids))));
    await db.delete(schema.team).where(inArray(schema.team.id, ids));
  }

  const teamId: Record<string, string> = {};
  for (const t of TEAMS) {
    const [row] = await db
      .insert(schema.team)
      .values({ userId: u.id, name: t.name, shortName: t.short, color: t.color, isOwn: t.own, notes: t.own ? null : "Demo scouting data" })
      .returning({ id: schema.team.id });
    teamId[t.name] = row.id;
    await db.insert(schema.player).values(t.roster.map(([jersey, position, name]) => ({ teamId: row.id, userId: u.id, jersey, name, position })));
  }

  const [lions, hawks, sharks] = TEAMS;
  const day = (n: number, h: number) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    d.setHours(h, 0, 0, 0);
    return d;
  };
  const plan = [
    { home: lions, away: hawks, at: day(9, 18), venue: "City Sports Arena", stop: undefined },
    { home: hawks, away: sharks, at: day(4, 17), venue: "Harbour Indoor Centre", stop: undefined },
    // live: stopped part-way through set 2 so you can carry on entering rallies
    { home: lions, away: sharks, at: day(0, 9), venue: "Home gym", stop: (s: MatchState) => s.sets.length === 2 && s.sets[1].score.home + s.sets[1].score.away >= 23 },
  ];
  for (const m of plan) {
    const { setup, events, state } = simulate(m.home, m.away, m.at, m.stop);
    const summary = { setsWon: state.setsWon, sets: state.sets.filter((x) => x.winner).map((x) => [x.score.home, x.score.away] as [number, number]) };
    const [row] = await db
      .insert(schema.match)
      .values({ userId: u.id, homeTeamId: teamId[m.home.name], awayTeamId: teamId[m.away.name], setup, venue: m.venue, playedAt: m.at, status: state.finished ? "finished" : "live", summary })
      .returning({ id: schema.match.id });
    const rows = events.map((e, i) => ({ id: e.id, matchId: row.id, userId: u.id, seq: i, type: e.type, payload: e, t: new Date(e.t) }));
    for (let i = 0; i < rows.length; i += 400) await db.insert(schema.matchEvent).values(rows.slice(i, i + 400));
    const live = state.sets.at(-1)!;
    console.log(
      `${m.home.name} vs ${m.away.name}: ${state.finished ? "final" : "live"} ${state.setsWon.home}-${state.setsWon.away}` +
        ` (${state.sets.map((x) => `${x.score.home}-${x.score.away}`).join(", ")})${state.finished ? "" : `, set ${live.n} in progress`} · ${events.length} events`,
    );
  }
  console.log(`Done: 3 teams, 3 matches for ${u.name}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
