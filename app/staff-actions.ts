"use server";

import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/app/actions";
import { CLUB_COOKIE, requireUser } from "@/lib/auth";
import { tags } from "@/lib/cache-tags";
import { db } from "@/lib/db";
import { invite, staff, type StaffRole } from "@/lib/db/schema";

// Sharing a club with staff. A club is one coach's account: its teams and matches. The owner invites others with a
// single-use link; viewers can see everything, editors can also scout and change rosters. Only the owner manages staff.

const INVITE_DAYS = 7;
const hash = (token: string) => createHash("sha256").update(token).digest("base64url");
const clubCookie = { path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365 } as const;
const asRole = (v: unknown): StaffRole | null => (v === "viewer" || v === "editor" ? v : null);

/** A new invite link to the coach's own club. The token is shown once and only its hash is kept. */
export async function createInvite(role: StaffRole): Promise<ActionResult<{ path: string }>> {
  const u = await requireUser();
  const r = asRole(role);
  if (!r) return { ok: false, error: "Pick view or edit access." };
  const token = randomBytes(24).toString("base64url");
  await db.insert(invite).values({ ownerId: u.id, tokenHash: hash(token), role: r, expiresAt: new Date(Date.now() + INVITE_DAYS * 864e5) });
  updateTag(tags.staff(u.id));
  return { ok: true, data: { path: `/invite/${token}` } };
}

export async function revokeInvite(id: string): Promise<void> {
  const u = await requireUser();
  await db.delete(invite).where(and(eq(invite.id, id), eq(invite.ownerId, u.id)));
  updateTag(tags.staff(u.id));
}

/** Join the club behind an invite link, then open it. */
export async function acceptInvite(token: string): Promise<ActionResult> {
  const u = await requireUser();
  if (typeof token !== "string" || token.length > 64) return { ok: false, error: "This invite link is not valid." };
  // claim the invite in one statement, so two people cannot use the same link
  const [inv] = await db
    .update(invite)
    .set({ usedBy: u.id, usedAt: new Date() })
    .where(and(eq(invite.tokenHash, hash(token)), isNull(invite.usedBy), gt(invite.expiresAt, new Date()), ne(invite.ownerId, u.id)))
    .returning({ ownerId: invite.ownerId, role: invite.role });
  if (!inv) return { ok: false, error: "This invite link has expired or was already used, or it is your own. Ask for a new one." };
  await db
    .insert(staff)
    .values({ ownerId: inv.ownerId, memberId: u.id, role: inv.role })
    .onConflictDoUpdate({ target: [staff.ownerId, staff.memberId], set: { role: inv.role } });
  updateTag(tags.staff(inv.ownerId));
  (await cookies()).set(CLUB_COOKIE, inv.ownerId, clubCookie);
  redirect("/");
}

export async function setStaffRole(memberId: string, role: StaffRole): Promise<void> {
  const u = await requireUser();
  const r = asRole(role);
  if (!r || typeof memberId !== "string") return;
  await db.update(staff).set({ role: r }).where(and(eq(staff.ownerId, u.id), eq(staff.memberId, memberId)));
  updateTag(tags.staff(u.id));
}

/** The owner removes a member, or a member leaves a club. */
export async function removeStaff(ownerId: string, memberId: string): Promise<void> {
  const u = await requireUser();
  if (u.id !== ownerId && u.id !== memberId) return;
  await db.delete(staff).where(and(eq(staff.ownerId, ownerId), eq(staff.memberId, memberId)));
  updateTag(tags.staff(ownerId));
  if (u.id === memberId) (await cookies()).delete(CLUB_COOKIE);
}

/** Look at another club the coach belongs to, or back at their own. */
export async function switchClub(ownerId: string): Promise<void> {
  const u = await requireUser();
  const jar = await cookies();
  if (ownerId === u.id) jar.delete(CLUB_COOKIE);
  else {
    const [m] = await db.select({ role: staff.role }).from(staff).where(and(eq(staff.ownerId, ownerId), eq(staff.memberId, u.id)));
    if (!m) return;
    jar.set(CLUB_COOKIE, ownerId, clubCookie);
  }
  // the club is read from the cookie on every request, so the next page already shows it
  redirect("/");
}
