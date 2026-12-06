"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionSheet } from "@/components/sheet";
import { Button, EmptyState, IconButton } from "@/components/ui";
import { DeleteTeamSheet, TeamEditSheet, type TeamInfo } from "./TeamSheets";

type Row = TeamInfo & { jerseys: number[] };
type Open = { kind: "menu" | "edit" | "delete"; team: Row } | { kind: "add" } | null;

export function TeamList({ teams, canEdit }: { teams: Row[]; canEdit: boolean }) {
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  return (
    <>
      {canEdit && (
        <Button icon="plus" className="mb-4 w-full" onClick={() => setOpen({ kind: "add" })}>
          Add a team
        </Button>
      )}
      {!teams.length ? (
        <EmptyState title="No teams yet">
          {canEdit ? "Add your own team and the teams you play against. Each one keeps its roster and history." : "Teams in this club will show up here."}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {teams.map((t) => (
            <li key={t.id} className="flex items-stretch rounded-xl border border-line bg-surface transition-colors duration-150 has-[a:active]:bg-bg">
              <Link href={`/teams/${t.id}`} className="flex min-w-0 flex-1 items-center gap-3 p-4 pr-1">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full font-display text-sm font-bold text-white shadow-sm ring-2 ring-white dark:ring-white/20" style={{ background: t.color }} aria-hidden="true">
                  {(t.shortName || t.name).slice(0, 3).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-display text-xl font-bold">{t.name}</span>
                    {t.isOwn && <span className="shrink-0 rounded bg-ball px-1.5 py-0.5 text-xs font-bold text-navy">My team</span>}
                  </span>
                  <span className="block truncate text-sm text-muted">
                    {t.jerseys.length ? `${t.jerseys.length} players · ${t.jerseys.map((j) => `#${j}`).join(" ")}` : "No players yet"}
                  </span>
                </span>
              </Link>
              <div className="flex items-center p-1.5">
                <IconButton icon="more" label={`Options for ${t.name}`} onClick={() => setOpen({ kind: "menu", team: t })} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {open?.kind === "add" && <TeamEditSheet onClose={close} />}
      {open?.kind === "menu" && (
        <ActionSheet
          title={open.team.name}
          description={`${open.team.jerseys.length} players`}
          onClose={close}
          actions={[
            { label: canEdit ? "Roster" : "Players", icon: "users", href: `/teams/${open.team.id}`, hint: canEdit ? "Add, edit or remove players" : undefined },
            { label: open.team.isOwn ? "Season report" : "Scouting report", icon: "report", href: `/teams/${open.team.id}/report` },
            { label: "Player stats (CSV)", icon: "download", href: `/export/team/${open.team.id}`, download: true },
            ...(canEdit
              ? [
                  { label: "Edit name and colour", icon: "edit" as const, onSelect: () => setOpen({ kind: "edit", team: open.team }) },
                  { label: "Delete team", icon: "trash" as const, danger: true, onSelect: () => setOpen({ kind: "delete", team: open.team }) },
                ]
              : []),
          ]}
        />
      )}
      {open?.kind === "edit" && <TeamEditSheet team={open.team} onClose={close} />}
      {open?.kind === "delete" && <DeleteTeamSheet team={{ ...open.team, players: open.team.jerseys.length }} onClose={close} />}
    </>
  );
}
