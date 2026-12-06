// Courtside Scout service worker: lets the installed app open with no signal.
// - Pages: network first; the last copy of each visited page is kept, and shown when the network is down.
// - Build files (/_next/static): cached on first use; their names change with every build, so they never go stale.
// - Everything else (data requests, server actions, exports, sign-in) goes straight to the network, so Next's own
//   offline handling (experimental.useOffline) sees real failures and retries them.
const VERSION = "v2";
const PAGES = `pages-${VERSION}`;
const STATIC = `static-${VERSION}`;
const OFFLINE = "/offline";
const MAX_PAGES = 40;
const MAX_STATIC = 400;
const NEVER = ["/sign-in", "/sign-up", "/invite/", "/export/", "/api/"];

/** Keep the offline page and the build files it needs: it must work without ever having been opened online. */
async function precacheOffline() {
  const res = await fetch(new Request(OFFLINE, { cache: "reload" }));
  if (!res.ok) return;
  await (await caches.open(PAGES)).put(new URL(OFFLINE, self.location.origin).href, res.clone());
  const files = [...new Set((await res.text()).match(/\/_next\/static\/[^"'\s)\\]+/g) ?? [])];
  const c = await caches.open(STATIC);
  await Promise.all(files.map((f) => c.add(f).catch(() => {})));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    precacheOffline()
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Drop the oldest entries once a cache grows past its limit. */
async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await c.delete(k);
}

async function page(request) {
  const url = new URL(request.url);
  const key = url.origin + url.pathname; // one copy per page, whatever the query
  try {
    const res = await fetch(request);
    // keep only real pages: not redirects (to sign-in) and not errors
    if (res.ok && !res.redirected && res.type === "basic") {
      const c = await caches.open(PAGES);
      await c.put(key, res.clone());
      trim(PAGES, MAX_PAGES);
    }
    return res;
  } catch (err) {
    const c = await caches.open(PAGES);
    return (await c.match(key)) || (await c.match(OFFLINE)) || Promise.reject(err);
  }
}

async function asset(request) {
  const c = await caches.open(STATIC);
  const hit = await c.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) {
    await c.put(request, res.clone());
    trim(STATIC, MAX_STATIC);
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/static/")) return event.respondWith(asset(request));
  if (request.mode === "navigate" && !NEVER.some((p) => url.pathname.startsWith(p))) return event.respondWith(page(request));
});

// the app asks for this on sign-out, so the next person on this phone cannot open the last coach's pages offline
self.addEventListener("message", (event) => {
  if (event.data === "clear-pages") event.waitUntil(caches.delete(PAGES));
});
