"use client";

import { useState, useTransition } from "react";
import { createInvite, removeStaff, revokeInvite, setStaffRole, switchClub } from "@/app/staff-actions";
import { Button, Card } from "@/components/ui";
import type { StaffRole } from "@/lib/db/schema";
import { useDateFormat } from "@/components/useHydrated";

type Member = { id: string; name: string; email: string; role: StaffRole };
type Invite = { id: string; role: StaffRole; expiresAt: Date };
type Club = { ownerId: string; name: string; role: StaffRole };

const ROLE: Record<StaffRole, string> = { viewer: "Can view", editor: "Can scout and edit" };
const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="mb-2 mt-7 font-display text-2xl font-bold">{children}</h2>;

/** Which club the coach is looking at: their own, or one they were invited to. */
export function ClubSwitcher({ me, viewing, clubs }: { me: { id: string; name: string }; viewing: string; clubs: Club[] }) {
  const [pending, start] = useTransition();
  if (!clubs.length) return null;
  const all = [{ ownerId: me.id, name: `${me.name} (my club)`, role: "owner" as const }, ...clubs];
  return (
    <>
      <H2>Clubs</H2>
      <ul className="space-y-2">
        {all.map((c) => {
          const on = c.ownerId === viewing;
          return (
            <li key={c.ownerId} className={`flex items-center justify-between gap-3 rounded-xl border bg-surface p-3 ${on ? "border-fz" : "border-line"}`}>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{c.name}</span>
                <span className="text-sm text-muted">{c.role === "owner" ? "Owner" : ROLE[c.role]}</span>
              </span>
              {on ? (
                <span className="rounded bg-fz px-2 py-1 text-xs font-bold text-white">Viewing</span>
              ) : (
                <Button variant="ghost" disabled={pending} onClick={() => start(() => switchClub(c.ownerId))}>Open</Button>
              )}
            </li>
          );
        })}
      </ul>
      {clubs.map((c) => (
        <LeaveButton key={c.ownerId} ownerId={c.ownerId} memberId={me.id} name={c.name} />
      ))}
    </>
  );
}

function LeaveButton({ ownerId, memberId, name }: { ownerId: string; memberId: string; name: string }) {
  const [sure, setSure] = useState(false);
  const [pending, start] = useTransition();
  return sure ? (
    <div className="mt-2 flex items-center gap-2 text-sm">
      <span className="flex-1">Leave {name}&apos;s club? You lose access until they invite you again.</span>
      <Button variant="danger" disabled={pending} onClick={() => start(() => removeStaff(ownerId, memberId))}>Leave</Button>
      <Button variant="ghost" onClick={() => setSure(false)}>Keep</Button>
    </div>
  ) : (
    <button className="mt-2 block min-h-11 text-sm font-semibold text-muted underline" onClick={() => setSure(true)}>Leave {name}&apos;s club</button>
  );
}

/** The owner's staff: who has access, open invite links, and a new link to share. */
export function StaffPanel({ ownerId, members, invites }: { ownerId: string; members: Member[]; invites: Invite[] }) {
  const [pending, start] = useTransition();
  const [link, setLink] = useState<{ url: string; role: StaffRole } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fmt = useDateFormat();

  const make = (role: StaffRole) =>
    start(async () => {
      setError(null);
      setCopied(false);
      const r = await createInvite(role);
      if (r.ok) setLink({ url: new URL(r.data.path, location.origin).toString(), role });
      else setError(r.error);
    });

  const share = async () => {
    if (!link) return;
    const text = `Join my volleyball scouting on Courtside Scout (${ROLE[link.role].toLowerCase()}). The link works once and expires in 7 days.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Courtside Scout invite", text, url: link.url });
        return;
      } catch {
        // cancelled: fall back to copying
      }
    }
    await navigator.clipboard.writeText(link.url);
    setCopied(true);
  };

  return (
    <>
      <H2>Staff</H2>
      <p className="mb-3 text-muted">Share your teams and matches with assistant coaches. Viewers see everything; editors can also scout matches and change rosters.</p>
      {members.length > 0 && (
        <ul className="mb-3 space-y-2">
          {members.map((m) => (
            <li key={m.id} className="rounded-xl border border-line bg-surface p-3">
              <p className="truncate font-semibold">{m.name}</p>
              <p className="truncate text-sm text-muted">{m.email}</p>
              <div className="mt-2 flex items-center gap-2">
                <select
                  aria-label={`Access for ${m.name}`}
                  className="min-h-11 flex-1 rounded-lg border border-line bg-surface px-2"
                  value={m.role}
                  disabled={pending}
                  onChange={(e) => start(() => setStaffRole(m.id, e.target.value as StaffRole))}
                >
                  <option value="viewer">{ROLE.viewer}</option>
                  <option value="editor">{ROLE.editor}</option>
                </select>
                <Button variant="ghost" disabled={pending} onClick={() => start(() => removeStaff(ownerId, m.id))} aria-label={`Remove ${m.name}`}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Card>
        <p className="mb-2 font-semibold">Invite a coach</p>
        <div className="flex gap-2">
          <Button className="flex-1" variant="ghost" disabled={pending} onClick={() => make("viewer")}>View-only link</Button>
          <Button className="flex-1" disabled={pending} onClick={() => make("editor")}>Editor link</Button>
        </div>
        {error && <p className="mt-2 text-sm font-semibold text-opp">{error}</p>}
        {link && (
          <div className="mt-3 rounded-lg bg-bg p-3">
            <p className="text-sm font-semibold">{ROLE[link.role]} · works once · expires in 7 days</p>
            <p className="my-2 break-all font-mono text-xs">{link.url}</p>
            <Button className="w-full" variant="ball" onClick={share}>{copied ? "Copied" : "Share link"}</Button>
            <p className="mt-2 text-xs text-muted">This link is shown only now. Anyone who opens it can join, so send it only to the coach.</p>
          </div>
        )}
      </Card>
      {invites.length > 0 && (
        <>
          <p className="mb-1 mt-4 text-sm font-semibold text-muted">Unused links</p>
          <ul className="space-y-2">
            {invites.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-line p-3 text-sm">
                <span>{ROLE[i.role]} · expires {fmt(i.expiresAt, { day: "numeric", month: "short" })}</span>
                <Button variant="ghost" disabled={pending} onClick={() => start(() => revokeInvite(i.id))}>Cancel link</Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
