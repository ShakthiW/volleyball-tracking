import { describe, expect, it } from "vitest";
import { replay } from "./engine";
import { buildReport, directions, insights, serveZones } from "./report";
import { makeEvent, RULES, type EventInput, type Lineup, type MatchSetup, type Side, type Touch } from "./types";

// The scouted team is "Hawks": setter #3, outside #8, middle #6. It plays home in one match and away in the other.
const hawks = {
  name: "Hawks",
  roster: [
    { jersey: 3, position: "S" as const },
    { jersey: 8, position: "OH" as const },
    { jersey: 6, position: "MB" as const },
    { jersey: 11, position: "OH" as const },
    { jersey: 14, position: "OPP" as const },
    { jersey: 2, position: "MB" as const },
  ],
};
const other = { name: "Other", roster: [21, 22, 23, 24, 25, 26].map((jersey) => ({ jersey })) };
const hawksLineup: Lineup = { positions: [3, 8, 6, 14, 11, 2], liberos: [], liberoReplaces: [] };
const otherLineup: Lineup = { positions: [21, 22, 23, 24, 25, 26], liberos: [], liberoReplaces: [] };

/** One rally where the other team serves and Hawks side out: pass graded `pass`, set by #3, attack by `hitter`. */
function sideOut(H: Side, pass: "#" | "-", hitter: number, from: { x: number; y: number }, to: { x: number; y: number }): EventInput[] {
  const O: Side = H === "home" ? "away" : "home";
  const flip = (p: { x: number; y: number }) => (H === "home" ? p : { x: 18 - p.x, y: 9 - p.y });
  const t = (touch: Touch): EventInput => ({ type: "touch", touch });
  const server = H === "home" ? 21 : 21;
  return [
    t({ side: O, jersey: server, skill: "serve", to: flip({ x: 7, y: 7.5 }), grade: "!" }),
    t({ side: H, jersey: 11, skill: "receive", grade: pass }),
    t({ side: H, jersey: 3, skill: "set" }),
    t({ side: H, jersey: hitter, skill: "attack", via: flip(from), to: flip(to), grade: "#" }),
    { type: "rally_end", winner: H, reason: "kill" },
  ];
}

function match(H: Side, rallies: EventInput[][]) {
  const setup: MatchSetup = { rules: RULES.FIVB, home: H === "home" ? hawks : other, away: H === "home" ? other : hawks };
  const lineups = H === "home" ? { home: hawksLineup, away: otherLineup } : { home: otherLineup, away: hawksLineup };
  // the other team serves first, and serves again after each Hawks side-out only once Hawks lose a rally,
  // so give the serve back after each side-out with a Hawks serve error
  const giveBack = (): EventInput[] => [{ type: "rally_end", winner: H === "home" ? "away" : "home", reason: "serve_error" }];
  const events = [
    { type: "set_start", set: 1, firstServer: H === "home" ? "away" : "home", lineups } as EventInput,
    ...rallies.flatMap((r) => [...r, ...giveBack()]),
  ].map((e) => makeEvent(e));
  return { state: replay(setup, events), side: H };
}

// #8 hits cross from zone 4 (left front, y near 0) to deep right (y near 9)
const cross = [{ x: 8.3, y: 1 }, { x: 16, y: 5.5 }] as const;
// #6 runs a quick through the middle
const quick = [{ x: 8.5, y: 4.5 }, { x: 13, y: 4.6 }] as const;

describe("scouting report across matches", () => {
  const m1 = match("home", [sideOut("home", "-", 8, ...cross), sideOut("home", "-", 8, ...cross), sideOut("home", "#", 6, ...quick)]);
  const m2 = match("away", [sideOut("away", "-", 8, ...cross), sideOut("away", "-", 8, ...cross), sideOut("away", "-", 11, ...cross), sideOut("away", "#", 6, ...quick)]);
  const r = buildReport([m1, m2]);

  it("counts every match and rally for the scouted team only", () => {
    expect(r.matches).toBe(2);
    expect(r.rallies).toBe(14);
    expect(r.team.soAtt).toBe(7);
    expect(r.team.soWon).toBe(7);
    expect(r.players[8].attack).toEqual({ att: 4, kill: 4, err: 0, blocked: 0 });
    expect(r.players[21]).toBeUndefined();
  });

  it("draws every attack as if the team played on the home half, whichever side it was on", () => {
    expect(r.shots).toHaveLength(7);
    for (const s of r.shots) {
      expect(s.via.x).toBeLessThan(9);
      expect(s.to.x).toBeGreaterThan(9);
    }
    const eights = r.shots.filter((s) => s.jersey === 8);
    expect(eights.every((s) => s.via.y < 2 && s.to.y > 5)).toBe(true);
    expect(directions(eights).cross).toBe(4);
  });

  it("tracks who the setter goes to by pass quality", () => {
    expect(r.setterTargets[3].poor).toEqual({ 8: 4, 11: 1 });
    expect(r.setterTargets[3].good).toEqual({ 6: 2 });
    expect(r.servedAt[11]).toBe(7);
  });

  it("writes the setter's habit and the main attacker's shot as findings", () => {
    const text = insights(r);
    expect(text).toContain("On poor passes, setter #3 goes to #8 80% of the time (4 of 5).");
    expect(text.some((t) => t.startsWith("#8 takes 57% of attacks and kills 100%, mostly cross"))).toBe(false); // below the 6-attack minimum
    expect(insights(r, (j) => `#${j}`, 0.5).some((t) => t.startsWith("#8 takes 57% of attacks and kills 100%, mostly cross (100%)"))).toBe(true);
  });

  it("maps serve landings to the receiving half's zones", () => {
    const z = serveZones([{ jersey: 1, to: { x: 16, y: 1.5 } }, { jersey: 1, to: { x: 10, y: 4.5 } }, { jersey: 1 }]);
    expect(z).toEqual({ 1: 1, 3: 1 });
  });
});
