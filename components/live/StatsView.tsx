"use client";

import { useState } from "react";
import { Big, DistBar, Legend, ROLE_COLORS, ShotChart } from "@/components/charts";
import { AttackChart, ChartCard, HeadToHead, PlusMinusChart, PointSources, RotationChart, Runs, ScoreFlow } from "@/components/stats/MatchCharts";
import { PlayerAnalytics } from "@/components/stats/PlayerAnalytics";
import { teamSeries } from "@/lib/chart-colors";
import type { MatchState } from "@/lib/engine/engine";
import { buildReport, insights } from "@/lib/engine/report";
import { eff, pct, PASS_RATING } from "@/lib/engine/stats";
import { SIDES, type Side } from "@/lib/engine/types";

export function StatsView({ state, names, colors }: { state: MatchState; names: Record<Side, string>; colors: Record<Side, string> }) {
  const [tab, setTab] = useState<"overview" | Side>("overview");
  const series = teamSeries(colors);
  const played = state.sets.some((s) => s.rallies.some((r) => r.winner));
  const tabs = (
    <div className="mb-3 grid grid-cols-3 gap-1.5" role="tablist" aria-label="Stats">
      {(["overview", ...SIDES] as const).map((t) => (
        <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-11 truncate rounded-lg px-2 text-sm font-semibold transition-colors duration-150 ${tab === t ? "bg-white text-navy" : "bg-white/10 active:bg-white/20"}`}>
          {t === "overview" ? "Overview" : names[t]}
        </button>
      ))}
    </div>
  );
  if (tab === "overview")
    return (
      <div className="h-full overflow-y-auto px-3 pb-6 pt-3">
        {tabs}
        {played ? (
          <>
            <ScoreFlow state={state} names={names} series={series} />
            <HeadToHead state={state} names={names} series={series} />
            <PointSources state={state} names={names} />
            <Runs state={state} names={names} series={series} />
          </>
        ) : (
          <p className="py-10 text-center text-[#cfdcff]">Charts appear once the first rally is in.</p>
        )}
      </div>
    );
  return <TeamStats key={tab} state={state} side={tab} colors={colors} tabs={tabs} />;
}

function TeamStats({ state, side, colors, tabs }: { state: MatchState; side: Side; colors: Record<Side, string>; tabs: React.ReactNode }) {
  const rep = buildReport([{ state, side }]);
  const t = rep.team;
  const findings = insights(rep, (j) => `#${j}`, 0.5);
  const players = Object.entries(rep.players).map(([j, p]) => ({ j: Number(j), ...p })).sort((a, b) => a.j - b.j);
  const setters = Object.entries(rep.setters);
  const rots = [1, 2, 3, 4, 5, 6];
  const cell = "px-1.5 py-1.5 text-right tabular-nums";

  return (
    <div className="h-full overflow-y-auto px-3 pb-6 pt-3">
      {tabs}

      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <Big label="Side-out" v={pct(t.soWon, t.soAtt)} sub={`${t.soWon}/${t.soAtt}`} />
        <Big label="Break point" v={pct(t.bpWon, t.bpAtt)} sub={`${t.bpWon}/${t.bpAtt}`} />
        <Big label="First-ball SO" v={pct(t.fbsoWon, t.soAtt)} sub={`${t.fbsoWon}/${t.soAtt}`} />
      </div>

      {findings.length > 0 && (
        <div className="mb-4 rounded-lg bg-ball/15 p-3">
          <h3 className="mb-1 font-display text-xl font-bold text-ball">What stands out</h3>
          <ul className="list-disc space-y-1 pl-4 text-sm">{findings.slice(0, 4).map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      )}

      <ChartCard title="Player by player" sub="Pick a player for their attacking, serving and passing.">
        <PlayerAnalytics source={rep} roster={state.setup[side].roster} color={colors[side]} />
      </ChartCard>
      <PlusMinusChart source={rep} names={Object.fromEntries(state.setup[side].roster.map((p) => [p.jersey, p.name]))} />
      <RotationChart state={state} side={side} />
      <AttackChart state={state} side={side} />

      <h3 className="mb-1 font-display text-xl font-bold">By rotation (setter position)</h3>
      <div className="mb-5 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-[#9fb0cc]">
            <tr><th className="py-1 text-left">Rot</th>{rots.map((r) => <th key={r} className={cell}>{r}</th>)}</tr>
          </thead>
          <tbody>
            <tr className="border-t border-white/10"><td className="py-1.5 font-semibold">SO%</td>{rots.map((r) => <td key={r} className={cell}>{fmt(pct(t.byRot[r]?.soWon ?? 0, t.byRot[r]?.soAtt ?? 0))}</td>)}</tr>
            <tr className="border-t border-white/10"><td className="py-1.5 font-semibold">BP%</td>{rots.map((r) => <td key={r} className={cell}>{fmt(pct(t.byRot[r]?.bpWon ?? 0, t.byRot[r]?.bpAtt ?? 0))}</td>)}</tr>
          </tbody>
        </table>
      </div>

      <h3 className="mb-1 font-display text-xl font-bold">Shot chart</h3>
      <ShotChart key={side} shots={rep.shots} color={colors[side]} />

      {setters.length > 0 && (
        <>
          <h3 className="mb-1 mt-5 font-display text-xl font-bold">Setter: where the sets go</h3>
          {setters.map(([j, s]) => (
            <div key={j} className="mb-3">
              <p className="mb-1 text-sm font-semibold">#{j} · {s.total} sets</p>
              <DistBar label="Good pass" d={s.byPass.good} />
              <DistBar label="Poor pass" d={s.byPass.poor} />
              {Object.keys(s.late).length > 0 && <DistBar label="Score 20+" d={s.late} />}
              {rep.setterTargets[Number(j)] && <DistBar label="To hitter" d={sumTargets(rep.setterTargets[Number(j)])} colors={{}} prefix="#" />}
            </div>
          ))}
          <Legend items={Object.entries(ROLE_COLORS)} />
        </>
      )}

      <h3 className="mb-1 mt-5 font-display text-xl font-bold">Players</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[22rem] text-sm">
          <thead className="text-xs text-[#9fb0cc]">
            <tr><th className="py-1 text-left">#</th><th className={cell}>Att</th><th className={cell}>K</th><th className={cell} title="Hitting errors">E</th><th className={cell} title="Blocked">B</th><th className={cell}>Eff</th><th className={cell}>Srv</th><th className={cell}>Ace</th><th className={cell}>SE</th><th className={cell}>Pass</th><th className={cell}>Blk</th></tr>
          </thead>
          <tbody>
            {players.map((p) => {
              const e = eff(p.attack);
              return (
                <tr key={p.j} className="border-t border-white/10">
                  <td className="py-1.5 font-display text-base font-bold">{p.j}</td>
                  <td className={cell}>{p.attack.att || ""}</td>
                  <td className={cell}>{p.attack.kill || ""}</td>
                  <td className={cell}>{p.attack.err || ""}</td>
                  <td className={cell}>{p.attack.blocked || ""}</td>
                  <td className={cell}>{e === null ? "" : e.toFixed(3).replace(/^0/, "").replace(/^-0/, "-")}</td>
                  <td className={cell}>{p.serve.att || ""}</td>
                  <td className={cell}>{p.serve.ace || ""}</td>
                  <td className={cell}>{p.serve.err || ""}</td>
                  <td className={cell}>{p.receive.n ? (p.receive.sum / p.receive.n).toFixed(2) : ""}</td>
                  <td className={cell}>{p.block.stuff || ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!players.length && <p className="py-3 text-sm text-[#cfdcff]">No touches recorded yet.</p>}
      </div>
      <p className="mt-2 text-xs text-[#9fb0cc]">Pass rating: # = {PASS_RATING["#"]}, + = {PASS_RATING["+"]}, ! = {PASS_RATING["!"]}, − = {PASS_RATING["-"]}, / = {PASS_RATING["/"]}, error = 0. Efficiency = (kills − errors − blocked) ÷ attempts.</p>
    </div>
  );
}

const fmt = (v: number | null) => (v === null ? "–" : `${v}`);

const sumTargets = (t: { good: Record<number, number>; poor: Record<number, number> }) => {
  const d: Record<string, number> = {};
  for (const m of [t.good, t.poor]) for (const [k, v] of Object.entries(m)) d[k] = (d[k] ?? 0) + v;
  return d;
};
