import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { canEdit, getScope } from "@/lib/auth";

/** Shows its children only to coaches who may change the club being viewed (the owner and editors). */
export function EditOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Gate fallback={fallback}>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const s = await getScope();
  return s && canEdit(s) ? children : fallback;
}

/** A strip at the top of every page while the coach is looking at someone else's club. */
export function ClubBanner() {
  return (
    <Suspense fallback={null}>
      <Banner />
    </Suspense>
  );
}

async function Banner() {
  const s = await getScope();
  if (!s || s.role === "owner") return null;
  return (
    <Link href="/account" className="mb-4 flex min-h-11 items-center justify-between gap-3 rounded-xl bg-navy print:hidden px-4 py-2 text-sm text-white">
      <span className="min-w-0 truncate">
        <span className="font-semibold">{s.ownerName}&apos;s club</span>
        <span className="text-[#9fb0cc]"> · {s.role === "viewer" ? "view only" : "editor"}</span>
      </span>
      <span className="shrink-0 font-semibold text-ball">Switch</span>
    </Link>
  );
}
