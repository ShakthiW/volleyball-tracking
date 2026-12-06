import { describe, expect, it } from "vitest";
import { replay } from "./engine";
import { cell, matchTouchesCsv, PLAYER_HEADER, teamPlayersCsv, TOUCH_HEADER } from "./export";
import { buildReport } from "./report";
import { makeEvent, RULES, type EventInput, type MatchSetup } from "./types";

const setup: MatchSetup = {
  rules: RULES.FIVB,
  home: { name: "Hawks, City", roster: [{ jersey: 3, name: "=Nimal", position: "S" }, { jersey: 8, name: 'Omar "O" Haddad', position: "OH" }, { jersey: 11 }, { jersey: 6 }, { jersey: 14 }, { jersey: 2 }] },
  away: { name: "Sharks", roster: [21, 22, 23, 24, 25, 26].map((jersey) => ({ jersey })) },
};
const lineups = {
  home: { positions: [3, 8, 6, 14, 11, 2], liberos: [], liberoReplaces: [] },
  away: { positions: [21, 22, 23, 24, 25, 26], liberos: [], liberoReplaces: [] },
};
const events: EventInput[] = [
  { type: "set_start", set: 1, firstServer: "away", lineups },
  { type: "touch", touch: { side: "away", jersey: 21, skill: "serve", serveType: "jump", to: { x: 7, y: 7.5 }, grade: "!" } },
  { type: "touch", touch: { side: "home", jersey: 11, skill: "receive", grade: "-" } },
  { type: "touch", touch: { side: "home", jersey: 3, skill: "set" } },
  { type: "touch", touch: { side: "home", jersey: 8, skill: "attack", via: { x: 8.3, y: 1 }, to: { x: 16, y: 5.5 }, grade: "#", tempo: "high" } },
  { type: "rally_end", winner: "home", reason: "kill" },
  { type: "rally_end", winner: "away", reason: "serve_error" },
];
const state = replay(setup, events.map((e) => makeEvent(e)));
const lines = (csv: string) => csv.replace(/^﻿/, "").trimEnd().split("\r\n");

describe("CSV cells", () => {
  it("quotes commas and quotes, and defuses formulas", () => {
    expect(cell("a,b")).toBe('"a,b"');
    expect(cell('say "hi"')).toBe('"say ""hi"""');
    expect(cell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(cell("-5")).toBe("'-5");
    expect(cell(-5)).toBe("-5");
    expect(cell(undefined)).toBe("");
  });
});

describe("match touches CSV", () => {
  const rows = lines(matchTouchesCsv(setup, state));
  it("has a header and one row per touch, plus rallies with none", () => {
    expect(rows[0]).toBe(TOUCH_HEADER.join(","));
    expect(rows).toHaveLength(1 + 4 + 1);
  });
  it("writes grades as words and names safely", () => {
    const attack = rows[4];
    expect(attack).toContain('"Hawks, City"');
    expect(attack).toContain('"Omar ""O"" Haddad",attack,kill,,high');
    expect(rows[3]).toContain("'=Nimal,set");
    expect(rows[2]).toContain("receive,negative");
    expect(rows.slice(1).every((r) => !/,[=+\-@]/.test(r.replace(/,-?\d/g, ",0")))).toBe(true);
  });
  it("records the landing zone and coordinates of serves and attacks", () => {
    const serve = rows[1].split(",");
    expect(serve[TOUCH_HEADER.indexOf("serve_type")]).toBe("jump");
    expect(serve[TOUCH_HEADER.indexOf("landing_zone")]).toMatch(/^[1-9][A-D]$/);
    expect(serve[TOUCH_HEADER.indexOf("to_x_m")]).toBe("7");
    expect(rows[4].endsWith("kill")).toBe(true);
    expect(rows[5]).toContain("Sharks,serve_error");
  });
});

describe("team players CSV", () => {
  it("lists the roster with totals", () => {
    const rep = buildReport([{ state, side: "home" }]);
    const rows = lines(teamPlayersCsv(rep, setup.home.roster.map((p) => ({ jersey: p.jersey, name: p.name ?? null, position: p.position ?? null }))));
    expect(rows[0]).toBe(PLAYER_HEADER.join(","));
    const eight = rows.find((r) => r.startsWith("8,"))!.split(",");
    expect(eight.slice(-9, -4)).toEqual(["1", "1", "0", "0", "100"]);
    expect(rows.find((r) => r.startsWith("11,"))).toContain(",1,1,0,");
  });
});
