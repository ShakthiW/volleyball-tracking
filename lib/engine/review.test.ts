import { describe, expect, it } from "vitest";
import { replay } from "./engine";
import { buildReplay } from "./replay";
import { allRallies, focusStep, frameAt, matches, matchesQuery, NO_QUERY, stepCount } from "./review";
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
  { type: "touch", touch: { side: "away", jersey: 21, skill: "serve", to: { x: 7, y: 7.5 } } },
  { type: "touch", touch: { side: "home", jersey: 11, skill: "receive", grade: "#" } },
  { type: "touch", touch: { side: "home", jersey: 3, skill: "set" } },
  { type: "touch", touch: { side: "home", jersey: 8, skill: "attack", via: { x: 8.3, y: 1 }, to: { x: 16, y: 5.5 }, grade: "#" } },
  { type: "rally_end", winner: "home", reason: "kill" },
  { type: "rally_end", winner: "away", reason: "serve_error" },
];
const state = replay(setup, ev.map((e) => makeEvent(e)));
const rallies = allRallies(state);
const first = rallies[0].rally;
const rp = buildReplay(first, setup, state.sets[0].lineups);

describe("point-by-point review", () => {
  it("lists every finished rally with its set and number", () => {
    expect(rallies.map((r) => [r.set, r.i, r.rally.reason])).toEqual([[1, 0, "kill"], [1, 1, "serve_error"]]);
    expect(stepCount(first)).toBe(5);
    expect(stepCount(rallies[1].rally)).toBe(1);
  });

  it("puts the ball in the server's hand at the first step, with no flight yet", () => {
    const f = frameAt(rp, first, 0);
    expect(f.active).toBe("away:21");
    expect(f.trail).toHaveLength(0);
    expect(f.ball!.x).toBeGreaterThan(18);
    expect(f.players).toHaveLength(12);
  });

  it("adds one flight per step and moves the active player", () => {
    const f = frameAt(rp, first, 3);
    expect(f.active).toBe("home:8");
    expect(f.trail).toHaveLength(3);
    expect(f.players.find((p) => p.key === "home:8")!.up).toBe(true);
  });

  it("ends with the ball where the attack landed", () => {
    const f = frameAt(rp, first, 99);
    expect(f.end).toBe(true);
    expect(f.active).toBeNull();
    expect(f.ball).toEqual({ x: 16, y: 5.5 });
  });

  it("filters rallies by winner and how they ended", () => {
    expect(matches(first, "home")).toBe(true);
    expect(matches(first, "kill")).toBe(true);
    expect(matches(rallies[1].rally, "error")).toBe(true);
    expect(matches(rallies[1].rally, "away")).toBe(true);
    expect(matches(first, "error")).toBe(false);
  });
});

describe("finding rallies", () => {
  it("finds a player's touches, by skill and result", () => {
    const [kill, err] = rallies;
    const q = { ...NO_QUERY, player: { side: "home" as const, jersey: 8, skill: "attack" as const } };
    expect(matchesQuery(state, kill, q)).toBe(true);
    expect(matchesQuery(state, err, q)).toBe(false);
    expect(matchesQuery(state, kill, { ...q, player: { ...q.player, result: "error" } })).toBe(false);
    expect(matchesQuery(state, kill, { ...q, player: { ...q.player, result: "best" } })).toBe(true);
    // opens on #8's attack, the fourth touch
    expect(focusStep(kill.rally, q)).toBe(3);
  });

  it("filters by a team's rotation and combines with the outcome", () => {
    const [kill] = rallies;
    expect(matchesQuery(state, kill, { outcome: "kill", rotation: { side: "home", n: 1 } })).toBe(true);
    expect(matchesQuery(state, kill, { outcome: "kill", rotation: { side: "home", n: 2 } })).toBe(false);
    expect(matchesQuery(state, kill, { outcome: "ace" })).toBe(false);
  });
});
