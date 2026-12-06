import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Button({ variant = "primary", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "ball" }) {
  const v = {
    primary: "bg-fz text-white active:bg-fzd",
    ghost: "border border-line bg-surface text-ink active:bg-bg",
    danger: "bg-opp text-white",
    ball: "bg-ball text-navy",
  }[variant];
  return <button {...p} className={`min-h-11 rounded-lg px-4 font-semibold disabled:opacity-50 ${v} ${className}`} />;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-line bg-surface p-4 ${className}`}>{children}</div>;
}

export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h1 className="font-display text-[34px] font-extrabold leading-none tracking-tight">{children}</h1>
      {action}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}

export const inputCls = "min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-ink";

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-xl bg-line/60" />
      ))}
    </div>
  );
}
