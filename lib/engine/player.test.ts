import { describe, expect, it } from "vitest";
import { replay } from "./engine";
import { activePlayers, playerDetail, plusMinus } from "./player";
import { buildReport } from "./report";
import { makeEvent, RULES, type EventInput, type MatchSetup } from "./types";

const setup: MatchSetup = {
  rules: RULES.FIVB,
  home: { name: "Hawks", roster: [3, 8, 6, 14, 11, 2].map((jersey) => ({ jersey })) },
  away: { name: "Sharks", roster: [21, 22, 23, 24, 25, 26].map((jersey) => ({ jersey })) },
};
const lineups = {
  home: { positions: [3, 8, 6, 14, 11, 2], liberos: [], liberoReplaces: [] },
  away: { positions: [21, 22, 23, 24, 25, 26], liberos: [], liberoReplaces: [] },
};
const ev: EventInput[] = [
  { type: "set_start", set: 1, firstServer: "away", lineups },
  // Sharks #21 serves, Hawks pass "-", #8 kills from zone 4
  { type: "touch", touch: { side: "away", jersey: 21, skill: "serve", to: { x: 3, y: 7.5 } } },
  { type: "touch", touch: { side: "home", jersey: 11, skill: "receive", grade: "-" } },
  { type: "touch", touch: { side: "home", jersey: 3, skill: "set" } },
  { type: "touch", touch: { side: "home", jersey: 8, skill: "attack", via: { x: 8.3, y: 1 }, to: { x: 16, y: 5.5 }, grade: "#", tempo: "high", blockers: [] } },
  { type: "rally_end", winner: "home", reason: "kill" },
  // Hawks #8 serves an ace
  { type: "touch", touch: { side: "home", jersey: 8, skill: "serve", to: { x: 15, y: 2 }, grade: "#" } },
  { type: "rally_end", winner: "home", reason: "ace" },
  // #8 serves again, Sharks pass perfectly and win
  { type: "touch", touch: { side: "home", jersey: 8, skill: "serve", to: { x: 15, y: 7 } } },
  { type: "touch", touch: { side: "away", jersey: 24, skill: "receive", grade: "#" } },
  { type: "rally_end", winner: "away", reason: "kill" },
];
const state = replay(setup, ev.map((e) => makeEvent(e)));
const home = buildReport([{ state, side: "home" }]);
const away = buildReport([{ state, side: "away" }]);

describe("player analytics", () => {
  it("breaks down a hitter's attacks", () => {
    const d = playerDetail(home, 8);
    expect(d.attack).toMatchObject({ att: 1, kill: 1 });
    expect(d.attack.poorPass).toEqual({ n: 1, of: 1 }); // set from a "-" pass
    expect(d.attack.high).toEqual({ n: 1, of: 1 });
    expect(d.attack.byZone[4]).toEqual({ n: 1, of: 1 });
    // every drawn attack lands in exactly one takeoff zone
    expect(Object.values(d.attack.byZone).reduce((a, r) => a + r.of, 0)).toBe(d.attack.shots.length);
  });

  it("follows each serve to the pass and the point", () => {
    const d = playerDetail(home, 8);
    expect(d.serve.att).toBe(2);
    expect(d.serve.outcomes).toMatchObject({ ace: 1, perfect: 1 });
    expect(d.serve.won).toEqual({ n: 1, of: 2 });
    expect(d.serve.passAgainst).toBe(3);
    const sharks = playerDetail(away, 21);
    expect(sharks.serve.outcomes.poor).toBe(1);
  });

  it("rates a passer and lists the busiest players first", () => {
    const d = playerDetail(home, 11);
    expect(d.pass).toMatchObject({ n: 1, rating: 1 });
    expect(activePlayers(home)[0]).toBe(8);
  });
});

describe("time on court", () => {
  it("counts rallies and plus/minus for everyone on court", () => {
    // home won 2 of 3 rallies: received once (sided out), served twice (won 1)
    const d = playerDetail(home, 3);
    expect(d.court).toEqual({ rallies: 3, sets: 1, won: 2, lost: 1, soAtt: 1, soWon: 1, bpAtt: 2, bpWon: 1 });
    const pm = plusMinus(home);
    expect(pm).toHaveLength(6);
    expect(pm.every((p) => p.pm === 1)).toBe(true);
    expect(plusMinus(away)[0].pm).toBe(-1);
  });
});
