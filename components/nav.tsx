"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./icons";

// Back behaves like an app's back: it returns to the page you came from when that page is inside the app, and the
// phone's back gesture closes an open dialog before it leaves the page.

const KEY = "nav-trail";
const read = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
};

/** Remembers the pages visited in this tab, so a back control knows whether the previous page is one of ours. */
export function NavTrail() {
  const path = usePathname();
  useEffect(() => {
    if (!path) return;
    const trail = read();
    if (trail.at(-1) === path) return; // a reload, or a dialog's history entry
    // returning to the page before this one counts as going back (Next updates the page before the popstate event
    // reaches us, so the event itself can't be used to tell)
    if (trail.at(-2) === path) trail.pop();
    else trail.push(path);
    sessionStorage.setItem(KEY, JSON.stringify(trail.slice(-30)));
  }, [path]);
  return null;
}

/** pages that make no sense to step back into: a form already submitted, sign-in, an invite already accepted */
const NOT_BACK = [/^\/matches\/new$/, /^\/sign-(in|up)/, /^\/invite\//];

/** The page before this one in the app, if there is one worth going back to. */
const previousPage = () => {
  const prev = read().at(-2);
  return prev && !NOT_BACK.some((r) => r.test(prev)) ? prev : undefined;
};

/**
 * A back control. With `to`, it goes back through history only when the previous page is `to` (so the label stays
 * true) and otherwise opens `to`. Without `to`, it goes back to whatever app page came before, or to `fallback`.
 */
export function useBack(href: string, anyPrevious = false) {
  const router = useRouter();
  return (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const prev = previousPage();
    if (prev && (anyPrevious || prev === href)) {
      e.preventDefault();
      router.back();
    }
  };
}

/** A labelled link back to a parent page ("‹ Teams"). */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  const onClick = useBack(href);
  return (
    <Link href={href} onClick={onClick} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1 rounded-lg pl-1 pr-3 font-semibold text-fz active:bg-fz/10 dark:text-[#8fb4ff]">
      <Icon name="back" />
      {children}
    </Link>
  );
}

/** The arrow in a full-screen header: back to the previous app page, or to `fallback` when opened directly. */
export function BackArrow({ fallback, label, to = false }: { fallback: string; label: string; to?: boolean }) {
  const onClick = useBack(fallback, !to);
  return (
    <Link href={fallback} onClick={onClick} aria-label={label} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg active:bg-white/15">
      <Icon name="back" size={24} />
    </Link>
  );
}

// ---------- dialogs and the back gesture ----------

/** a back() a closing dialog started, which the next dialog waits for before adding its own entry */
let pendingBack: Promise<void> | null = null;
/** set while a link inside a dialog navigates: the dialog's entry is being replaced, so closing must not go back */
let leaving = false;

/**
 * While mounted, the phone's back gesture (or the browser's back button) calls `onClose` instead of leaving the page.
 * It adds one history entry for the same URL and removes it again when the dialog closes some other way.
 */
export function useCloseOnBack(onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const id = Math.random().toString(36).slice(2);
    let pushed = false;
    let alive = true;
    const add = () => {
      if (!alive) return;
      window.history.pushState({ ...window.history.state, __dialog: id }, "", window.location.href);
      pushed = true;
    };
    // deferred, so a dialog mounted twice in development adds a single entry
    const t = setTimeout(() => (pendingBack ? pendingBack.then(add) : add()), 0);
    const pop = () => {
      if (!pushed || window.history.state?.__dialog === id) return;
      pushed = false;
      close.current();
    };
    window.addEventListener("popstate", pop);
    return () => {
      alive = false;
      clearTimeout(t);
      window.removeEventListener("popstate", pop);
      // closed with a button: take our entry off again, unless the user has navigated somewhere else meanwhile
      if (pushed && !leaving && window.history.state?.__dialog === id) {
        pendingBack = new Promise((done) => {
          const back = () => {
            window.removeEventListener("popstate", back);
            pendingBack = null;
            done();
          };
          window.addEventListener("popstate", back);
          window.history.back();
        });
      }
    };
  }, []);
}

/**
 * A link inside a dialog. The dialog added a history entry for the page it covers, so following the link replaces
 * that entry: back from the new page then returns to the page, not to a second copy of it.
 */
export function DialogLink({ href, className, onClick, children }: { href: string; className?: string; onClick?: () => void; children: ReactNode }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        if (window.history.state?.__dialog) {
          e.preventDefault();
          leaving = true;
          setTimeout(() => (leaving = false), 1000);
          router.replace(href);
        }
        // close the dialog too: Next keeps the page alive in the background, and it should not be open on return
        onClick?.();
      }}
    >
      {children}
    </Link>
  );
}
