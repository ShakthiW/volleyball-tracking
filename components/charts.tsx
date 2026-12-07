"use client";

import { useState } from "react";
import { OUTCOME } from "@/lib/chart-colors";
import { clamp, zoneOf } from "@/lib/engine/court";
import type { Shot } from "@/lib/engine/report";
import type { Dist } from "@/lib/engine/stats";

// Charts shared by the match Stats tab (dark) and the scouting report (light).
export type Tone = "dark" | "light";

export const ROLE_COLORS: Record<string, string> = { OH: "#1c4fa3", MB: "#ef8a3a", OPP: "#d7263d", Pipe: "#7fd0ff", Dump: "#ffd23f", Other: "#8a94a6" };
/** for bars keyed by something without its own colour, such as hitters' jerseys */
const PALETTE = ["#1c4fa3", "#ef8a3a", "#d7263d", "#7fd0ff", "#ffd23f", "#5bbf7a", "#b48ef0", "#8a94a6"];
// same outcome colours as the bar charts (see lib/chart-colors)
const RESULT_COLORS: Record<string, string> = { "#": OUTCOME.kill, "=": OUTCOME.error, "/": OUTCOME.block, "-": OUTCOME.play, "!": OUTCOME.covered };

const chip = (on: boolean, tone: Tone) =>
  `min-h-11 min-w-11 rounded-lg px-3 text-sm font-semibold ${on ? (tone === "dark" ? "bg-white text-navy" : "bg-navy text-white") : tone === "dark" ? "bg-white/10" : "border border-line bg-surface"}`;

export function Big({ label, v, sub, tone = "dark" }: { label: string; v: number | null; sub: string; tone?: Tone }) {
  return (
    <div className={`rounded-lg p-2 text-center ${tone === "dark" ? "bg-white/5" : "border border-line bg-surface"}`}>
      <p className="font-display text-3xl font-extrabold leading-none">{v === null ? "–" : `${v}%`}</p>
      <p className="mt-1 text-xs font-semibold">{label}</p>
      <p className="text-xs opacity-70">{sub}</p>
    </div>
  );
}

/** A stacked bar, largest share first. `colors` maps keys to colours; other keys take colours from a palette. */
/** `prefix` goes before each key in labels, e.g. "#" for jersey numbers. Plain data, so server pages can pass it. */
export function DistBar({ label, d, colors = ROLE_COLORS, prefix = "" }: { label: string; d: Dist; colors?: Record<string, string>; prefix?: string }) {
  const entries = Object.entries(d).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  return (
    <div className="mb-1 grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2">
      <span className="text-xs font-semibold opacity-75">{label}</span>
      {total ? (
        <div className="flex h-6 overflow-hidden rounded">
          {entries.map(([k, v], i) => (
            <span key={k} className="flex items-center justify-center overflow-hidden whitespace-nowrap text-[11px] font-bold text-navy" style={{ width: `${(v / total) * 100}%`, background: colors[k] ?? PALETTE[i % PALETTE.length] }} title={`${prefix}${k}: ${v}`}>
              {v / total >= 0.18 ? `${prefix}${k} ${Math.round((v / total) * 100)}%` : ""}
            </span>
          ))}
        </div>
      ) : (
        <span className="text-xs opacity-70">no sets yet</span>
      )}
    </div>
  );
}

export function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {items.map(([label, c]) => (
        <span key={label}>
          <i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-middle ring-1 ring-black/20" style={{ background: c }} />
          {label}
        </span>
      ))}
    </div>
  );
}

/**
 * Attacks from takeoff to landing, with the defending half on top. Shots are drawn as if hit from the home half
 * (see asHome in lib/engine/report), so one chart serves either team.
 */
export function ShotChart({ shots, color, tone = "dark", filters = true }: { shots: Shot[]; color: string; tone?: Tone; filters?: boolean }) {
  const [who, setWho] = useState<number | null>(null);
  const [pass, setPass] = useState<"all" | "good" | "poor">("all");
  const hitters = [...new Set(shots.map((a) => a.jersey))].sort((a, b) => a - b);
  const shown = shots.filter((a) => (who === null || a.jersey === who) && (pass === "all" || a.goodPass === (pass === "good")));
  const W = 300;
  const k = W / 9;
  const H = 13 * k;
  // balls hit out land in a 1.5 m margin around the court; anything further is pinned to its edge
  const M = 1.5;
  const P = (p: { x: number; y: number }) => ({ x: clamp(p.y, -M, 9 + M) * k, y: (18 - clamp(p.x, 5, 18 + M)) * k });
  const zones: Record<number, number> = {};
  for (const a of shown) {
    const z = zoneOf("away", a.to)?.zone;
    if (z) zones[z] = (zones[z] ?? 0) + 1;
  }
  const centres = [1.5, 4.5, 7.5].flatMap((x) => [1.5, 4.5, 7.5].map((y) => ({ x: 9 + x, y })));
  return (
    <div>
      {filters && hitters.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-1.5 print:hidden">
          <button aria-pressed={who === null} onClick={() => setWho(null)} className={chip(who === null, tone)}>All</button>
          {hitters.map((h) => (
            <button key={h} aria-pressed={who === h} onClick={() => setWho(h)} className={chip(who === h, tone)}>#{h}</button>
          ))}
        </div>
      )}
      {filters && shots.some((s) => !s.goodPass) && (
        <div className="mb-2 flex flex-wrap gap-1.5 print:hidden">
          {(["all", "good", "poor"] as const).map((v) => (
            <button key={v} aria-pressed={pass === v} onClick={() => setPass(v)} className={chip(pass === v, tone)}>
              {v === "all" ? "Any pass" : v === "good" ? "Good pass" : "Poor pass"}
            </button>
          ))}
        </div>
      )}
      <svg viewBox={`${-M * k - 6} ${-M * k - 6} ${W + 2 * M * k + 12} ${H + M * k + 12}`} className="mx-auto block w-full max-w-[18rem]" role="img" aria-label={`${shown.length} attacks`}>
        <rect x={0} y={0} width={W} height={9 * k} fill="#ef8a3a" stroke="#fff" strokeWidth={2} />
        <rect x={0} y={9 * k} width={W} height={4 * k} fill="#ef8a3a" opacity={0.55} />
        <line x1={0} y1={6 * k} x2={W} y2={6 * k} stroke="#fff" strokeWidth={1.5} />
        <line x1={0} y1={12 * k} x2={W} y2={12 * k} stroke="#fff" strokeWidth={1.5} />
        {centres.map((c) => {
          const z = zoneOf("away", c)!.zone;
          const p = P(c);
          return zones[z] ? <text key={z} x={p.x} y={p.y + 6} textAnchor="middle" fontSize={16} fontWeight={800} fill="#fff" opacity={0.7}>{zones[z]}</text> : null;
        })}
        <line x1={-4} y1={9 * k} x2={W + 4} y2={9 * k} stroke="#0d1b33" strokeWidth={5} />
        {shown.map((a, i) => {
          const s = P(a.via);
          const e = P(a.to);
          const c = RESULT_COLORS[a.grade ?? "-"] ?? "#fff";
          return (
            <g key={i}>
              <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke={c} strokeWidth={2.2} opacity={0.9} />
              <circle cx={e.x} cy={e.y} r={4} fill={c} stroke="#0d1b33" strokeWidth={0.8} />
              <circle cx={s.x} cy={s.y} r={3} fill={color} stroke="#fff" />
            </g>
          );
        })}
      </svg>
      <Legend items={[["Kill", RESULT_COLORS["#"]], ["Dug", RESULT_COLORS["-"]], ["Blocked", RESULT_COLORS["/"]], ["Covered", RESULT_COLORS["!"]], ["Error", RESULT_COLORS["="]]]} />
      <p className="mt-1 text-xs opacity-70">{shown.length} attack{shown.length === 1 ? "" : "s"} shown. Numbers are landings per zone.</p>
    </div>
  );
}

/**
 * The receiving half seen from behind the server (net at the bottom), shaded by how often the ball landed in each
 * zone. `counts` is keyed by zone number of the receiving team.
 */
export function ZoneMap({ counts, label }: { counts: Record<number, number>; label: string }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const k = 30;
  const cells = [1.5, 4.5, 7.5].flatMap((x) => [1.5, 4.5, 7.5].map((y) => ({ x: 9 + x, y })));
  return (
    <svg viewBox={`-4 -4 ${9 * k + 8} ${9 * k + 14}`} className="mx-auto block w-full max-w-[13rem]" role="img" aria-label={label}>
      <rect x={0} y={0} width={9 * k} height={9 * k} fill="#ef8a3a" stroke="#fff" strokeWidth={2} />
      {cells.map((c) => {
        const z = zoneOf("away", c)!.zone;
        const n = counts[z] ?? 0;
        const sx = (c.y - 1.5) * k;
        const sy = (18 - c.x - 1.5) * k;
        return (
          <g key={z}>
            <rect x={sx + 2} y={sy + 2} width={3 * k - 4} height={3 * k - 4} rx={4} fill="#0d1b33" opacity={total ? (n / total) * 0.9 : 0} />
            <text x={sx + 1.5 * k} y={sy + 1.5 * k - 4} textAnchor="middle" fontSize={13} fontWeight={700} fill="#fff" opacity={0.75}>zone {z}</text>
            <text x={sx + 1.5 * k} y={sy + 1.5 * k + 16} textAnchor="middle" fontSize={20} fontWeight={800} fill="#fff">{total ? `${Math.round((n / total) * 100)}%` : "–"}</text>
          </g>
        );
      })}
      <line x1={-3} y1={9 * k + 4} x2={9 * k + 3} y2={9 * k + 4} stroke="#0d1b33" strokeWidth={5} />
    </svg>
  );
}
