"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createMatch } from "@/app/actions";
import { Icon } from "@/components/icons";
import { Button, Card, Field, inputCls } from "@/components/ui";
import { RULES } from "@/lib/engine/types";

type T = { id: string; name: string; color: string; isOwn: boolean; count: number };

export function NewMatchForm({ teams }: { teams: T[] }) {
  const router = useRouter();
  const own = teams.find((t) => t.isOwn);
  const [home, setHome] = useState(own?.id ?? teams[0]?.id ?? "");
  const [away, setAway] = useState(teams.find((t) => t.id !== (own?.id ?? teams[0]?.id))?.id ?? "");
  const [rules, setRules] = useState("FIVB");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (teams.length < 2)
    return (
      <Card>
        <p>You need two teams with at least 6 players each.</p>
        <Link href="/teams" className="mt-3 inline-flex min-h-11 items-center gap-1 font-semibold text-fz">Add teams <Icon name="next" size={18} /></Link>
      </Card>
    );

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const venue = String(new FormData(e.currentTarget).get("venue") ?? "");
        start(async () => {
          const r = await createMatch({ homeTeamId: home, awayTeamId: away, rules, venue });
          if (r.ok) router.push(`/matches/${r.data.id}`);
          else setError(r.error);
        });
      }}
    >
      <TeamPick label="Bottom of your screen (home)" teams={teams} value={home} onChange={setHome} disabled={away} />
      <TeamPick label="Top of your screen (opponent)" teams={teams} value={away} onChange={setAway} disabled={home} />
      <Field label="Rules">
        <select value={rules} onChange={(e) => setRules(e.target.value)} className={inputCls}>
          {Object.keys(RULES).map((k) => (
            <option key={k} value={k}>{k} · first to {RULES[k].setsToWin} sets, {RULES[k].subsPerSet} subs</option>
          ))}
        </select>
      </Field>
      <Field label="Venue (optional)">
        <input name="venue" className={inputCls} />
      </Field>
      {error && <p className="font-semibold text-opp">{error}</p>}
      <Button type="submit" variant="ball" disabled={pending || !home || !away} className="w-full text-lg">{pending ? "Starting…" : "Start match"}</Button>
      <p className="text-sm text-muted">You set each team&apos;s starting six on the next screen. Rosters are copied into the match, so later edits never change past matches.</p>
    </form>
  );
}

function TeamPick({ label, teams, value, onChange, disabled }: { label: string; teams: T[]; value: string; onChange: (v: string) => void; disabled: string }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-muted">{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        {teams.map((t) => (
          <button
            type="button"
            key={t.id}
            disabled={t.id === disabled}
            aria-pressed={value === t.id}
            onClick={() => onChange(t.id)}
            className={`flex min-h-14 items-center gap-2 rounded-xl border-2 p-2 text-left disabled:opacity-35 ${value === t.id ? "border-fz bg-fz/10" : "border-line bg-surface"}`}
          >
            <span className="h-7 w-7 shrink-0 rounded-full" style={{ background: t.color }} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{t.name}</span>
              <span className={`block text-xs ${t.count < 6 ? "font-bold text-opp" : "text-muted"}`}>{t.count} players</span>
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
