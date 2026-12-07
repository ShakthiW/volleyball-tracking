"use client";

import { useState } from "react";
import { ShotChart, ZoneMap } from "@/components/charts";
import { ATTACK_COLORS, lift, SLOTS } from "@/lib/chart-colors";
import { activePlayers, ATTACK_ZONES, PASS_GRADES, playerDetail, SERVE_OUTCOMES, type PlayerDetail, type PlayerSource, type Rate } from "@/lib/engine/player";
import type { Direction } from "@/lib/engine/court";

// Pick a player, see their attacking, serving and passing. Drawn for the dark surface; on a light page it sits
// in its own dark card.

export interface RosterEntry {
  jersey: number;
  name?: string | null;
  position?: string | null;
}

const pctOf = (r: Rate) => (r.of ? Math.round((r.n / r.of) * 100) : null);
const dec3 = (v: number | null) => (v === null ? "–" : v.toFixed(3).replace(/^0/, "").replace(/^-0/, "-"));
const DIRECTIONS: [Direction, string][] = [
  ["line", "Line"],
  ["straight", "Straight"],
  ["cross", "Cross"],
  ["sharp cross", "Sharp cross"],
  ["tip", "Tip"],
];

type Tab = "attack" | "serve" | "pass";

export function PlayerAnalytics({ source, roster, color, label = "Player" }: { source: PlayerSource; roster: RosterEntry[]; color: string; label?: string }) {
  const list = activePlayers(source);
  const [jersey, setJersey] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("attack");
  if (!list.length) return <p className="py-4 text-sm text-[#cfdcff]">Player numbers appear once touches are recorded.</p>;
  const j = jersey !== null && list.includes(jersey) ? jersey : list[0];
  const who = roster.find((r) => r.jersey === j);
  const d = playerDetail(source, j);
  const dot = lift(color);
  const counts: Record<Tab, number> = { attack: d.attack.att, serve: d.serve.att, pass: d.pass.n + d.dig.n };

  return (
    <div>
      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label={label}>
        {list.map((n) => {
          const r = roster.find((x) => x.jersey === n);
          const on = n === j;
          return (
            <button
              key={n}
              role="radio"
              aria-checked={on}
              onClick={() => setJersey(n)}
              className={`flex min-h-12 shrink-0 items-center gap-2 rounded-xl px-2.5 text-left transition-colors duration-150 ${on ? "bg-white text-navy" : "bg-white/10 active:bg-white/20"}`}
            >
              <span className="font-display text-xl font-extrabold leading-none">#{n}</span>
              {(r?.name || r?.position) && (
                <span className="max-w-[6.5rem] text-xs leading-tight">
                  {r?.name && <span className="block truncate font-semibold">{r.name}</span>}
                  {r?.position && <span className={`block ${on ? "text-[#55657f]" : "text-[#9fb0cc]"}`}>{r.position}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mb-3 flex items-center gap-3">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full font-display text-2xl font-extrabold text-navy ring-2 ring-white" style={{ background: dot }} aria-hidden="true">
          {j}
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-2xl font-bold leading-tight">{who?.name || `#${j}`}</p>
          <p className="text-sm text-[#cfdcff]">
            {[who?.position, `${d.attack.att} attacks`, `${d.serve.att} serves`, `${d.pass.n} passes`, d.dig.n ? `${d.dig.n} digs` : null].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>

      {d.court.rallies > 0 && <CourtStrip c={d.court} />}

      <div className="mb-3 grid grid-cols-3 gap-1.5" role="tablist" aria-label="Skill">
        {(["attack", "serve", "pass"] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-11 rounded-lg text-sm font-semibold transition-colors duration-150 ${tab === t ? "bg-ball text-navy" : "bg-white/10 active:bg-white/20"}`}>
            {t === "attack" ? "Attack" : t === "serve" ? "Serve" : "Pass & dig"} <span className="opacity-70">{counts[t]}</span>
          </button>
        ))}
      </div>

      {tab === "attack" &&
        (d.attack.att ? (
          <>
            <div className="mb-3 grid grid-cols-3 gap-2">
              <Tile v={pctOf({ n: d.attack.kill, of: d.attack.att })} unit="%" label="Kill rate" sub={`${d.attack.kill} of ${d.attack.att}`} />
              <Tile text={dec3(d.attack.att ? (d.attack.kill - d.attack.err - d.attack.blocked) / d.attack.att : null)} label="Efficiency" sub="(K − E − B) ÷ att" />
              <Tile text={String(d.attack.err)} label="Errors" sub={`plus ${d.attack.blocked} blocked`} />
            </div>
            <Section title="What each attack became">
              <Stack
                total={d.attack.att}
                parts={[
                  ["Kill", d.attack.kill, ATTACK_COLORS.kill],
                  ["Error", d.attack.err, ATTACK_COLORS.error],
                  ["Blocked", d.attack.blocked, ATTACK_COLORS.blocked],
                  ["Kept in play", d.attack.att - d.attack.kill - d.attack.err - d.attack.blocked, ATTACK_COLORS.play],
                ]}
              />
            </Section>
            {d.attack.shots.length > 0 && (
              <Section title="Shot chart" sub="Takeoff to landing, their court at the top.">
                <ShotChart key={j} shots={d.attack.shots} color={color} />
              </Section>
            )}
            {d.attack.shots.length > 0 && (
              <Section title="Where they hit" sub="Share of attacks with a landing drawn.">
                <Rows rows={DIRECTIONS.map(([k, l]) => ({ label: l, n: d.attack.directions[k], of: d.attack.shots.length }))} />
              </Section>
            )}
            <Section title="Kill rate when…" sub="Kills out of attacks in each situation.">
              <Rows
                rows={[
                  { label: "Good pass", ...d.attack.goodPass },
                  { label: "Poor pass", ...d.attack.poorPass },
                  { label: "Quick set", ...d.attack.quick },
                  { label: "High set", ...d.attack.high },
                  { label: "No block", ...d.attack.blockedBy.none },
                  { label: "Facing a block", ...d.attack.blockedBy.block },
                ].filter((r) => r.of > 0)}
                kill
              />
            </Section>
            {ATTACK_ZONES.some((z) => d.attack.byZone[z].of) && (
              <Section title="By zone" sub="Where they took off: 4, 3, 2 at the net, 7, 8, 9 mid-court, 5, 6, 1 at the back.">
                <Rows rows={ATTACK_ZONES.filter((z) => d.attack.byZone[z].of).map((z) => ({ label: `Zone ${z}`, ...d.attack.byZone[z] }))} kill />
              </Section>
            )}
          </>
        ) : (
          <Empty>No attacks recorded for #{j}.</Empty>
        ))}

      {tab === "serve" &&
        (d.serve.att ? (
          <>
            <div className="mb-3 grid grid-cols-3 gap-2">
              <Tile v={pctOf({ n: d.serve.ace, of: d.serve.att })} unit="%" label="Aces" sub={`${d.serve.ace} of ${d.serve.att}`} />
              <Tile v={pctOf({ n: d.serve.err, of: d.serve.att })} unit="%" label="Errors" sub={`${d.serve.err} of ${d.serve.att}`} />
              <Tile v={pctOf(d.serve.won)} unit="%" label="Points won" sub={`${d.serve.won.n} of ${d.serve.won.of} rallies`} />
            </div>
            <Section title="Pass against" sub="The receivers' average pass on these serves, 0–3. Lower means a tougher serve.">
              <p className="font-display text-4xl font-extrabold leading-none">
                {d.serve.passAgainst === null ? "–" : d.serve.passAgainst.toFixed(2)}
                <span className="ml-1 text-base font-semibold text-[#9fb0cc]">/ 3</span>
              </p>
            </Section>
            <Section title="What each serve became">
              <Rows rows={SERVE_OUTCOMES.map(([k, l]) => ({ label: l, n: d.serve.outcomes[k], of: d.serve.att }))} />
              <p className="mt-1 text-xs text-[#9fb0cc]">Poor pass includes overpasses. Serves whose pass was not recorded are left out.</p>
            </Section>
            <Section title="Where the serves land">
              <ZoneMap counts={d.serve.zones} label={`Share of #${j}'s serves landing in each zone`} />
            </Section>
          </>
        ) : (
          <Empty>No serves recorded for #{j}.</Empty>
        ))}

      {tab === "pass" &&
        (counts.pass || d.block.stuff ? (
          <>
            <div className="mb-3 grid grid-cols-3 gap-2">
              <Tile text={d.pass.rating === null ? "–" : d.pass.rating.toFixed(2)} label="Pass rating" sub={`${d.pass.n} serves received`} />
              <Tile text={String(d.dig.n)} label="Digs" sub="balls kept up" />
              <Tile text={String(d.block.stuff)} label="Stuff blocks" sub={`${d.block.touch} touches`} />
            </div>
            {d.pass.n > 0 && (
              <Section title="Passing" sub="Every serve they received, by grade. Ungraded passes count as good.">
                <Rows rows={PASS_GRADES.map(([g, l]) => ({ label: `${l} ${g}`, n: d.pass.grades[g], of: d.pass.n }))} />
              </Section>
            )}
          </>
        ) : (
          <Empty>No passes, digs or blocks recorded for #{j}.</Empty>
        ))}
    </div>
  );
}

function Tile({ v, unit = "", text, label, sub }: { v?: number | null; unit?: string; text?: string; label: string; sub: string }) {
  return (
    <div className="rounded-lg bg-white/5 p-2 text-center">
      <p className="font-display text-3xl font-extrabold leading-none">{text ?? (v === null || v === undefined ? "–" : `${v}${unit}`)}</p>
      <p className="mt-1 text-xs font-semibold">{label}</p>
      <p className="truncate text-[11px] text-[#9fb0cc]">{sub}</p>
    </div>
  );
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-xl border border-white/10 p-3">
      <h4 className="font-display text-lg font-bold leading-tight">{title}</h4>
      {sub && <p className="mb-2 text-xs text-[#9fb0cc]">{sub}</p>}
      {!sub && <div className="mb-2" />}
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-white/20 p-6 text-center text-[#cfdcff]">{children}</p>;
}

/** Labelled bars, one per row: the count, its share, and a bar for the share. `kill` words it as kills. */
function Rows({ rows, kill = false }: { rows: { label: string; n: number; of: number }[]; kill?: boolean }) {
  return (
    <ul className="space-y-2">
      {rows.map((r) => {
        const p = r.of ? Math.round((r.n / r.of) * 100) : 0;
        return (
          <li key={r.label} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.25rem] items-center gap-2 text-sm">
            <span className="truncate font-semibold">{r.label}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full" style={{ width: `${p}%`, minWidth: r.n ? 4 : 0, background: SLOTS[0] }} />
            </span>
            <span className="text-right tabular-nums">
              <span className="font-bold">{p}%</span> <span className="text-xs text-[#9fb0cc]">{kill ? `${r.n}/${r.of}` : r.n}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** One bar split by result, with the counts in a legend under it. */
function Stack({ total, parts }: { total: number; parts: [string, number, string][] }) {
  return (
    <>
      <div className="flex h-6 gap-0.5 overflow-hidden rounded-md" role="img" aria-label={parts.map(([l, n]) => `${l} ${n}`).join(", ")}>
        {parts
          .filter(([, n]) => n > 0)
          .map(([l, n, c]) => (
            <span key={l} className="grid place-items-center text-[11px] font-extrabold text-navy" style={{ width: `${(n / total) * 100}%`, background: c }}>
              {n / total >= 0.1 ? n : ""}
            </span>
          ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
        {parts.map(([l, n, c]) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} aria-hidden="true" />
            {l} {n}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Time on court and how the team did with this player out there. */
function CourtStrip({ c }: { c: PlayerDetail["court"] }) {
  const pm = c.won - c.lost;
  const items: [string, string, string][] = [
    [pm > 0 ? `+${pm}` : pm < 0 ? `−${-pm}` : "0", "Plus/minus", `${c.won} won, ${c.lost} lost`],
    [String(c.rallies), "Rallies", `in ${c.sets} set${c.sets === 1 ? "" : "s"}`],
    [c.soAtt ? `${Math.round((c.soWon / c.soAtt) * 100)}%` : "–", "Side-out", `${c.soWon} of ${c.soAtt}`],
    [c.bpAtt ? `${Math.round((c.bpWon / c.bpAtt) * 100)}%` : "–", "Break point", `${c.bpWon} of ${c.bpAtt}`],
  ];
  return (
    <section className="mb-3 rounded-xl bg-white/5 p-2.5" aria-label="With this player on court">
      <p className="mb-1.5 text-xs font-semibold text-[#9fb0cc]">With them on court</p>
      <dl className="grid grid-cols-4 gap-1 text-center">
        {items.map(([v, l, sub]) => (
          <div key={l}>
            <dd className="font-display text-2xl font-extrabold leading-none tabular-nums">{v}</dd>
            <dt className="mt-0.5 text-[11px] font-semibold leading-tight">{l}</dt>
            <dd className="text-[10px] leading-tight text-[#9fb0cc]">{sub}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
