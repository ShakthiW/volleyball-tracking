import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

// Shared controls. Every target is at least 44px; pressed states change colour, never size, so nothing shifts;
// focus shows the global ring (globals.css).

type Variant = "primary" | "secondary" | "ghost" | "danger" | "ball" | "quiet";
const VARIANT: Record<Variant, string> = {
  primary: "bg-fz text-white active:bg-fzd",
  secondary: "bg-navy text-white active:bg-navy/85 dark:bg-white/10 dark:active:bg-white/15",
  ghost: "border border-line bg-surface text-ink active:bg-bg",
  danger: "bg-opp text-white active:bg-opp/85",
  ball: "bg-ball text-navy active:bg-ball/85",
  quiet: "text-fz active:bg-fz/10 dark:text-[#8fb4ff]",
};

export const buttonCls = (variant: Variant = "primary", className = "") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT[variant]} ${className}`;

export function Button({
  variant = "primary",
  icon,
  loading = false,
  className = "",
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName; loading?: boolean }) {
  return (
    <button {...p} disabled={p.disabled || loading} aria-busy={loading || undefined} className={buttonCls(variant, className)}>
      {loading ? <Spinner /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

/** A square icon-only button. `label` is required: it is the button's accessible name. */
export function IconButton({ icon, label, className = "", tone = "plain", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; tone?: "plain" | "dark" }) {
  const t = tone === "dark" ? "text-white active:bg-white/15" : "text-muted active:bg-bg active:text-ink";
  return (
    <button {...p} aria-label={label} title={label} className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 disabled:opacity-40 ${t} ${className}`}>
      <Icon name={icon} size={22} />
    </button>
  );
}

export function LinkButton({ href, variant = "primary", icon, className = "", children }: { href: string; variant?: Variant; icon?: IconName; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={buttonCls(variant, className)}>
      {icon && <Icon name={icon} />}
      {children}
    </Link>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1 rounded-lg pl-1 pr-3 font-semibold text-fz active:bg-fz/10 dark:text-[#8fb4ff]">
      <Icon name="back" />
      {children}
    </Link>
  );
}

export function Spinner() {
  return <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-line bg-surface p-4 ${className}`}>{children}</div>;
}

export function PageTitle({ children, action, sub }: { children: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="truncate font-display text-[34px] font-extrabold leading-none tracking-tight">{children}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputCls = "min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-ink";

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-xl bg-line/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line p-6 text-center">
      <p className="font-display text-2xl font-bold">{title}</p>
      <p className="mt-1 text-muted">{children}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** Pill chips for filters. One is always selected. */
export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => (
        <button
          key={v}
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`min-h-10 rounded-full px-4 text-sm font-semibold transition-colors duration-150 ${value === v ? "bg-navy text-white dark:bg-white dark:text-navy" : "border border-line bg-surface text-ink active:bg-bg"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
