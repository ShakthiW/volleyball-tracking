"use client";

import { useOptimistic, useState, useTransition } from "react";
import { deletePlayer, deleteTeam, savePlayer, saveTeam } from "@/app/actions";
import { Button, Card, Field, inputCls } from "@/components/ui";
import { POSITIONS } from "@/lib/engine/types";

const POS_LABEL: Record<string, string> = { S: "Setter", OH: "Outside", MB: "Middle", OPP: "Opposite", L: "Libero", DS: "Defensive spec." };
const COLORS = ["#0d1b33", "#1c4fa3", "#d7263d", "#0a8f5a", "#6b2fb3", "#e07a12", "#111111", "#0f7c8c"];

export function NewTeamForm() {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [color, setColor] = useState(COLORS[1]);
  if (!open) return <Button className="w-full" onClick={() => setOpen(true)}>Add a team</Button>;
  return (
    <Card>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          start(async () => {
            const r = await saveTeam({ name: String(f.get("name")), shortName: String(f.get("short") ?? ""), color, isOwn: f.get("own") === "on" });
            if (r.ok) setOpen(false);
            else setError(r.error);
          });
        }}
      >
        <Field label="Team name">
          <input name="name" required className={inputCls} placeholder="e.g. City Hawks" autoFocus />
        </Field>
        <Field label="Short name (for the scoreboard)">
          <input name="short" maxLength={6} className={inputCls} placeholder="HAWKS" />
        </Field>
        <ColorPicker value={color} onChange={setColor} />
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" name="own" className="h-5 w-5 accent-[#1c4fa3]" /> This is my team
        </label>
        {error && <p className="text-sm font-semibold text-opp">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={pending} className="flex-1">{pending ? "Saving…" : "Save team"}</Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold text-muted">Jersey colour</legend>
      <div className="flex flex-wrap gap-2">
        {COLORS.map((c) => (
          <button key={c} type="button" aria-label={c} aria-pressed={value === c} onClick={() => onChange(c)} className={`h-11 w-11 rounded-full border-4 ${value === c ? "border-ball" : "border-transparent"}`} style={{ background: c }} />
        ))}
      </div>
    </fieldset>
  );
}

type P = { id: string; jersey: number; name: string | null; position: string | null };
type T = { id: string; name: string; shortName: string | null; color: string; isOwn: boolean };

type RosterChange = { type: "add" | "update"; p: P } | { type: "remove"; id: string };

export function RosterEditor({ team, players }: { team: T; players: P[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [color, setColor] = useState(team.color);
  const [showTeam, setShowTeam] = useState(false);
  // changes show at once; the server's answer replaces them (or rolls them back on an error)
  const [list, change] = useOptimistic(players, (cur: P[], c: RosterChange) => {
    const next = c.type === "remove" ? cur.filter((x) => x.id !== c.id) : c.type === "add" ? [...cur, c.p] : cur.map((x) => (x.id === c.p.id ? c.p : x));
    return next.sort((a, b) => a.jersey - b.jersey);
  });

  const add = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const p: P = { id: `new-${crypto.randomUUID()}`, jersey: Number(f.get("jersey")), name: String(f.get("name") ?? "") || null, position: String(f.get("position") || "") || null };
    // ready for the next player straight away
    form.reset();
    (form.elements.namedItem("jersey") as HTMLInputElement)?.focus();
    setError(null);
    start(async () => {
      change({ type: "add", p });
      const r = await savePlayer({ teamId: team.id, jersey: p.jersey, name: p.name ?? "", position: p.position });
      if (!r.ok) setError(r.error);
    });
  };

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <span className="h-12 w-12 shrink-0 rounded-full border-2 border-white shadow" style={{ background: team.color }} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[34px] font-extrabold leading-none">{team.name}</h1>
          <p className="text-sm text-muted">{list.length} players{team.isOwn ? " · My team" : ""}</p>
        </div>
        <Button variant="ghost" onClick={() => setShowTeam((v) => !v)}>Edit</Button>
      </div>

      {showTeam && (
        <Card className="mb-4">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              start(async () => {
                const r = await saveTeam({ id: team.id, name: String(f.get("name")), shortName: String(f.get("short") ?? ""), color, isOwn: f.get("own") === "on" });
                if (r.ok) setShowTeam(false);
                else setError(r.error);
              });
            }}
          >
            <Field label="Team name"><input name="name" defaultValue={team.name} required className={inputCls} /></Field>
            <Field label="Short name"><input name="short" defaultValue={team.shortName ?? ""} maxLength={6} className={inputCls} /></Field>
            <ColorPicker value={color} onChange={setColor} />
            <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" name="own" defaultChecked={team.isOwn} className="h-5 w-5" /> This is my team</label>
            <div className="flex gap-2">
              <Button type="submit" disabled={pending} className="flex-1">Save</Button>
              <Button type="button" variant="danger" onClick={() => start(() => deleteTeam(team.id))}>Delete team</Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="mb-4">
        <h2 className="mb-2 font-display text-xl font-bold">Add a player</h2>
        <form onSubmit={add} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
          <input name="jersey" type="number" inputMode="numeric" min={0} max={99} required placeholder="#" aria-label="Jersey number" className={`${inputCls} text-center font-display text-2xl font-bold`} />
          <input name="name" placeholder="Name (optional)" aria-label="Name" className={inputCls} />
          <select name="position" aria-label="Position" defaultValue="" className={`${inputCls} col-span-2`}>
            <option value="">Position (optional)</option>
            {POSITIONS.map((p) => <option key={p} value={p}>{POS_LABEL[p]}</option>)}
          </select>
          {error && <p className="col-span-2 text-sm font-semibold text-opp">{error}</p>}
          <Button type="submit" className="col-span-2">Add player</Button>
        </form>
      </Card>

      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {list.map((p) =>
          editing === p.id ? (
            <li key={p.id} className="p-3">
              <form
                className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const next: P = { id: p.id, jersey: Number(f.get("jersey")), name: String(f.get("name") ?? "") || null, position: String(f.get("position") || "") || null };
                  setEditing(null);
                  start(async () => {
                    change({ type: "update", p: next });
                    const r = await savePlayer({ id: p.id, teamId: team.id, jersey: next.jersey, name: next.name ?? "", position: next.position });
                    if (!r.ok) setError(r.error);
                  });
                }}
              >
                <input name="jersey" type="number" inputMode="numeric" defaultValue={p.jersey} min={0} max={99} required aria-label="Jersey number" className={`${inputCls} text-center font-display text-2xl font-bold`} />
                <input name="name" defaultValue={p.name ?? ""} aria-label="Name" className={inputCls} />
                <select name="position" defaultValue={p.position ?? ""} aria-label="Position" className={`${inputCls} col-span-2`}>
                  <option value="">No position</option>
                  {POSITIONS.map((x) => <option key={x} value={x}>{POS_LABEL[x]}</option>)}
                </select>
                <Button type="submit" disabled={pending}>Save</Button>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" className="flex-1" onClick={() => setEditing(null)}>Cancel</Button>
                  <Button type="button" variant="danger" onClick={() => { setEditing(null); start(async () => { change({ type: "remove", id: p.id }); await deletePlayer(p.id); }); }}>Remove</Button>
                </div>
              </form>
            </li>
          ) : (
            <li key={p.id}>
              <button onClick={() => !p.id.startsWith("new-") && setEditing(p.id)} className="flex min-h-14 w-full items-center gap-3 px-3 text-left active:bg-bg">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-lg font-extrabold text-white" style={{ background: team.color }}>{p.jersey}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{p.name || <span className="text-muted">No name</span>}</span>
                <span className="text-sm font-semibold text-muted">{p.position ? POS_LABEL[p.position] : ""}</span>
              </button>
            </li>
          ),
        )}
        {!list.length && <li className="p-4 text-center text-muted">No players yet. Add them by jersey number.</li>}
      </ul>
      <p className="mt-3 text-sm text-muted">Tip: set positions (especially the setter, middles and libero). The live screen uses them to pick the setter and swap the libero in automatically.</p>
    </div>
  );
}
