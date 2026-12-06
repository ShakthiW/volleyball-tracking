"use client";

import { useOptimistic, useState, useTransition } from "react";
import { deletePlayer, savePlayer } from "@/app/actions";
import { Icon } from "@/components/icons";
import { ActionSheet } from "@/components/sheet";
import { DeleteTeamSheet, TeamEditSheet } from "@/components/teams/TeamSheets";
import { toast } from "@/components/Toaster";
import { Button, Card, IconButton, inputCls } from "@/components/ui";
import { POSITIONS } from "@/lib/engine/types";

const POS_LABEL: Record<string, string> = { S: "Setter", OH: "Outside", MB: "Middle", OPP: "Opposite", L: "Libero", DS: "Defensive spec." };

type P = { id: string; jersey: number; name: string | null; position: string | null };
type T = { id: string; name: string; shortName: string | null; color: string; isOwn: boolean };

type RosterChange = { type: "add" | "update"; p: P } | { type: "remove"; id: string };

export function RosterEditor({ team, players, children }: { team: T; players: P[]; children?: React.ReactNode }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"menu" | "edit" | "delete" | null>(null);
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
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full font-display text-sm font-bold text-white shadow-sm ring-2 ring-white dark:ring-white/20" style={{ background: team.color }} aria-hidden="true">
          {(team.shortName || team.name).slice(0, 3).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[34px] font-extrabold leading-none">{team.name}</h1>
          <p className="text-sm text-muted">{list.length} players{team.isOwn ? " · My team" : ""}</p>
        </div>
        <IconButton icon="edit" label="Edit team name and colour" onClick={() => setSheet("edit")} />
        <IconButton icon="more" label={`More options for ${team.name}`} onClick={() => setSheet("menu")} className="-mr-2" />
      </div>
      {children}
      {sheet === "edit" && <TeamEditSheet team={team} onClose={() => setSheet(null)} />}
      {sheet === "delete" && <DeleteTeamSheet team={{ ...team, players: list.length }} after="/teams" onClose={() => setSheet(null)} />}
      {sheet === "menu" && (
        <ActionSheet
          title={team.name}
          onClose={() => setSheet(null)}
          actions={[
            { label: team.isOwn ? "Season report" : "Scouting report", icon: "report", href: `/teams/${team.id}/report` },
            { label: "Player stats (CSV)", icon: "download", href: `/export/team/${team.id}`, download: true },
            { label: "Edit name and colour", icon: "edit", onSelect: () => setSheet("edit") },
            { label: "Delete team", icon: "trash", danger: true, onSelect: () => setSheet("delete") },
          ]}
        />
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
          <Button type="submit" icon="plus" className="col-span-2">Add player</Button>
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
                  <Button
                    type="button"
                    variant="danger"
                    icon="trash"
                    aria-label={`Remove #${p.jersey}`}
                    onClick={() => {
                      setEditing(null);
                      start(async () => {
                        change({ type: "remove", id: p.id });
                        await deletePlayer(p.id);
                        toast(`#${p.jersey} removed`);
                      });
                    }}
                  />
                </div>
              </form>
            </li>
          ) : (
            <li key={p.id}>
              <button onClick={() => !p.id.startsWith("new-") && setEditing(p.id)} className="flex min-h-14 w-full items-center gap-3 px-3 text-left active:bg-bg">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-lg font-extrabold text-white" style={{ background: team.color }}>{p.jersey}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{p.name || <span className="text-muted">No name</span>}</span>
                <span className="text-sm font-semibold text-muted">{p.position ? POS_LABEL[p.position] : ""}</span>
                <Icon name="edit" size={18} className="text-muted" />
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
