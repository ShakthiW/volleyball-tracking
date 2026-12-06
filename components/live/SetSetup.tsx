"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { other, type Lineup, type MatchSetup, type Side, type TeamSetup } from "@/lib/engine/types";

// Court order for a lineup card seen from the team's own side: front row at the net
const CARD: number[][] = [
  [3, 2, 1],
  [4, 5, 0],
];

function guess5_1(team: TeamSetup): Lineup {
  const by = (pos: string) => team.roster.filter((p) => p.position === pos).map((p) => p.jersey);
  const [s] = by("S");
  const oh = by("OH");
  const mb = by("MB");
  const [opp] = by("OPP");
  const liberos = by("L").slice(0, 1);
  if (s !== undefined && oh.length >= 2 && mb.length >= 2 && opp !== undefined)
    return { positions: [s, oh[0], mb[0], opp, oh[1], mb[1]], liberos, liberoReplaces: [mb[0], mb[1]] };
  return { positions: [], liberos, liberoReplaces: [] };
}

export function SetSetup({
  setup,
  setNo,
  previous,
  defaultServer,
  colors,
  onStart,
}: {
  setup: MatchSetup;
  setNo: number;
  previous?: Record<Side, Lineup>;
  defaultServer: Side;
  colors: Record<Side, string>;
  onStart: (lineups: Record<Side, Lineup>, firstServer: Side) => void;
}) {
  const [lineups, setLineups] = useState<Record<Side, Lineup>>(previous ?? { home: guess5_1(setup.home), away: guess5_1(setup.away) });
  const [server, setServer] = useState<Side>(defaultServer);
  const [tab, setTab] = useState<Side>("home");

  const valid = (["home", "away"] as Side[]).every((s) => {
    const p = lineups[s].positions;
    return p.length === 6 && p.every((j) => j !== undefined) && new Set(p).size === 6;
  });

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-3">
        <h2 className="font-display text-3xl font-extrabold leading-none text-white">Set {setNo}: starting lineups</h2>
        <p className="mt-1 text-sm text-[#cfdcff]">Tap a spot, then a jersey. Or tap jerseys in order from P1 (the server) to P6.</p>
        <div className="mt-3 grid grid-cols-2 gap-2" role="tablist">
          {(["home", "away"] as Side[]).map((s) => (
            <button key={s} role="tab" aria-selected={tab === s} onClick={() => setTab(s)} className={`min-h-11 truncate rounded-lg px-3 font-semibold ${tab === s ? "bg-white text-navy" : "bg-white/10 text-white"}`}>
              {setup[s].name} {lineups[s].positions.filter((j) => j !== undefined).length}/6
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <LineupEditor key={tab} team={setup[tab]} color={colors[tab]} value={lineups[tab]} onChange={(l) => setLineups({ ...lineups, [tab]: l })} />
      </div>
      <div className="space-y-3 border-t border-white/15 bg-fzd px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-[#cfdcff]">First serve</span>
          {(["home", "away"] as Side[]).map((s) => (
            <button key={s} aria-pressed={server === s} onClick={() => setServer(s)} className={`min-h-11 flex-1 truncate rounded-lg px-2 text-sm font-semibold ${server === s ? "bg-ball text-navy" : "bg-white/10 text-white"}`}>
              {setup[s].name}
            </button>
          ))}
        </div>
        <Button variant="ball" className="w-full text-lg" disabled={!valid} onClick={() => onStart(lineups, server)}>
          {valid ? `Start set ${setNo}` : "Fill both lineups"}
        </Button>
      </div>
    </div>
  );
}

function LineupEditor({ team, color, value, onChange }: { team: TeamSetup; color: string; value: Lineup; onChange: (l: Lineup) => void }) {
  const firstEmpty = () => {
    for (let i = 0; i < 6; i++) if (value.positions[i] === undefined) return i;
    return null;
  };
  const [slot, setSlot] = useState<number | null>(firstEmpty());
  const liberos = team.roster.filter((p) => p.position === "L");
  const field = team.roster.filter((p) => !value.liberos.includes(p.jersey));

  const place = (jersey: number) => {
    const pos = [...value.positions];
    const existing = pos.indexOf(jersey);
    const target = slot ?? firstEmpty();
    if (target === null) return;
    if (existing >= 0) pos[existing] = pos[target];
    pos[target] = jersey;
    const mbs = pos.filter((j) => team.roster.find((p) => p.jersey === j)?.position === "MB");
    onChange({ ...value, positions: pos, liberoReplaces: value.liberoReplaces.length ? value.liberoReplaces.filter((j) => pos.includes(j)) : mbs });
    let next: number | null = null;
    for (let i = 1; i <= 6; i++) {
      const c = (target + i) % 6;
      if (pos[c] === undefined) {
        next = c;
        break;
      }
    }
    setSlot(next);
  };

  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-xl bg-[#ef8a3a] p-2">
        <div className="mb-2 h-1.5 rounded bg-navy" aria-hidden="true" />
        <div className="grid grid-cols-3 gap-2">
          {CARD.flat().map((i) => {
            const j = value.positions[i];
            return (
              <button key={i} onClick={() => setSlot(i)} aria-pressed={slot === i} aria-label={`P${i + 1}${j !== undefined ? `, #${j}` : ", empty"}`} className={`flex min-h-20 flex-col items-center justify-center rounded-lg ${slot === i ? "bg-ball text-navy" : "bg-white/20 text-navy"}`}>
                <span className="text-xs font-bold">P{i + 1}{i === 0 ? " · serves" : ""}</span>
                <span className="font-display text-3xl font-extrabold leading-none">{j ?? "–"}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-[#cfdcff]">Roster</p>
        <div className="flex flex-wrap gap-2">
          {field.map((p) => {
            const at = value.positions.indexOf(p.jersey);
            return (
              <button key={p.jersey} onClick={() => place(p.jersey)} className={`flex min-h-12 min-w-12 flex-col items-center justify-center rounded-lg px-2 ${at >= 0 ? "bg-white/15 text-white" : "bg-white text-navy"}`}>
                <span className="font-display text-xl font-extrabold leading-none" style={at >= 0 ? undefined : { color }}>{p.jersey}</span>
                <span className="text-[11px] font-semibold opacity-80">{at >= 0 ? `P${at + 1}` : p.position ?? ""}</span>
              </button>
            );
          })}
        </div>
      </div>
      {liberos.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-[#cfdcff]">Libero</p>
          <div className="flex flex-wrap gap-2">
            {liberos.map((p) => (
              <button key={p.jersey} aria-pressed={value.liberos.includes(p.jersey)} onClick={() => onChange({ ...value, liberos: value.liberos.includes(p.jersey) ? [] : [p.jersey] })} className={`min-h-11 rounded-lg px-3 font-semibold ${value.liberos.includes(p.jersey) ? "bg-white text-navy" : "bg-white/10 text-white"}`}>
                #{p.jersey} {p.name ?? ""}
              </button>
            ))}
          </div>
          {value.liberos.length > 0 && (
            <>
              <p className="mb-2 mt-3 text-sm font-semibold text-[#cfdcff]">Libero comes in for (back row)</p>
              <div className="flex flex-wrap gap-2">
                {value.positions.filter((j) => j !== undefined).map((j) => (
                  <button key={j} aria-pressed={value.liberoReplaces.includes(j)} onClick={() => onChange({ ...value, liberoReplaces: value.liberoReplaces.includes(j) ? value.liberoReplaces.filter((x) => x !== j) : [...value.liberoReplaces, j] })} className={`min-h-11 min-w-11 rounded-lg px-3 font-semibold ${value.liberoReplaces.includes(j) ? "bg-ball text-navy" : "bg-white/10 text-white"}`}>
                    #{j}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export const nextFirstServer = (prevFirst: Side | undefined): Side => (prevFirst ? other(prevFirst) : "home");
