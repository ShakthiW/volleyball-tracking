import { SavedMatchList } from "@/components/SavedMatchList";

export const metadata = { title: "Offline" };

/** Shown by the service worker when a page is opened with no connection and the phone has no copy of it. */
export default function OfflinePage() {
  return (
    <main className="mx-auto max-w-xl px-4 pb-10 pt-[max(28px,env(safe-area-inset-top))]">
      <h1 className="font-display text-[34px] font-extrabold leading-none tracking-tight">You are offline</h1>
      <p className="mt-2 text-muted">This page has not been opened on this phone before, so there is no copy of it. Matches you opened recently still work: rallies you enter are kept on the phone and saved when the connection is back.</p>
      <SavedMatchList />
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full page load, so the service worker can answer it */}
      <a href="/" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-fz px-4 font-semibold text-white">Try again</a>
    </main>
  );
}
