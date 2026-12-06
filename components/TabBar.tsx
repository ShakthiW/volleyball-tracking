"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const TABS = [
  { href: "/", label: "Matches", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/teams", label: "Teams", icon: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20c0-3 3-5 6-5s6 2 6 5M14 15.5c.6-.3 1.3-.5 2-.5 3 0 6 2 6 5" },
  { href: "/account", label: "Account", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9c0-4 3-6 7-6s7 2 7 6" },
];

/** The bar renders at once; which tab is highlighted streams in, since it depends on the URL. */
export function TabBar() {
  return (
    <Suspense fallback={<Bar path={null} />}>
      <ActiveBar />
    </Suspense>
  );
}

function ActiveBar() {
  return <Bar path={usePathname()} />;
}

function Bar({ path }: { path: string | null }) {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-xl grid-cols-3">
        {TABS.map((t) => {
          const active = path !== null && (t.href === "/" ? path === "/" || path.startsWith("/matches") : path.startsWith(t.href));
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={active ? "page" : undefined} className={`group flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors duration-150 ${active ? "text-fz dark:text-[#8fb4ff]" : "text-muted active:text-ink"}`}>
                <span className={`flex h-8 w-16 items-center justify-center rounded-full transition-colors duration-200 ${active ? "bg-fz/12 dark:bg-white/10" : "group-active:bg-line/60"}`}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.4 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={t.icon} />
                  </svg>
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
