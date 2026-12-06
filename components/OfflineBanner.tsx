"use client";

import { usePathname } from "next/navigation";
import { useOffline } from "next/offline";
import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/**
 * Shown on every page while the phone has no connection. Pending saves and page loads resume on their own.
 * Next notices a dropped connection when a request fails; the phone's own flag also covers an app opened offline
 * from its saved copy, where nothing has failed yet. (navigator.onLine can claim "online" without internet, but
 * "offline" is reliable.)
 */
export function OfflineBanner() {
  const offline = useIsOffline();
  // the match screens show the connection in their own header, where a banner would cover the score
  const onMatch = /^\/matches\/[0-9a-f-]{36}$/.test(usePathname() ?? "");
  if (!offline || onMatch) return null;
  return (
    <div role="status" className="sticky top-0 z-50 bg-ball px-3 pb-1.5 pt-[max(6px,env(safe-area-inset-top))] text-center text-xs font-bold text-navy print:hidden">
      Offline · changes sync when you are back online
    </div>
  );
}

export function useIsOffline() {
  const failed = useOffline();
  const noNetwork = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
  return failed || noNetwork;
}
