"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Field, inputCls } from "@/components/ui";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    setBusy(true);
    setError(null);
    const res =
      mode === "sign-up"
        ? await authClient.signUp.email({ email, password, name: String(f.get("name") ?? "").trim() || email.split("@")[0] })
        : await authClient.signIn.email({ email, password });
    setBusy(false);
    if (res.error) {
      setError(res.error.message ?? "Something went wrong. Try again.");
      return;
    }
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {mode === "sign-up" && (
        <Field label="Your name">
          <input name="name" autoComplete="name" className={inputCls} placeholder="Coach name" />
        </Field>
      )}
      <Field label="Email">
        <input name="email" type="email" required autoComplete="email" className={inputCls} />
      </Field>
      <Field label="Password">
        <input name="password" type="password" required minLength={8} autoComplete={mode === "sign-up" ? "new-password" : "current-password"} className={inputCls} />
      </Field>
      {error && <p className="rounded-lg bg-opp/10 px-3 py-2 text-sm font-semibold text-opp" role="alert">{error}</p>}
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? "Please wait…" : mode === "sign-up" ? "Create account" : "Sign in"}
      </Button>
      <p className="text-center text-sm text-muted">
        {mode === "sign-up" ? (
          <>Already have an account? <Link className="font-semibold text-fz underline" href={withNext("/sign-in", next)}>Sign in</Link></>
        ) : (
          <>New here? <Link className="font-semibold text-fz underline" href={withNext("/sign-up", next)}>Create an account</Link></>
        )}
      </p>
    </form>
  );
}

export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-full flex-col">
      <div className="bg-fz px-5 pb-10 pt-[max(48px,env(safe-area-inset-top))] text-white">
        <CourtMark />
        <h1 className="mt-6 font-display text-[40px] font-extrabold leading-none">{title}</h1>
        <p className="mt-2 max-w-sm text-[#d6e2ff]">Scout every rally by jersey number, right from the stands.</p>
      </div>
      <div className="-mt-5 flex-1 rounded-t-2xl bg-bg px-5 pt-6">
        <div className="mx-auto max-w-sm">{children}</div>
      </div>
    </main>
  );
}

function CourtMark() {
  return (
    <svg width="120" height="64" viewBox="0 0 120 64" aria-hidden="true">
      <rect x="2" y="6" width="116" height="52" rx="2" fill="#ef8a3a" stroke="#fff" strokeWidth="2.5" />
      <line x1="60" y1="2" x2="60" y2="62" stroke="#0d1b33" strokeWidth="4" strokeLinecap="round" />
      <line x1="41" y1="6" x2="41" y2="58" stroke="#fff" strokeWidth="1.5" />
      <line x1="79" y1="6" x2="79" y2="58" stroke="#fff" strokeWidth="1.5" />
      <circle cx="92" cy="22" r="6" fill="#ffd23f" stroke="#0d1b33" strokeWidth="1.5" />
    </svg>
  );
}

/** Keep the page the visitor was heading to (an invite link, say) when they switch between sign-in and sign-up. */
const withNext = (path: string, next: string | null) => (next && next.startsWith("/") && !next.startsWith("//") ? `${path}?next=${encodeURIComponent(next)}` : path);
