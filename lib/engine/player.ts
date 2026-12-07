import { clamp, zoneOf } from "./court";
import { directions, serveZones, type Attack, type CourtTime, type Reception, type Serve, type Shot } from "./report";
import { PASS_RATING, type PlayerStats } from "./stats";
import type { Grade } from "./types";

// One player's serving, attacking and passing, from a team report (one match or a season).

export interface PlayerSource {
  players: Record<number, PlayerStats>;
  shots: Shot[];
  attacks: Attack[];
  serves: Serve[];
  receives: Reception[];
  court: Record<number, CourtTime>;
}

export interface Rate {
  n: number;
  of: number;
}

const rate = <T>(list: T[], hit: (x: T) => boolean): Rate => ({ n: list.filter(hit).length, of: list.length });
const rating = (gs: (Grade | undefined)[]) => {
  const rated = gs.filter((g): g is Grade => !!g);
  return rated.length ? rated.reduce((a, g) => a + PASS_RATING[g], 0) / rated.length : null;
};

/** What happened to a player's serves, worst for the receiver first. "Poor pass" includes overpasses. */
export const SERVE_OUTCOMES = [
  ["ace", "Ace"],
  ["poor", "Poor pass"],
  ["ok", "OK pass"],
  ["good", "Good pass"],
  ["perfect", "Perfect pass"],
  ["error", "Serve error"],
] as const;
export type ServeOutcome = (typeof SERVE_OUTCOMES)[number][0];

const outcomeOf = (s: Serve): ServeOutcome | null => {
  if (s.grade === "#" || s.pass === "=") return "ace";
  if (s.grade === "=") return "error";
  switch (s.pass) {
    case "#":
      return "perfect";
    case "+":
      return "good";
    case "!":
      return "ok";
    case "-":
    case "/":
      return "poor";
    default:
      return null;
  }
};

export const PASS_GRADES: [Grade, string][] = [
  ["#", "Perfect"],
  ["+", "Good"],
  ["!", "OK"],
  ["-", "Poor"],
  ["/", "Overpass"],
  ["=", "Error"],
];

/** Takeoff zones in reading order: at the net (4, 3, 2), mid-court (7, 8, 9), then the back row (5, 6, 1). */
export const ATTACK_ZONES = [4, 3, 2, 7, 8, 9, 5, 6, 1];

export function playerDetail(src: PlayerSource, jersey: number) {
  const p = src.players[jersey];
  const shots = src.shots.filter((s) => s.jersey === jersey);
  // rates by situation use every attack, including those entered without a takeoff or landing
  const all = src.attacks.filter((s) => s.jersey === jersey);
  const serves = src.serves.filter((s) => s.jersey === jersey);
  const passes = src.receives.filter((r) => r.jersey === jersey);
  const killed = (s: Attack) => s.grade === "#";

  const outcomes = Object.fromEntries(SERVE_OUTCOMES.map(([k]) => [k, 0])) as Record<ServeOutcome, number>;
  for (const s of serves) {
    const o = outcomeOf(s);
    if (o) outcomes[o]++;
  }
  // a takeoff drawn just outside the court belongs to the nearest zone
  const zoneAt = (s: Attack) => s.via && zoneOf("home", { x: clamp(s.via.x, 0.05, 8.95), y: clamp(s.via.y, 0.05, 8.95) })?.zone;
  const byZone = Object.fromEntries(ATTACK_ZONES.map((z) => [z, rate(all.filter((s) => zoneAt(s) === z), killed)]));

  return {
    attack: {
      ...(p?.attack ?? { att: 0, kill: 0, err: 0, blocked: 0 }),
      /** attacks with a takeoff and landing drawn, for the chart */
      shots,
      directions: directions(shots),
      goodPass: rate(all.filter((s) => s.goodPass), killed),
      poorPass: rate(all.filter((s) => !s.goodPass), killed),
      quick: rate(all.filter((s) => s.tempo === "quick"), killed),
      high: rate(all.filter((s) => s.tempo !== "quick"), killed),
      blockedBy: { none: rate(all.filter((s) => s.blockers === 0), killed), block: rate(all.filter((s) => s.blockers > 0), killed) },
      byZone: byZone as Record<number, Rate>,
    },
    serve: {
      ...(p?.serve ?? { att: 0, ace: 0, err: 0 }),
      serves,
      outcomes,
      /** points the serving team won on this player's serves */
      won: rate(serves.filter((s) => s.won !== undefined), (s) => !!s.won),
      /** the receivers' average pass on this player's serves (lower is tougher) */
      passAgainst: rating(serves.filter((s) => s.grade !== "=" && s.grade !== "#").map((s) => s.pass)),
      zones: serveZones(serves),
    },
    pass: {
      n: passes.length,
      rating: rating(passes.map((r) => r.grade ?? "+")),
      grades: Object.fromEntries(PASS_GRADES.map(([g]) => [g, passes.filter((r) => (r.grade ?? "+") === g).length])) as Record<Grade, number>,
    },
    block: p?.block ?? { stuff: 0, touch: 0 },
    dig: p?.dig ?? { n: 0 },
    court: src.court[jersey] ?? { rallies: 0, sets: 0, won: 0, lost: 0, soAtt: 0, soWon: 0, bpAtt: 0, bpWon: 0 },
  };
}

export type PlayerDetail = ReturnType<typeof playerDetail>;

/** Players who played or touched the ball, busiest first. */
export function activePlayers(src: PlayerSource): number[] {
  const load = (j: number) => {
    const p = src.players[j];
    return p ? p.attack.att + p.serve.att + p.receive.n + p.block.stuff + p.dig.n : 0;
  };
  const all = new Set([...Object.keys(src.players), ...Object.keys(src.court)].map(Number));
  return [...all]
    .filter((j) => load(j) > 0 || (src.court[j]?.rallies ?? 0) > 0)
    .sort((a, b) => load(b) - load(a) || (src.court[b]?.rallies ?? 0) - (src.court[a]?.rallies ?? 0) || a - b);
}

/** Every player's plus/minus: points won minus points lost while they were on court, best first. */
export function plusMinus(src: PlayerSource) {
  return Object.entries(src.court)
    .map(([j, c]) => ({ jersey: Number(j), pm: c.won - c.lost, ...c }))
    .filter((c) => c.rallies > 0)
    .sort((a, b) => b.pm - a.pm || b.rallies - a.rallies || a.jersey - b.jersey);
}
