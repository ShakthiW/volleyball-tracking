import { describe, expect, it } from "vitest";
import { currentServer, lastTouchEvent, lastUndoable, onCourt, replay, rotationNumber, undoInputs } from "./engine";
import { attackCombo, shotDirection, slotPoint, zoneOf } from "./court";
import { phaseOf } from "./flow";
import { computeStats } from "./stats";
import { pointsBy } from "./analytics";
import { playerDetail } from "./player";
import { buildReport } from "./report";
import { matches } from "./review";
import { makeBatch, makeEvent, RULES, type EventInput, type Lineup, type MatchEvent, type MatchSetup, type Side } from "./types";

const setup: MatchSetup = {
  rules: RULES.FIVB,
  home: {
    name: "Home",
    roster: [
      { jersey: 1, position: "S" },
      { jersey: 7, position: "OH" },
      { jersey: 12, position: "MB" },
      { jersey: 4, position: "OPP" },
      { jersey: 9, position: "OH" },
      { jersey: 15, position: "MB" },
      { jersey: 5, position: "L" },
      { jersey: 20, position: "OH" },
    ],
  },
  away: {
    name: "Away",
    roster: [2, 3, 6, 8, 11, 14, 10].map((j) => ({ jersey: j, position: j === 10 ? ("L" as const) : null })),
  },
};

const homeLineup: Lineup = { positions: [1, 7, 12, 4, 9, 15], liberos: [5], liberoReplaces: [12, 15] };
const awayLineup: Lineup = { positions: [2, 3, 6, 8, 11, 14], liberos: [10], liberoReplaces: [] };

function log(...inputs: EventInput[]): MatchEvent[] {
  return inputs.map((i) => makeEvent(i));
}
const start = (firstServer: Side = "home", set = 1): EventInput => ({
  type: "set_start",
  set,
  firstServer,
  lineups: { home: homeLineup, away: awayLineup },
});
const point = (winner: Side): EventInput => ({ type: "rally_end", winner, reason: "kill" });

describe("rotation and serving", () => {
  it("P1 serves first", () => {
    const s = replay(setup, log(start("home")));
    expect(currentServer(s)).toEqual({ side: "home", jersey: 1 });
  });

  it("serving team keeps serving and does not rotate when it wins the rally", () => {
    const s = replay(setup, log(start("home"), point("home")));
    expect(s.sets[0].score).toEqual({ home: 1, away: 0 });
    expect(currentServer(s)).toEqual({ side: "home", jersey: 1 });
  });

  it("receiving team rotates clockwise on a side-out and its new P1 serves", () => {
    const s = replay(setup, log(start("home"), point("away")));
    expect(s.sets[0].rot.away).toEqual([3, 6, 8, 11, 14, 2]);
    expect(s.sets[0].rot.home).toEqual([1, 7, 12, 4, 9, 15]);
    expect(currentServer(s)).toEqual({ side: "away", jersey: 3 });
  });

  it("names rotations by the setter's position", () => {
    const s = replay(setup, log(start("away"), point("home")));
    // home sided out: setter #1 moved from P1 to P6
    expect(rotationNumber(setup, "home", s.sets[0].rot.home, homeLineup)).toBe(6);
  });
});

describe("libero", () => {
  it("comes on for a back-row middle", () => {
    const s = replay(setup, log(start("home")));
    const court = onCourt(s, "home");
    expect(court[5]).toMatchObject({ jersey: 5, isLibero: true, replaces: 15 }); // P6
    expect(court[2]).toMatchObject({ jersey: 12, isLibero: false }); // P3 front row
  });

  it("does not serve under FIVB rules", () => {
    // rotate home until middle #15 reaches P1 while home is serving
    let events = log(start("away"));
    // home side-outs: each one rotates home once; #15 starts at P6, so 5 rotations put it in P1
    for (let i = 0; i < 5; i++) events = events.concat(log(point("home"), point("away")));
    const s = replay(setup, events.slice(0, -1)); // stop right after home's 5th side-out
    expect(s.sets[0].rot.home[0]).toBe(15);
    expect(onCourt(s, "home")[0]).toMatchObject({ jersey: 15, isLibero: false });
  });
});

describe("sets and match", () => {
  it("ends a set at 25 with a two-point lead and waits for the next set", () => {
    const events = log(start("home"), ...Array.from({ length: 25 }, () => point("home")));
    const s = replay(setup, events);
    expect(s.sets[0].winner).toBe("home");
    expect(s.setsWon.home).toBe(1);
    expect(s.rally).toBeNull();
    expect(phaseOf(s)).toEqual({ kind: "set_setup", set: 2 });
  });

  it("keeps going past 25 until someone leads by two", () => {
    const deuce: EventInput[] = [];
    for (let i = 0; i < 24; i++) deuce.push(point("home"), point("away"));
    const s = replay(setup, log(start("home"), ...deuce, point("home")));
    expect(s.sets[0].score).toEqual({ home: 25, away: 24 });
    expect(s.sets[0].winner).toBeUndefined();
    const s2 = replay(setup, log(start("home"), ...deuce, point("home"), point("home")));
    expect(s2.sets[0].winner).toBe("home");
  });

  it("plays the deciding set to 15 and finishes the match", () => {
    const events: EventInput[] = [];
    for (let set = 1; set <= 4; set++) {
      events.push(start("home", set));
      for (let i = 0; i < 25; i++) events.push(point(set % 2 ? "home" : "away"));
    }
    events.push(start("home", 5));
    for (let i = 0; i < 15; i++) events.push(point("away"));
    const s = replay(setup, log(...events));
    expect(s.setsWon).toEqual({ home: 2, away: 3 });
    expect(s.finished).toBe(true);
    expect(s.winner).toBe("away");
    expect(phaseOf(s)).toEqual({ kind: "finished", winner: "away" });
  });
});

describe("substitutions and undo", () => {
  it("puts the sub into the same rotation slot", () => {
    const s = replay(setup, log(start("home"), { type: "sub", side: "home", out: 7, in: 20 }));
    expect(s.sets[0].rot.home).toEqual([1, 20, 12, 4, 9, 15]);
    expect(s.sets[0].subs.home).toBe(1);
  });

  it("undo cancels the last event and the state recomputes", () => {
    const events = log(start("home"), point("away"));
    const undo = lastUndoable(events)!;
    const s = replay(setup, events.concat(log({ type: "void", target: undo.id })));
    expect(s.sets[0].score).toEqual({ home: 0, away: 0 });
    expect(currentServer(s)).toEqual({ side: "home", jersey: 1 });
  });
});

describe("grouped undo", () => {
  it("removes every event entered together", () => {
    const events = log(start("home")).concat(
      makeBatch([
        { type: "touch", touch: { side: "home", jersey: 1, skill: "serve", grade: "#" } },
        { type: "rally_end", winner: "home", reason: "ace" },
      ]),
    );
    const undone = events.concat(log(...undoInputs(events)));
    const s = replay(setup, undone);
    expect(s.sets[0].score).toEqual({ home: 0, away: 0 });
    expect(s.rally?.touches).toEqual([]);
  });
});

describe("corrections", () => {
  it("turns an in-play serve into an ace, and undo brings the in-play serve back", () => {
    let events = log(start("home"), { type: "touch", touch: { side: "home", jersey: 1, skill: "serve", grade: "!" } });
    const serve = lastTouchEvent(events)!;
    events = events.concat(
      makeBatch([
        { type: "void", target: serve.id },
        { type: "touch", touch: { ...serve.touch, grade: "#" } },
        { type: "rally_end", winner: "home", reason: "ace" },
      ]),
    );
    let s = replay(setup, events);
    expect(s.sets[0].score.home).toBe(1);
    expect(s.sets[0].rallies[0].touches.map((t) => t.grade)).toEqual(["#"]);
    events = events.concat(log(...undoInputs(events)));
    s = replay(setup, events);
    expect(s.sets[0].score.home).toBe(0);
    expect(s.rally?.touches.map((t) => t.grade)).toEqual(["!"]);
    // a second undo removes the original serve, not the first undo
    events = events.concat(log(...undoInputs(events)));
    expect(replay(setup, events).rally?.touches).toEqual([]);
  });
});

describe("rally flow", () => {
  it("an overpass gives the attack to the other team", () => {
    const s = replay(
      setup,
      log(start("home"), { type: "touch", touch: { side: "home", jersey: 1, skill: "serve" } }, { type: "touch", touch: { side: "away", jersey: 11, skill: "receive", grade: "/" } }),
    );
    expect(phaseOf(s)).toEqual({ kind: "attack", side: "home" });
  });

  it("asks for the next touch from what has been entered", () => {
    let events = log(start("home"));
    expect(phaseOf(replay(setup, events))).toEqual({ kind: "serve", side: "home" });
    events = events.concat(log({ type: "touch", touch: { side: "home", jersey: 1, skill: "serve" } }));
    expect(phaseOf(replay(setup, events))).toEqual({ kind: "receive", side: "away" });
    events = events.concat(log({ type: "touch", touch: { side: "away", jersey: 11, skill: "receive", grade: "+" } }));
    expect(phaseOf(replay(setup, events))).toEqual({ kind: "attack", side: "away" });
    events = events.concat(log({ type: "touch", touch: { side: "away", jersey: 8, skill: "attack", grade: "-" } }));
    expect(phaseOf(replay(setup, events))).toEqual({ kind: "dig", side: "home" });
  });
});

describe("court geometry", () => {
  it("maps zones from each team's own view", () => {
    expect(zoneOf("home", { x: 7.5, y: 1.5 })?.zone).toBe(4); // home front-left
    expect(zoneOf("home", { x: 1.5, y: 7.5 })?.zone).toBe(1); // home right back
    expect(zoneOf("away", { x: 10.5, y: 1.5 })?.zone).toBe(2); // away front-right (their right is y=0)
    expect(zoneOf("away", { x: 16.5, y: 7.5 })?.zone).toBe(5); // away left back
    expect(zoneOf("away", { x: 5, y: 5 })).toBeNull();
  });

  it("puts default slots on the correct side and row", () => {
    expect(zoneOf("home", slotPoint("home", 3))?.zone).toBe(4);
    expect(zoneOf("away", slotPoint("away", 0))?.zone).toBe(1);
  });

  it("classifies combos and directions", () => {
    expect(attackCombo(4, "high")).toBe("V5");
    expect(attackCombo(3, "quick")).toBe("X1");
    expect(shotDirection({ x: 8.3, y: 1 }, { x: 16, y: 1.5 })).toBe("line");
    expect(shotDirection({ x: 8.3, y: 1.5 }, { x: 16, y: 7.5 })).toBe("cross");
  });
});

describe("stats", () => {
  it("computes side-out and break-point percentages", () => {
    // home serves: away sides out, away serves and wins one, home sides out
    const s = replay(setup, log(start("home"), point("away"), point("away"), point("home")));
    const st = computeStats(s);
    expect(st.team.away.soAtt).toBe(1);
    expect(st.team.away.soWon).toBe(1);
    expect(st.team.away.bpAtt).toBe(2);
    expect(st.team.away.bpWon).toBe(1);
    expect(st.team.home.soAtt).toBe(2);
    expect(st.team.home.soWon).toBe(1);
  });

  it("counts attack results and setter distribution", () => {
    const s = replay(
      setup,
      log(
        start("away"),
        { type: "touch", touch: { side: "away", jersey: 3, skill: "serve" } },
        { type: "touch", touch: { side: "home", jersey: 5, skill: "receive", grade: "#" } },
        { type: "touch", touch: { side: "home", jersey: 1, skill: "set" } },
        { type: "touch", touch: { side: "home", jersey: 7, skill: "attack", grade: "#", via: { x: 8.3, y: 1.5 }, to: { x: 16, y: 7 } } },
        { type: "rally_end", winner: "home", reason: "kill" },
      ),
    );
    const st = computeStats(s);
    expect(st.players.home[7].attack).toMatchObject({ att: 1, kill: 1 });
    expect(st.setter.home[1].byPass.good.OH).toBe(1);
    expect(st.players.home[5].receive.n).toBe(1);
  });
});

// ---------- fixes from the audit ----------

describe("consistency fixes", () => {
  const ncaa: MatchSetup = { ...setup, rules: { ...setup.rules, liberoCanServe: true } };
  // home receives first; after five home side-outs middle #15 reaches P1 with home serving
  const toMiddleServing = () => {
    let events = log(start("away"));
    for (let i = 0; i < 5; i++) events = events.concat(log(point("home"), point("away")));
    return events.slice(0, -1);
  };

  it("names the libero as the server where the rules let them serve", () => {
    expect(currentServer(replay(ncaa, toMiddleServing()))).toEqual({ side: "home", jersey: 5 });
    expect(currentServer(replay(setup, toMiddleServing()))).toEqual({ side: "home", jersey: 15 });
  });

  it("keeps each rally's own lineup when a substitution comes later in the set", () => {
    // #15 (P6, replaced by the libero) is substituted by #20 after the first rally
    const s = replay(setup, log(start("home"), point("home"), { type: "sub", side: "home", out: 15, in: 20 }, point("home")));
    const [r1, r2] = s.sets[0].rallies;
    expect(r1.lineups.home.liberoReplaces).toEqual([12, 15]);
    expect(r2.lineups.home.liberoReplaces).toEqual([12, 20]);
    const court = buildReport([{ state: s, side: "home" }]).court;
    expect(court[5].rallies).toBe(2); // the libero played both
    expect(court[15]).toBeUndefined(); // #15 never stood on court: the libero was in for them
  });

  it("keeps counting rotations when the setter is substituted", () => {
    // away serves, home sides out (setter #1 moves to P6 = rotation 6), then #1 is replaced by #20
    const s = replay(setup, log(start("away"), point("home"), { type: "sub", side: "home", out: 1, in: 20 }));
    expect(s.sets[0].rot.home).toEqual([7, 12, 4, 9, 15, 20]);
    expect(rotationNumber(setup, "home", s.sets[0].rot.home, homeLineup)).toBe(6);
  });

  it("counts a shanked pass as the server's ace everywhere", () => {
    const s = replay(
      setup,
      log(
        start("home"),
        { type: "touch", touch: { side: "home", jersey: 1, skill: "serve", grade: "#" } },
        { type: "touch", touch: { side: "away", jersey: 3, skill: "receive", grade: "=" } },
        { type: "rally_end", winner: "home", reason: "reception_error" },
      ),
    );
    const r = s.sets[0].rallies[0];
    expect(computeStats(s).players.home[1].serve.ace).toBe(1);
    expect(pointsBy(s).home.ace).toBe(1);
    expect(matches(r, "ace")).toBe(true);
    expect(matches(r, "error")).toBe(false);
  });

  it("counts attacks entered without a takeoff or landing in the kill rates", () => {
    const s = replay(setup, log(start("away"), { type: "touch", touch: { side: "home", jersey: 7, skill: "attack", grade: "#" } }, { type: "rally_end", winner: "home", reason: "kill" }));
    const d = playerDetail(buildReport([{ state: s, side: "home" }]), 7);
    expect(d.attack.shots).toHaveLength(0);
    expect(d.attack.goodPass).toEqual({ n: 1, of: 1 });
    expect(d.attack.high).toEqual({ n: 1, of: 1 });
  });
});

describe("corrections", () => {
  it("a score fix can hand the serve over and can finish the set", () => {
    const s1 = replay(setup, log(start("home"), { type: "score_fix", home: 10, away: 12, serving: "away" }));
    expect(s1.sets[0].score).toEqual({ home: 10, away: 12 });
    expect(currentServer(s1)?.side).toBe("away");
    expect(s1.rally?.scoreBefore).toEqual({ home: 10, away: 12 });
    const s2 = replay(setup, log(start("home"), { type: "score_fix", home: 25, away: 20 }));
    expect(s2.sets[0].winner).toBe("home");
    expect(s2.setsWon.home).toBe(1);
    expect(phaseOf(s2)).toEqual({ kind: "set_setup", set: 2 });
  });
});
