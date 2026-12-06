"use client";

import { useState } from "react";
import type { MatchState } from "@/lib/engine/engine";
import { zoneOf } from "@/lib/engine/court";
import { allRallies, computeStats, eff, pct, PASS_RATING, type Dist } from "@/lib/engine/stats";
import { other, SIDES, type Side, type Touch } from "@/lib/engine/types";

const ROLE_COLORS: Record<string, string> = { OH: "#1c4fa3", MB: "#ef8a3a", OPP: "#d7263d", Pipe: "#7fd0ff", Dump: "#ffd23f", Other: "#8a94a6" };
const RESULT_COLORS: Record<string, string> = { "#": "#ffd23f", "=": "#ff5a6e", "/": "#b9c3d6", "-": "#ffffff", "!": "#7fd0ff" };

export function StatsView({ state, names, colors }: { state: MatchState; names: Record<Side, string>; colors: Record<Side, string> }) {
  const [side, setSide] = useState<Side>("away");
  const st = computeStats(state);
  const t = st.team[side];
  const players = Object.entries(st.players[side]).map(([j, p]) => ({ j: Number(j), ...p })).sort((a, b) => a.j - b.j);
  const setters = Object.entries(st.setter[side]);
  const rots = [1, 2, 3, 4, 5, 6];
  const cell = "px-1.5 py-1.5 text-right tabular-nums";

  return (
    <div className="h-full overflow-y-auto px-3 pb-6 pt-3">
      <div className="mb-3 grid grid-cols-2 gap-2" role="tablist">
        {SIDES.map((s) => (
          <button key={s} role="tab" aria-selected={side === s} onClick={() => setSide(s)} className={`min-h-11 truncate rounded-lg px-2 font-semibold ${side === s ? "bg-white text-navy" : "bg-white/10"}`}>
            {names[s]}
          </button>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <Big label="Side-out" v={pct(t.soWon, t.soAtt)} sub={`${t.soWon}/${t.soAtt}`} />
        <Big label="Break point" v={pct(t.bpWon, t.bpAtt)} sub={`${t.bpWon}/${t.bpAtt}`} />
        <Big label="First-ball SO" v={pct(t.fbsoWon, t.soAtt)} sub={`${t.fbsoWon}/${t.soAtt}`} />
      </div>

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
      <ShotChart state={state} side={side} color={colors[side]} />

      {setters.length > 0 && (
        <>
          <h3 className="mb-1 mt-5 font-display text-xl font-bold">Setter: where the sets go</h3>
          {setters.map(([j, s]) => (
            <div key={j} className="mb-3">
              <p className="mb-1 text-sm font-semibold">#{j} · {s.total} sets</p>
              <DistBar label="Good pass" d={s.byPass.good} />
              <DistBar label="Poor pass" d={s.byPass.poor} />
              {Object.keys(s.late).length > 0 && <DistBar label="Score 20+" d={s.late} />}
            </div>
          ))}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {Object.entries(ROLE_COLORS).map(([k, c]) => <span key={k}><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: c }} />{k}</span>)}
          </div>
        </>
      )}

      <h3 className="mb-1 mt-5 font-display text-xl font-bold">Players</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[22rem] text-sm">
          <thead className="text-xs text-[#9fb0cc]">
            <tr><th className="py-1 text-left">#</th><th className={cell}>Att</th><th className={cell}>K</th><th className={cell}>E</th><th className={cell}>Eff</th><th className={cell}>Srv</th><th className={cell}>Ace</th><th className={cell}>SE</th><th className={cell}>Pass</th><th className={cell}>Blk</th></tr>
          </thead>
          <tbody>
            {players.map((p) => {
              const e = eff(p.attack);
              return (
                <tr key={p.j} className="border-t border-white/10">
                  <td className="py-1.5 font-display text-base font-bold">{p.j}</td>
                  <td className={cell}>{p.attack.att || ""}</td>
                  <td className={cell}>{p.attack.kill || ""}</td>
                  <td className={cell}>{p.attack.err + p.attack.blocked || ""}</td>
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

function Big({ label, v, sub }: { label: string; v: number | null; sub: string }) {
  return (
    <div className="rounded-lg bg-white/5 p-2">
      <p className="font-display text-3xl font-extrabold leading-none">{v === null ? "–" : `${v}%`}</p>
      <p className="mt-1 text-xs font-semibold">{label}</p>
      <p className="text-xs text-[#9fb0cc]">{sub}</p>
    </div>
  );
}

function DistBar({ label, d }: { label: string; d: Dist }) {
  const total = Object.values(d).reduce((a, b) => a + b, 0);
  return (
    <div className="mb-1 grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2">
      <span className="text-xs font-semibold text-[#cfdcff]">{label}</span>
      {total ? (
        <div className="flex h-6 overflow-hidden rounded">
          {Object.entries(d).map(([k, v]) => (
            <span key={k} className="flex items-center justify-center text-[11px] font-bold text-navy" style={{ width: `${(v / total) * 100}%`, background: ROLE_COLORS[k] ?? "#8a94a6" }} title={`${k} ${v}`}>
              {v / total >= 0.15 ? `${Math.round((v / total) * 100)}%` : ""}
            </span>
          ))}
        </div>
      ) : (
        <span className="text-xs text-[#9fb0cc]">no sets yet</span>
      )}
    </div>
  );
}

/** Every attack of one team drawn from takeoff to landing on the opponent's half. */
function ShotChart({ state, side, color }: { state: MatchState; side: Side; color: string }) {
  const attacks = allRallies(state)
    .concat(state.rally ? [state.rally] : [])
    .flatMap((r) => r.touches)
    .filter((t): t is Touch & { via: NonNullable<Touch["via"]>; to: NonNullable<Touch["to"]> } => t.side === side && t.skill === "attack" && !!t.via && !!t.to);
  const [who, setWho] = useState<number | null>(null);
  const hitters = [...new Set(attacks.map((a) => a.jersey))].sort((a, b) => a - b);
  const shown = who === null ? attacks : attacks.filter((a) => a.jersey === who);
  // draw the defending half on top, attackers' front zone below: width 9m, height 13m (opponent 9m + 4m of own side)
  const W = 300;
  const k = W / 9;
  const H = 13 * k;
  const opp = other(side);
  const P = (p: { x: number; y: number }) => {
    // put the opponent's half at the top whichever side attacked
    const depthFromNet = side === "home" ? p.x - 9 : 9 - p.x; // + into opponent half
    const lateral = side === "home" ? p.y : 9 - p.y; // attackers' left on screen left
    return { x: lateral * k, y: (9 - depthFromNet) * k };
  };
  const zones = attacks.reduce<Record<string, number>>((m, a) => {
    const z = zoneOf(opp, a.to)?.zone;
    if (z) m[z] = (m[z] ?? 0) + 1;
    return m;
  }, {});
  return (
    <div>
      {hitters.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          <button aria-pressed={who === null} onClick={() => setWho(null)} className={`min-h-10 rounded-lg px-3 text-sm font-semibold ${who === null ? "bg-white text-navy" : "bg-white/10"}`}>All</button>
          {hitters.map((h) => (
            <button key={h} aria-pressed={who === h} onClick={() => setWho(h)} className={`min-h-10 min-w-10 rounded-lg px-2 text-sm font-semibold ${who === h ? "bg-white text-navy" : "bg-white/10"}`}>#{h}</button>
          ))}
        </div>
      )}
      <svg viewBox={`-6 -6 ${W + 12} ${H + 12}`} className="mx-auto block w-full max-w-[15rem]" role="img" aria-label={`${shown.length} attacks`}>
        <rect x={0} y={0} width={W} height={9 * k} fill="#ef8a3a" stroke="#fff" strokeWidth={2} />
        <rect x={0} y={9 * k} width={W} height={4 * k} fill="#ef8a3a" opacity={0.55} />
        <line x1={0} y1={6 * k} x2={W} y2={6 * k} stroke="#fff" strokeWidth={1.5} />
        <line x1={0} y1={12 * k} x2={W} y2={12 * k} stroke="#fff" strokeWidth={1.5} />
        {Object.entries(zones).map(([z, n]) => {
          const center = [1.5, 4.5, 7.5].flatMap((x) => [1.5, 4.5, 7.5].map((y) => ({ x, y })));
          const c = center.find((cc) => zoneOf(opp, side === "home" ? { x: 9 + (9 - cc.y), y: cc.x } : { x: 9 - (9 - cc.y), y: 9 - cc.x })?.zone === Number(z));
          return c ? <text key={z} x={c.x * k} y={c.y * k + 6} textAnchor="middle" fontSize={16} fontWeight={800} fill="#fff" opacity={0.6}>{n}</text> : null;
        })}
        <line x1={-4} y1={9 * k} x2={W + 4} y2={9 * k} stroke="#0d1b33" strokeWidth={5} />
        {shown.map((a, i) => {
          const s = P(a.via);
          const e = P(a.to);
          return (
            <g key={i}>
              <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke={RESULT_COLORS[a.grade ?? "-"] ?? "#fff"} strokeWidth={2.2} opacity={0.9} />
              <circle cx={e.x} cy={e.y} r={4} fill={RESULT_COLORS[a.grade ?? "-"] ?? "#fff"} />
              <circle cx={s.x} cy={s.y} r={3} fill={color} stroke="#fff" />
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {[["#", "Kill"], ["-", "Dug"], ["/", "Blocked"], ["!", "Covered"], ["=", "Error"]].map(([g, l]) => (
          <span key={g}><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: RESULT_COLORS[g] }} />{l}</span>
        ))}
      </div>
    </div>
  );
}
