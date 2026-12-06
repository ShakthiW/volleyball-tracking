// CSV exports: every touch of a match, and per-player totals for a team. Pure, so they are tested without a server.
import { zoneOf } from "./court";
import type { MatchState } from "./engine";
import type { TeamReport } from "./report";
import { eff } from "./stats";
import { other, type Grade, type MatchSetup, type Pt, type Side, type Touch } from "./types";

/** Grades as words: the symbols (=, -, +) would be read as formulas by spreadsheet apps. */
const GRADE_WORD: Record<Grade, string> = { "#": "perfect", "+": "positive", "!": "ok", "-": "negative", "/": "poor", "=": "error" };
const ATTACK_WORD: Record<Grade, string> = { "#": "kill", "+": "positive", "!": "covered", "-": "dug", "/": "blocked", "=": "error" };

/** One CSV cell: quoted when needed, and text that a spreadsheet would run as a formula is defused. */
export function cell(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows to CSV text, with a byte-order mark so Excel reads names with accents correctly. */
export function toCsv(rows: (string | number | boolean | null | undefined)[][]): string {
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

const m1 = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * 10) / 10);
const xy = (p?: Pt) => [m1(p?.x), m1(p?.y)];

/** Where a serve or attack landed, as the receiving team's zone (1–9 with its A–D quarter), or "out". */
function landing(t: Touch): string | undefined {
  if ((t.skill !== "serve" && t.skill !== "attack") || !t.to) return undefined;
  const z = zoneOf(other(t.side), t.to);
  return z ? `${z.zone}${z.sub}` : "out";
}

export const TOUCH_HEADER = [
  "set", "rally", "home_score_before", "away_score_before", "serving_team", "touch", "team", "jersey", "player", "skill", "grade",
  "serve_type", "tempo", "combo", "blockers", "landing_zone", "from_x_m", "from_y_m", "via_x_m", "via_y_m", "to_x_m", "to_y_m", "rally_winner", "rally_end",
];

/**
 * Every touch of a match, one row each. Coordinates are in metres in the match frame: x runs along the court from the
 * home end line (0) through the net (9) to the away end line (18); y runs across it (0–9).
 */
export function matchTouchesCsv(setup: MatchSetup, state: MatchState): string {
  const team = (s: Side) => setup[s].name;
  const player = (s: Side, j: number) => setup[s].roster.find((p) => p.jersey === j)?.name ?? "";
  const rows: (string | number | undefined)[][] = [TOUCH_HEADER];
  for (const set of state.sets)
    set.rallies.forEach((r, i) => {
      const end = [r.winner ? team(r.winner) : "", r.reason ?? ""];
      const head = [set.n, i + 1, r.scoreBefore.home, r.scoreBefore.away, team(r.serving)];
      if (!r.touches.length) rows.push([...head, "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ...end]);
      r.touches.forEach((t, k) => {
        const grade = t.grade ? (t.skill === "attack" ? ATTACK_WORD : GRADE_WORD)[t.grade] : "";
        rows.push([
          ...head, k + 1, team(t.side), t.jersey, player(t.side, t.jersey), t.skill, grade,
          t.serveType, t.tempo, t.combo, t.blockers?.length, landing(t), ...xy(t.from), ...xy(t.via), ...xy(t.to), ...end,
        ]);
      });
    });
  return toCsv(rows);
}

export const PLAYER_HEADER = [
  "jersey", "player", "position", "serves", "aces", "serve_errors", "receptions", "pass_rating", "reception_errors",
  "attacks", "kills", "attack_errors", "attacks_blocked", "kill_pct", "attack_efficiency", "block_points", "block_touches", "digs",
];

/** Per-player totals from a team report, roster order first, then anyone who played without being on the roster. */
export function teamPlayersCsv(report: TeamReport, roster: { jersey: number; name: string | null; position: string | null }[]): string {
  const rows: (string | number | null | undefined)[][] = [PLAYER_HEADER];
  const jerseys = [...new Set([...roster.map((p) => p.jersey), ...Object.keys(report.players).map(Number)])].sort((a, b) => a - b);
  for (const j of jerseys) {
    const p = report.players[j];
    const r = roster.find((x) => x.jersey === j);
    if (!p) {
      rows.push([j, r?.name, r?.position]);
      continue;
    }
    const a = p.attack;
    rows.push([
      j, r?.name, r?.position, p.serve.att, p.serve.ace, p.serve.err,
      p.receive.n, p.receive.n ? Math.round((p.receive.sum / p.receive.n) * 100) / 100 : undefined, p.receive.err,
      a.att, a.kill, a.err, a.blocked, a.att ? Math.round((a.kill / a.att) * 1000) / 10 : undefined, a.att ? Math.round(eff(a)! * 1000) / 1000 : undefined,
      p.block.stuff, p.block.touch, p.dig.n,
    ]);
  }
  return toCsv(rows);
}
