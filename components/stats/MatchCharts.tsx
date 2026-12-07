"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ATTACK_COLORS, CHART_SURFACE, OUTCOME, SLOTS } from "@/lib/chart-colors";

/** how points came, in the outcome colours every other chart uses */
const POINT_COLORS = { kill: OUTCOME.kill, ace: OUTCOME.ace, block: OUTCOME.block, error: OUTCOME.error } as const;
import { attackers, compare, LOWER_IS_BETTER, POINT_KINDS, pointsBy, rotations, runs, scoreFlow, type CompareRow } from "@/lib/engine/analytics";
import type { MatchState } from "@/lib/engine/engine";
import { plusMinus, type PlayerSource } from "@/lib/engine/player";
import { SIDES, type Side } from "@/lib/engine/types";

// Charts for one match, drawn on the dark match screen. Team series use teamSeries() colours; categories use
// the validated SLOTS in fixed order. Text is always white or muted, never the series colour.

const INK = "#e8eef9";
const MUTED = "#9fb0cc";
const GRID = "rgba(255,255,255,0.08)";
const tick = { fill: MUTED, fontSize: 11 };

type Names = Record<Side, string>;
type Series = Record<Side, string>;

export function ChartCard({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-xl border border-white/10 p-3">
      <h3 className="font-display text-xl font-bold leading-tight">{title}</h3>
      {sub && <p className="mb-2 text-xs text-[#9fb0cc]">{sub}</p>}
      {children}
    </section>
  );
}

function Tip({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-white/15 bg-navy px-3 py-2 text-xs leading-relaxed text-white shadow-lg">{children}</div>;
}

export function Legend({ items }: { items: [string, string][] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-[#e8eef9]">
      {items.map(([label, c]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** The score through a set, rally by rally: who led, when the runs came, how it was closed out. */
export function ScoreFlow({ state, names, series }: { state: MatchState; names: Names; series: Series }) {
  const sets = scoreFlow(state).filter((s) => s.points.length > 1);
  const [pick, setPick] = useState<number | null>(null);
  const shown = sets.find((s) => s.n === pick) ?? sets.at(-1);
  if (!shown) return null;
  const last = shown.points.at(-1)!;
  const endLabel = (side: Side) =>
    function EndLabel(p: { x?: number | string; y?: number | string; index?: number }) {
      if (p.index !== shown.points.length - 1) return null;
      return (
        <text x={Number(p.x) + 6} y={Number(p.y) + 4} fill={INK} fontSize={12} fontWeight={800}>
          {last[side]}
        </text>
      );
    };
  return (
    <ChartCard title="Score flow" sub="The score after every rally. Steep runs are scoring streaks.">
      {sets.length > 1 && (
        <div className="mb-2 flex gap-1.5" role="group" aria-label="Set">
          {sets.map((s) => (
            <button key={s.n} aria-pressed={s === shown} onClick={() => setPick(s.n)} className={`min-h-9 rounded-lg px-3 text-xs font-bold ${s === shown ? "bg-white text-navy" : "bg-white/10 active:bg-white/20"}`}>
              Set {s.n}
            </button>
          ))}
        </div>
      )}
      <Legend items={SIDES.map((s) => [`${names[s]} ${last[s]}`, series[s]])} />
      <div className="h-52" role="img" aria-label={`Set ${shown.n}: ${names.home} ${last.home}, ${names.away} ${last.away}, after ${last.rally} rallies`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={shown.points} margin={{ top: 6, right: 26, bottom: 0, left: -18 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="rally" tick={tick} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={24} />
            <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip
              cursor={{ stroke: "rgba(255,255,255,0.35)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof shown.points)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <Tip>
                    <p className="font-bold">{p.rally ? `Rally ${p.rally}` : "Start"}</p>
                    {SIDES.map((s) => (
                      <p key={s} className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: series[s] }} />
                        {names[s]} {p[s]}
                        {p.winner === s && <span className="text-[#9fb0cc]">· won it</span>}
                      </p>
                    ))}
                  </Tip>
                );
              }}
            />
            {SIDES.map((s) => (
              <Line
                key={s}
                type="stepAfter"
                dataKey={s}
                name={names[s]}
                stroke={series[s]}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 5, stroke: CHART_SURFACE, strokeWidth: 2 }}
                isAnimationActive={false}
                label={endLabel(s)}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/** Where each team's points came from: earned (kills, aces, blocks) or handed over by the other side. */
export function PointSources({ state, names }: { state: MatchState; names: Names }) {
  const p = pointsBy(state);
  const data = SIDES.map((s) => ({ team: names[s], ...p[s], total: Object.values(p[s]).reduce((a, b) => a + b, 0) }));
  return (
    <ChartCard title="How the points came" sub="Earned points against points from the other team's errors.">
      <Legend items={POINT_KINDS.map(([k, label]) => [label, POINT_COLORS[k]])} />
      <div className="h-32">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 30, bottom: 0, left: 0 }} barCategoryGap={10}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="team" tick={{ ...tick, fill: INK, fontWeight: 700 }} tickLine={false} axisLine={false} width={92} />
            <Tooltip
              cursor={{ fill: "rgba(255,255,255,0.06)", stroke: "none" }}
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !d) return null;
                return (
                  <Tip>
                    <p className="font-bold">{d.team} · {d.total} points</p>
                    {POINT_KINDS.map(([k, label]) => (
                      <p key={k} className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm" style={{ background: POINT_COLORS[k] }} />
                        {label} {d[k]}
                      </p>
                    ))}
                  </Tip>
                );
              }}
            />
            {POINT_KINDS.map(([k, label], i) => (
              <Bar key={k} dataKey={k} name={label} stackId="p" fill={POINT_COLORS[k]} stroke={CHART_SURFACE} strokeWidth={2} radius={i === POINT_KINDS.length - 1 ? [0, 4, 4, 0] : 0} isAnimationActive={false}>
                <LabelList dataKey={k} position="center" fill="#0d1b33" fontSize={11} fontWeight={800} formatter={(v: unknown) => (Number(v) >= 2 ? String(v) : "")} />
                {i === POINT_KINDS.length - 1 && <LabelList dataKey="total" position="right" fill={INK} fontSize={12} fontWeight={800} />}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/** Head to head, one measure per row: each row's two bars share that row's scale. */
export function HeadToHead({ state, names, series }: { state: MatchState; names: Names; series: Series }) {
  const rows = compare(state);
  const scale = (r: CompareRow) => (r.unit === "%" ? 100 : r.unit === "/3" ? 3 : Math.max(0.001, Math.abs(r.home ?? 0), Math.abs(r.away ?? 0)));
  const show = (r: CompareRow, v: number | null) => (v === null ? "–" : r.unit === "%" ? `${v}%` : r.unit === "/3" ? v.toFixed(2) : v.toFixed(3).replace(/^0/, "").replace(/^-0/, "-"));
  const better = (r: CompareRow): Side | null => {
    if (r.home === null || r.away === null || r.home === r.away) return null;
    const homeHigher = r.home > r.away;
    return LOWER_IS_BETTER.has(r.label) ? (homeHigher ? "away" : "home") : homeHigher ? "home" : "away";
  };
  return (
    <ChartCard title="Head to head" sub="The stronger side in each row is in bold.">
      <Legend items={SIDES.map((s) => [names[s], series[s]])} />
      <dl className="space-y-2.5">
        {rows.map((r) => {
          const b = better(r);
          return (
            <div key={r.label}>
              <dt className="text-center text-xs font-semibold text-[#9fb0cc]">{r.label}</dt>
              <dd className="grid grid-cols-[3.25rem_1fr_1fr_3.25rem] items-center gap-1.5">
                {SIDES.map((s) => {
                  const v = r[s];
                  const w = v === null ? 0 : Math.max(0, Math.min(1, v / scale(r))) * 100;
                  const bar = (
                    <div key={`${s}-bar`} className={`flex h-2.5 ${s === "home" ? "justify-end" : ""}`} title={`${names[s]}: ${r.detail[s]}`}>
                      <span className="h-full rounded-full" style={{ width: `${w}%`, minWidth: v ? 4 : 0, background: series[s] }} />
                    </div>
                  );
                  const val = (
                    <span key={`${s}-v`} className={`text-sm tabular-nums ${s === "home" ? "text-left" : "text-right"} ${b === s ? "font-extrabold text-white" : "text-[#cfdcff]"}`}>
                      {show(r, v)}
                    </span>
                  );
                  return s === "home" ? [val, bar] : [bar, val];
                })}
              </dd>
            </div>
          );
        })}
      </dl>
    </ChartCard>
  );
}

/** Momentum in four numbers: the longest scoring run and the biggest lead for each team. */
export function Runs({ state, names, series }: { state: MatchState; names: Names; series: Series }) {
  const r = runs(state);
  const tile = (s: Side, label: string, v: number, set: number) => (
    <div key={`${s}${label}`} className="rounded-lg bg-white/5 p-2.5">
      <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-[#9fb0cc]">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: series[s] }} aria-hidden="true" />
        {names[s]}
      </p>
      <p className="font-display text-3xl font-extrabold leading-none">{v}</p>
      <p className="text-xs text-[#cfdcff]">{label}{v ? ` · set ${set}` : ""}</p>
    </div>
  );
  return (
    <ChartCard title="Runs and leads">
      <div className="grid grid-cols-2 gap-2">
        {SIDES.map((s) => tile(s, "longest run", r[s].run, r[s].runSet))}
        {SIDES.map((s) => tile(s, "biggest lead", r[s].lead, r[s].leadSet))}
      </div>
    </ChartCard>
  );
}

/** One team's side-out and break-point percentage in each rotation. */
export function RotationChart({ state, side }: { state: MatchState; side: Side }) {
  const data = rotations(state, side);
  if (!data.some((d) => d.so !== null || d.bp !== null)) return null;
  const series: [keyof (typeof data)[number], string, string][] = [
    ["so", "Side-out %", SLOTS[0]],
    ["bp", "Break point %", SLOTS[1]],
  ];
  return (
    <ChartCard title="By rotation" sub="Rotation 1 = setter in P1; the order runs 1, 6, 5, 4, 3, 2 as the team rotates. Low bars are the rotations to fix or attack.">
      <Legend items={series.map(([, l, c]) => [l, c])} />
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 14, right: 0, bottom: 0, left: -18 }} barGap={2} barCategoryGap="22%">
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="rot" tick={tick} tickLine={false} axisLine={{ stroke: GRID }} tickFormatter={(v) => `R${v}`} />
            <YAxis tick={tick} tickLine={false} axisLine={false} domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => `${v}%`} />
            <Tooltip
              cursor={{ fill: "rgba(255,255,255,0.06)", stroke: "none" }}
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !d) return null;
                return (
                  <Tip>
                    <p className="font-bold">Rotation {d.rot}</p>
                    <p>Side-out {d.so === null ? "–" : `${d.so}%`} <span className="text-[#9fb0cc]">({d.soN})</span></p>
                    <p>Break point {d.bp === null ? "–" : `${d.bp}%`} <span className="text-[#9fb0cc]">({d.bpN})</span></p>
                  </Tip>
                );
              }}
            />
            {series.map(([k, l, c]) => (
              <Bar key={k} dataKey={k} name={l} fill={c} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/** One team's attackers: what each swing turned into, most used first. */
export function AttackChart({ state, side }: { state: MatchState; side: Side }) {
  const data = attackers(state, side).map((a) => ({ ...a, who: `#${a.jersey}` }));
  if (!data.length) return null;
  // same colours as "What each attack became" in Player by player
  const parts: ["kill" | "error" | "blocked" | "play", string, string][] = [
    ["kill", "Kill", ATTACK_COLORS.kill],
    ["error", "Error", ATTACK_COLORS.error],
    ["blocked", "Blocked", ATTACK_COLORS.blocked],
    ["play", "Kept in play", ATTACK_COLORS.play],
  ];
  const fmt = (e: number | null) => (e === null ? "–" : e.toFixed(3).replace(/^0/, "").replace(/^-0/, "-"));
  return (
    <ChartCard title="Attackers" sub="Every attack by result. The number at the end is efficiency.">
      <Legend items={parts.map(([, l, c]) => [l, c])} />
      <div style={{ height: data.length * 34 + 10 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 44, bottom: 0, left: -12 }} barCategoryGap={6}>
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis type="category" dataKey="who" tick={{ ...tick, fill: INK, fontWeight: 700, fontSize: 12 }} tickLine={false} axisLine={false} width={44} />
            <Tooltip
              cursor={{ fill: "rgba(255,255,255,0.06)", stroke: "none" }}
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !d) return null;
                return (
                  <Tip>
                    <p className="font-bold">{d.who} · {d.att} attacks</p>
                    {parts.map(([k, l, c]) => (
                      <p key={k} className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm" style={{ background: c }} />
                        {l} {d[k]}
                      </p>
                    ))}
                    <p className="text-[#9fb0cc]">Efficiency {fmt(d.eff)}</p>
                  </Tip>
                );
              }}
            />
            {parts.map(([k, l, c], i) => (
              <Bar key={k} dataKey={k} name={l} stackId="a" fill={c} stroke={CHART_SURFACE} strokeWidth={2} radius={i === parts.length - 1 ? [0, 4, 4, 0] : 0} isAnimationActive={false}>
                <LabelList dataKey={k} position="center" fill="#0d1b33" fontSize={11} fontWeight={800} formatter={(v: unknown) => (Number(v) >= 2 ? String(v) : "")} />
                {i === parts.length - 1 && <LabelList dataKey="eff" position="right" fill={INK} fontSize={11} fontWeight={700} formatter={(v: unknown) => fmt(v as number | null)} />}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");

/** Points won minus points lost while each player was on court: a diverging bar around zero. */
export function PlusMinusChart({ source, names }: { source: PlayerSource; names: Record<number, string | null | undefined> }) {
  const data = plusMinus(source).map((p) => ({ ...p, who: `#${p.jersey}`, label: signed(p.pm) }));
  if (!data.length) return null;
  const max = Math.max(1, ...data.map((d) => Math.abs(d.pm)));
  // room past the longest bar on both sides, so its number never runs into the jersey labels
  const room = max * 1.35 + 1;
  const [up, down] = [SLOTS[0], SLOTS[1]];
  return (
    <ChartCard title="Plus/minus" sub="Points won minus points lost while each player was on court, liberos included.">
      <Legend items={[["Team ahead with them on", up], ["Team behind", down]]} />
      <div style={{ height: data.length * 30 + 10 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: -12 }} barCategoryGap={5}>
            <XAxis type="number" hide domain={[-room, room]} />
            <YAxis type="category" dataKey="who" tick={{ ...tick, fill: INK, fontWeight: 700, fontSize: 12 }} tickLine={false} axisLine={false} width={44} />
            <ReferenceLine x={0} stroke="rgba(255,255,255,0.35)" />
            <Tooltip
              cursor={{ fill: "rgba(255,255,255,0.06)", stroke: "none" }}
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !d) return null;
                return (
                  <Tip>
                    <p className="font-bold">{d.who}{names[d.jersey] ? ` ${names[d.jersey]}` : ""} · {d.label}</p>
                    <p>{d.rallies} rallies on court in {d.sets} set{d.sets === 1 ? "" : "s"}</p>
                    <p className="text-[#9fb0cc]">{d.won} won, {d.lost} lost</p>
                  </Tip>
                );
              }}
            />
            <Bar dataKey="pm" radius={4} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.jersey} fill={d.pm >= 0 ? up : down} />
              ))}
              <LabelList dataKey="label" position="right" fill={INK} fontSize={11} fontWeight={800} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
