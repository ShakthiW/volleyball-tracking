import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, schema } from "@/lib/db";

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
