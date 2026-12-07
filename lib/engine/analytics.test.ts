import { describe, expect, it } from "vitest";
import { attackers, compare, pointsBy, rotations, runs, scoreFlow } from "./analytics";
import { replay } from "./engine";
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
const kill: EventInput[] = [
  { type: "touch", touch: { side: "away", jersey: 21, skill: "serve", to: { x: 7, y: 7.5 } } },
  { type: "touch", touch: { side: "home", jersey: 11, skill: "receive", grade: "+" } },
  { type: "touch", touch: { side: "home", jersey: 3, skill: "set" } },
  { type: "touch", touch: { side: "home", jersey: 8, skill: "attack", via: { x: 8.3, y: 1 }, to: { x: 16, y: 5.5 }, grade: "#" } },
  { type: "rally_end", winner: "home", reason: "kill" },
];
const ev: EventInput[] = [
  { type: "set_start", set: 1, firstServer: "away", lineups },
  ...kill, // 1–0 home, home now serves
  { type: "rally_end", winner: "home", reason: "ace" }, // 2–0
  { type: "rally_end", winner: "home", reason: "serve_error" }, // 3–0
  { type: "rally_end", winner: "away", reason: "block" }, // 3–1
];
const state = replay(setup, ev.map((e) => makeEvent(e)));

describe("match analytics", () => {
  it("tracks the score after every rally from 0–0", () => {
    const [s1] = scoreFlow(state);
    expect(s1.points.map((p) => `${p.home}-${p.away}`)).toEqual(["0-0", "1-0", "2-0", "3-0", "3-1"]);
    expect(s1.points[4].winner).toBe("away");
  });

  it("splits points into earned and given", () => {
    const p = pointsBy(state);
    expect(p.home).toEqual({ kill: 1, ace: 1, block: 0, error: 1 });
    expect(p.away).toEqual({ kill: 0, ace: 0, block: 1, error: 0 });
  });

  it("finds the longest run and biggest lead", () => {
    const r = runs(state);
    expect(r.home).toMatchObject({ run: 3, lead: 3, runSet: 1 });
    expect(r.away).toMatchObject({ run: 1, lead: 0 });
  });

  it("compares the teams on side-out, kills and passing", () => {
    const rows = Object.fromEntries(compare(state).map((r) => [r.label, r]));
    expect(rows["Side-out"].home).toBe(100); // received once, sided out
    expect(rows["Kill rate"].home).toBe(100);
    expect(rows["Kill rate"].away).toBeNull(); // no attacks recorded
    expect(rows["Pass rating"].home).toBe(2);
  });

  it("lists attackers and rotations", () => {
    expect(attackers(state, "home")).toEqual([{ jersey: 8, kill: 1, error: 0, blocked: 0, play: 0, att: 1, eff: 1 }]);
    const rot = rotations(state, "home");
    expect(rot).toHaveLength(6);
    expect(rot.some((r) => r.so === 100)).toBe(true);
  });
});
