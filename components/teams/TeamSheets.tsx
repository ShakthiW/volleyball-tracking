"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteTeam, saveTeam } from "@/app/actions";
import { ConfirmSheet, Sheet } from "@/components/sheet";
import { toast } from "@/components/Toaster";
import { Button, Field, inputCls } from "@/components/ui";

export type TeamInfo = { id: string; name: string; shortName: string | null; color: string; isOwn: boolean; players?: number };

export const TEAM_COLORS = ["#0d1b33", "#1c4fa3", "#d7263d", "#0a8f5a", "#6b2fb3", "#e07a12", "#111111", "#0f7c8c"];
const COLOR_NAMES: Record<string, string> = { "#0d1b33": "Navy", "#1c4fa3": "Blue", "#d7263d": "Red", "#0a8f5a": "Green", "#6b2fb3": "Purple", "#e07a12": "Orange", "#111111": "Black", "#0f7c8c": "Teal" };

/** Add a team (no `team`) or change one. */
export function TeamEditSheet({ team, onClose }: { team?: TeamInfo; onClose: () => void }) {
  const [color, setColor] = useState(team?.color ?? TEAM_COLORS[1]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Sheet title={team ? "Edit team" : "Add a team"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          start(async () => {
            const r = await saveTeam({ id: team?.id, name: String(f.get("name")), shortName: String(f.get("short") ?? ""), color, isOwn: f.get("own") === "on" });
            if (!r.ok) return setError(r.error);
            toast(team ? "Team saved" : "Team added");
            onClose();
          });
        }}
      >
        <Field label="Team name">
          <input name="name" defaultValue={team?.name} required maxLength={80} className={inputCls} placeholder="e.g. City Hawks" autoFocus={!team} />
        </Field>
        <Field label="Short name" hint="Up to 6 letters, shown on the scoreboard.">
          <input name="short" defaultValue={team?.shortName ?? ""} maxLength={6} className={`${inputCls} uppercase`} placeholder="HAWKS" />
        </Field>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold text-muted">Jersey colour</legend>
          <div className="flex flex-wrap gap-2">
            {TEAM_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={COLOR_NAMES[c]}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className={`grid h-11 w-11 place-items-center rounded-full ring-offset-2 ring-offset-surface transition-shadow duration-150 ${color === c ? "ring-3 ring-ball" : ""}`}
                style={{ background: c }}
              >
                {color === c && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" /></svg>}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" name="own" defaultChecked={team?.isOwn} className="h-5 w-5 accent-[#1c4fa3]" /> This is my team
        </label>
        {error && <p role="alert" className="text-sm font-semibold text-opp">{error}</p>}
        <Button type="submit" loading={pending} className="w-full">{team ? "Save changes" : "Add team"}</Button>
      </form>
    </Sheet>
  );
}

/** Ask, delete, confirm. `after` is where to go once it is gone (the team page cannot stay open). */
export function DeleteTeamSheet({ team, onClose, after }: { team: TeamInfo; onClose: () => void; after?: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <ConfirmSheet
      title="Delete this team?"
      confirm="Delete"
      pending={pending}
      onClose={onClose}
      onConfirm={() =>
        start(async () => {
          const r = await deleteTeam(team.id);
          if (!r.ok) return toast(r.error, "error");
          toast(`${team.name} deleted`);
          onClose();
          if (after) router.replace(after);
        })
      }
    >
      <p>
        <strong className="text-ink">{team.name}</strong>
        {team.players ? ` and its ${team.players} players` : ""} will be removed. Matches already played keep their score, rallies and
        stats, but the team&apos;s scouting report goes. This cannot be undone.
      </p>
    </ConfirmSheet>
  );
}
