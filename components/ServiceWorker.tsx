"use client";

import { useEffect } from "react";

/** Registers the service worker that lets the installed app open offline. Production only: in development it would
 * serve stale pages while code changes. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

/** Forget the pages kept for offline use, so the next person on this phone cannot open them. */
export async function clearOfflinePages() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    reg?.active?.postMessage("clear-pages");
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("pages-")).map((k) => caches.delete(k)));
  } catch {
    // no service worker or no cache storage: nothing kept
  }
}
