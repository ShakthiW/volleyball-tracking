import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { and, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { tags } from "@/lib/cache-tags";
import { db, schema } from "@/lib/db";
import type { StaffRole } from "@/lib/db/schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    // the session is also kept in a signed cookie, so most requests read it without a database round trip
    cookieCache: { enabled: true, maxAge: 10 * 60 },
  },
  // must stay last so cookies set inside server actions reach the browser
  plugins: [nextCookies()],
});

export type CurrentUser = { id: string; name: string; email: string };

/** The signed-in user, or null. Reads request headers, so callers must sit behind <Suspense>. */
export const getUser = cache(async (): Promise<CurrentUser | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  return { id: s.user.id, name: s.user.name, email: s.user.email };
});

/** The signed-in user, or a redirect to sign-in. Use in every server action and data read. */
export async function requireUser(): Promise<CurrentUser> {
  const u = await getUser();
  if (!u) redirect("/sign-in");
  return u;
}

// ---------- clubs: whose teams and matches the signed-in coach is looking at ----------

/** Cookie holding the id of the club (owner account) the coach chose to view. */
export const CLUB_COOKIE = "cs_club";

export type Role = "owner" | StaffRole;

export interface Scope {
  user: CurrentUser;
  /** the account that owns the data being viewed: every query and write uses this id */
  ownerId: string;
  ownerName: string;
  role: Role;
}

export const canEdit = (s: Scope) => s.role !== "viewer";

/** The coach's role in another account's club, or null. Cached until that club's staff list changes. */
async function membership(memberId: string, ownerId: string): Promise<{ role: StaffRole; ownerName: string } | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.staff(ownerId));
  const [m] = await db
    .select({ role: schema.staff.role, ownerName: schema.user.name })
    .from(schema.staff)
    .innerJoin(schema.user, eq(schema.user.id, schema.staff.ownerId))
    .where(and(eq(schema.staff.ownerId, ownerId), eq(schema.staff.memberId, memberId)));
  return m ?? null;
}

/**
 * The signed-in coach and the club they are viewing: their own unless they switched to one they were invited to.
 * A club they no longer belong to falls back to their own.
 */
export const getScope = cache(async (): Promise<Scope | null> => {
  const user = await getUser();
  if (!user) return null;
  const own: Scope = { user, ownerId: user.id, ownerName: user.name, role: "owner" };
  const want = (await cookies()).get(CLUB_COOKIE)?.value;
  if (!want || want === user.id) return own;
  const m = await membership(user.id, want);
  return m ? { user, ownerId: want, ownerName: m.ownerName, role: m.role } : own;
});

/** The scope, or a redirect to sign-in. Use for every data read. */
export async function requireScope(): Promise<Scope> {
  const s = await getScope();
  if (!s) redirect("/sign-in");
  return s;
}

/** The scope when the coach may change data in it, otherwise null. Use in every server action that writes. */
export async function editorScope(): Promise<Scope | null> {
  const s = await requireScope();
  return canEdit(s) ? s : null;
}
