"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icons";

// Brief confirmations ("Match deleted"). Anything can call toast(); the one <Toaster /> in the layout shows it,
// announces it to screen readers, and dismisses it after a few seconds.

const EVENT = "courtside:toast";
type T = { id: number; text: string; tone: "ok" | "error" };

export function toast(text: string, tone: T["tone"] = "ok") {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { text, tone } }));
}

export function Toaster() {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const { text, tone } = (e as CustomEvent<Omit<T, "id">>).detail;
      const id = ++n;
      setItems((cur) => [...cur.slice(-2), { id, text, tone }]);
      setTimeout(() => setItems((cur) => cur.filter((x) => x.id !== id)), 4000);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <div key={t.id} role="status" className={`toast-in flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shadow-lg ${t.tone === "error" ? "bg-opp text-white" : "bg-navy text-white"}`}>
          <Icon name={t.tone === "error" ? "close" : "check"} size={18} className={t.tone === "error" ? "" : "text-ball"} />
          {t.text}
        </div>
      ))}
    </div>
  );
}
