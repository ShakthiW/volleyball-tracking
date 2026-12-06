import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";

// Optimistic check only: send signed-out visitors to sign-in. Real checks happen next to the data (lib/auth requireUser).
// It also keeps the session cookie cache filled. Pages cannot set cookies, so without this, every page would look the
// session up in the database once the cached copy expired.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAuthPage = pathname === "/sign-in" || pathname === "/sign-up";
  // the offline page holds no data: the service worker fetches it at install, signed in or not
  if (pathname === "/offline") return NextResponse.next();
  const hasSession = !!getSessionCookie(request);
  if (!hasSession && !isAuthPage) {
    const url = new URL("/sign-in", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  if (hasSession && isAuthPage) return NextResponse.redirect(new URL("/", request.url));

  const cached = request.cookies.getAll().some((c) => c.name.endsWith("better-auth.session_data"));
  if (hasSession && !cached) {
    const { headers } = await auth.api.getSession({ headers: request.headers, returnHeaders: true });
    const fresh = headers.getSetCookie();
    if (fresh.length) {
      // hand the fresh cookies to this request's render as well as to the browser
      for (const c of fresh) {
        const [pair] = c.split(";");
        const i = pair.indexOf("=");
        request.cookies.set(pair.slice(0, i), pair.slice(i + 1));
      }
      const res = NextResponse.next({ request: { headers: request.headers } });
      for (const c of fresh) res.headers.append("set-cookie", c);
      return res;
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sw\\.js|.*\\.(?:png|svg|jpg|webp|ico|txt|webmanifest)$).*)"],
};
