import { describe, expect, it } from "vitest";
import { serverPoint } from "./court";
import { replay } from "./engine";
import { actorAt, ballAt, beatAt, buildReplay } from "./replay";
import { makeEvent, RULES, type EventInput, type Lineup, type MatchSetup } from "./types";

const setup: MatchSetup = {
  rules: RULES.FIVB,
  home: { name: "Home", roster: [{ jersey: 1, position: "S" }, { jersey: 7, position: "OH" }, { jersey: 12, position: "MB" }, { jersey: 4, position: "OPP" }, { jersey: 9, position: "OH" }, { jersey: 15, position: "MB" }, { jersey: 5, position: "L" }] },
  away: { name: "Away", roster: [2, 3, 6, 8, 11, 14].map((jersey) => ({ jersey })) },
};
const lineups: Record<"home" | "away", Lineup> = {
  home: { positions: [1, 7, 12, 4, 9, 15], liberos: [5], liberoReplaces: [12, 15] },
  away: { positions: [2, 3, 6, 8, 11, 14], liberos: [], liberoReplaces: [] },
};

function rallyOf(...inputs: EventInput[]) {
  const s = replay(setup, [{ type: "set_start", set: 1, firstServer: "away", lineups } as EventInput, ...inputs].map((e) => makeEvent(e)));
  return s.sets[0].rallies[0];
}

describe("3D replay timeline", () => {
  // away serves, home passes, #1 sets #7, #7 kills cross over a two-man block
  const rally = rallyOf(
    { type: "touch", touch: { side: "away", jersey: 2, skill: "serve", from: serverPoint("away"), to: { x: 5, y: 6 }, grade: "!" } },
    { type: "touch", touch: { side: "home", jersey: 9, skill: "receive", from: { x: 5, y: 6 }, grade: "+" } },
    { type: "touch", touch: { side: "home", jersey: 1, skill: "set", to: { x: 8.2, y: 1 } } },
    { type: "touch", touch: { side: "home", jersey: 7, skill: "attack", from: { x: 5, y: 0.5 }, via: { x: 8.2, y: 1 }, to: { x: 16, y: 6 }, grade: "#", blockers: [{ jersey: 8, at: { x: 9.4, y: 1.2 } }, { jersey: 3, at: { x: 9.4, y: 2.2 } }] } },
    { type: "rally_end", winner: "home", reason: "kill" },
  );
  const r = buildReplay(rally, setup, lineups);

  it("puts all twelve players on court, the server behind the end line and the libero in for the back-row middle", () => {
    expect(r.actors).toHaveLength(12);
    const server = r.actors.find((a) => a.key === "away:2")!;
    expect(actorAt(server, 0).p).toEqual(serverPoint("away"));
    // home rotation [1,7,12,4,9,15]: #15 is in P6 (back row), so the libero plays there
    expect(r.actors.some((a) => a.key === "home:5" && a.libero)).toBe(true);
    expect(r.actors.some((a) => a.key === "home:15")).toBe(false);
  });

  it("has one beat per touch, in order, and ends after the ball lands", () => {
    expect(r.beats.map((b) => b.touch)).toEqual([0, 1, 2, 3]);
    for (let i = 1; i < r.beats.length; i++) expect(r.beats[i].t).toBeGreaterThan(r.beats[i - 1].t);
    expect(r.duration).toBeGreaterThan(r.beats[3].t + 1);
  });

  it("flies the ball through every contact and lands it where the attack was recorded", () => {
    const atAttack = ballAt(r, r.beats[3].t)!;
    expect(atAttack.x).toBeCloseTo(8.2);
    expect(atAttack.h).toBeGreaterThan(2.8);
    const landing = r.ball[r.ball.length - 2];
    expect(landing.to).toMatchObject({ x: 16, y: 6 });
    expect(ballAt(r, landing.t1)!.h).toBeLessThan(0.2);
    // a high set goes well above the net on its way to the hitter
    const set = r.ball.find((s) => s.t0 === r.beats[2].t)!;
    expect(ballAt(r, (set.t0 + set.t1) / 2)!.h).toBeGreaterThan(4);
  });

  it("runs the attacker's approach, jumps them at contact, and jumps the blockers", () => {
    const hitter = r.actors.find((a) => a.key === "home:7")!;
    const t = r.beats[3].t;
    const at = actorAt(hitter, t);
    expect(at.p.x).toBeCloseTo(8.2);
    expect(at.lift).toBeGreaterThan(0.5);
    const blocker = actorAt(r.actors.find((a) => a.key === "away:8")!, t);
    expect(blocker.p).toEqual({ x: 9.4, y: 1.2 });
    expect(blocker.lift).toBeGreaterThan(0.3);
    expect(beatAt(r, t - 0.01)).toBe(2);
    expect(beatAt(r, t)).toBe(3);
  });

  it("sends a serve error into the net when no landing was recorded", () => {
    const err = buildReplay(
      rallyOf({ type: "touch", touch: { side: "away", jersey: 2, skill: "serve", grade: "=" } }, { type: "rally_end", winner: "home", reason: "serve_error" }),
      setup,
      lineups,
    );
    const end = err.ball[0].to;
    expect(Math.abs(end.x - 9)).toBeLessThan(0.5);
    expect(end.h).toBeGreaterThan(1);
  });
});
