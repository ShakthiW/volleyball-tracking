"use client";

import { useMemo, useState } from "react";
import { Sheet } from "@/components/sheet";
import { Button, Chips } from "@/components/ui";
import type { MatchState } from "@/lib/engine/engine";
import { NO_QUERY, type PlayerQuery, type RallyFilter, type RallyQuery } from "@/lib/engine/review";
import { SIDES, type Side, type Skill } from "@/lib/engine/types";

// Narrow the step-through to the rallies a coach wants to study: by outcome, by a player's touches, by rotation.

type Names = Record<Side, string>;

export const SKILL_WORD: Record<Skill, string> = { serve: "serves", receive: "passes", set: "sets", attack: "attacks", block: "blocks", dig: "digs", freeball: "free balls" };
const SKILL_LABEL: [Skill, string][] = [
  ["serve", "Serve"],
  ["receive", "Pass"],
  ["set", "Set"],
  ["attack", "Attack"],
  ["block", "Block"],
  ["dig", "Dig"],
];
/** what a # means for each skill */
const BEST: Record<Skill, string> = { serve: "Ace", receive: "Perfect pass", set: "Perfect set", attack: "Kill", block: "Stuff block", dig: "Perfect dig", freeball: "Perfect" };

export function outcomeOptions(names: Names): [RallyFilter, string][] {
  return [
    ["all", "Any outcome"],
    ["home", `${names.home} won`],
    ["away", `${names.away} won`],
    ["kill", "Kills"],
    ["ace", "Aces"],
    ["block", "Blocks"],
    ["error", "Errors"],
  ];
}

/** "#9 Omar attacks · kills only · City Hawks rotation 3" */
export function describeQuery(q: RallyQuery, state: MatchState, names: Names): string {
  const parts: string[] = [];
  if (q.player) {
    const p = q.player;
    const name = state.setup[p.side].roster.find((r) => r.jersey === p.jersey)?.name;
    const who = `#${p.jersey}${name ? ` ${name.split(" ")[0]}` : ""}`;
    const label = SKILL_LABEL.find(([k]) => k === p.skill)?.[1].toLowerCase();
    const what = p.skill ? (p.result ? (p.result === "best" ? `${BEST[p.skill].toLowerCase()}s` : `${label} errors`) : SKILL_WORD[p.skill]) : "touches";
    parts.push(`${who} ${what}`);
  }
  if (q.outcome !== "all") parts.push(outcomeOptions(names).find(([v]) => v === q.outcome)![1]);
  if (q.rotation) parts.push(`${names[q.rotation.side]} rotation ${q.rotation.n}`);
  return parts.join(" · ");
}

export function FilterSheet({ state, names, query, count, onApply, onClose }: { state: MatchState; names: Names; query: RallyQuery; count: (q: RallyQuery) => number; onApply: (q: RallyQuery) => void; onClose: () => void }) {
  const [q, setQ] = useState<RallyQuery>(query);
  const [team, setTeam] = useState<Side>(query.player?.side ?? "home");
  const [rotTeam, setRotTeam] = useState<Side>(query.rotation?.side ?? "home");

  // who touched the ball, and with which skills, so the sheet only offers choices that find something
  const touched = useMemo(() => {
    const m: Record<Side, Map<number, Set<Skill>>> = { home: new Map(), away: new Map() };
    for (const s of state.sets)
      for (const r of s.rallies)
        for (const t of r.touches) {
          if (!m[t.side].has(t.jersey)) m[t.side].set(t.jersey, new Set());
          m[t.side].get(t.jersey)!.add(t.skill);
        }
    return m;
  }, [state]);
  const jerseys = [...touched[team].keys()].sort((a, b) => a - b);
  const p = q.player;
  const skills = p ? SKILL_LABEL.filter(([s]) => touched[p.side].get(p.jersey)?.has(s)) : [];
  const setPlayer = (next?: PlayerQuery) => setQ((x) => ({ ...x, player: next }));
  const n = count(q);

  return (
    <Sheet title="Find rallies" onClose={onClose} description="Combine any of these. The count updates as you pick.">
      <div className="space-y-5">
        <Group label="Outcome">
          <Chips label="Outcome" value={q.outcome} options={outcomeOptions(names)} onChange={(outcome) => setQ((x) => ({ ...x, outcome }))} />
        </Group>

        <Group label="Player">
          <div className="mb-2">
            <Chips label="Team" value={team} options={SIDES.map((s) => [s, names[s]])} onChange={(s) => setTeam(s)} />
          </div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`${names[team]} player`}>
            <Pick on={!p} onClick={() => setPlayer(undefined)}>Anyone</Pick>
            {jerseys.map((j) => {
              const name = state.setup[team].roster.find((r) => r.jersey === j)?.name;
              const on = p?.side === team && p.jersey === j;
              return (
                <Pick key={j} on={on} onClick={() => setPlayer(on ? undefined : { side: team, jersey: j })} title={name ?? undefined}>
                  #{j}
                  {name && <span className="block max-w-20 truncate text-[11px] font-medium leading-tight opacity-80">{name.split(" ")[0]}</span>}
                </Pick>
              );
            })}
          </div>
          {p && (
            <div className="mt-3 space-y-2 rounded-xl bg-bg p-3">
              <p className="text-sm font-semibold">
                #{p.jersey} {state.setup[p.side].roster.find((r) => r.jersey === p.jersey)?.name ?? ""}
              </p>
              <Chips
                label="Touch"
                value={p.skill ?? "any"}
                options={[["any", "Any touch"], ...skills]}
                onChange={(s) => setPlayer({ ...p, skill: s === "any" ? undefined : (s as Skill), result: s === "any" ? undefined : p.result })}
              />
              {p.skill && (
                <Chips
                  label="Result"
                  value={p.result ?? "any"}
                  options={[
                    ["any", "Any result"],
                    ["best", `${BEST[p.skill]} #`],
                    ["error", "Error ="],
                  ]}
                  onChange={(r) => setPlayer({ ...p, result: r === "any" ? undefined : (r as "best" | "error") })}
                />
              )}
            </div>
          )}
        </Group>

        <Group label="Rotation" hint="Rotation 1 = setter in P1, when the rally started.">
          <div className="mb-2">
            <Chips label="Team" value={rotTeam} options={SIDES.map((s) => [s, names[s]])} onChange={(s) => { setRotTeam(s); if (q.rotation) setQ((x) => ({ ...x, rotation: { side: s, n: x.rotation!.n } })); }} />
          </div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Rotation">
            <Pick on={!q.rotation} onClick={() => setQ((x) => ({ ...x, rotation: undefined }))}>Any</Pick>
            {[1, 2, 3, 4, 5, 6].map((r) => {
              const on = q.rotation?.side === rotTeam && q.rotation.n === r;
              return (
                <Pick key={r} on={on} onClick={() => setQ((x) => ({ ...x, rotation: on ? undefined : { side: rotTeam, n: r } }))}>
                  R{r}
                </Pick>
              );
            })}
          </div>
        </Group>

        <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-line bg-surface px-4 pb-1 pt-3">
          <Button variant="ghost" className="flex-1" onClick={() => setQ(NO_QUERY)}>
            Clear all
          </Button>
          <Button className="flex-[2]" disabled={!n} onClick={() => onApply(q)}>
            {n ? `Show ${n} ${n === 1 ? "rally" : "rallies"}` : "No rallies match"}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

function Group({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-sm font-bold uppercase tracking-wide text-muted">{label}</h3>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Pick({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      role="radio"
      aria-checked={on}
      title={title}
      onClick={onClick}
      className={`min-h-11 min-w-11 rounded-lg px-3 py-1 text-sm font-bold leading-tight tabular-nums transition-colors duration-150 ${on ? "bg-navy text-white dark:bg-white dark:text-navy" : "border border-line bg-surface active:bg-bg"}`}
    >
      {children}
    </button>
  );
}
