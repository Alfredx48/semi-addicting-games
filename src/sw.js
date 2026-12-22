// Service worker: keeps the whole arcade on the device so it plays offline.
// Not bundled by Vite: the service-worker plugin in vite.config.js fills in the
// two placeholders below and writes the result to dist/sw.js at build time.
//
// - Every built file (all games, art, icons) is saved on install.
// - Pages: network first, falling back to the saved copy when offline or slow.
// - Built files: saved copy first. Their names change whenever they change.
// - Google Fonts: saved on install and on first use, then served from the save.
// - Everything else (PeerJS for online games, the cat GIFs) is left alone.

const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const CACHE = `sa-games-${VERSION}`;
const FONT_CACHE = "sa-games-fonts";
const FONT_CSS = [
  "https://fonts.googleapis.com/css2?family=Bungee&family=Sono:wght@400;600;700&display=swap",
  "https://fonts.googleapis.com/css?family=Rancho&effect=fire-animation|neon|anaglyph|3d-float|3d",
];
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
const PAGE_TIMEOUT_MS = 4000;

async function saveFonts() {
  const cache = await caches.open(FONT_CACHE);
  await Promise.all(
    FONT_CSS.map(async (url) => {
      const res = await fetch(url);
      if (!res.ok) return;
      const css = await res.clone().text();
      await cache.put(url, res);
      const files = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map((m) => m[1]);
      await Promise.all(files.map((f) => cache.add(f).catch(() => {})));
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(PRECACHE);
      // Fonts are nice to have; never let them block the install.
      await Promise.race([saveFonts().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 2500))]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Keep this version and the one before it, so a page still open on the
      // previous version can finish loading the game files it asks for.
      const keys = (await caches.keys()).filter((k) => k.startsWith("sa-games-") && k !== FONT_CACHE);
      const stale = keys.filter((k) => k !== CACHE).slice(0, -1);
      await Promise.all(stale.map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

// Confirm the active build's files are present before offering offline play.
self.addEventListener("message", (event) => {
  if (event.data !== "offline-status" || !event.ports[0]) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const paths = new Set((await cache.keys()).map((request) => new URL(request.url).pathname));
      event.ports[0].postMessage(PRECACHE.every((path) => paths.has(path)));
    })(),
  );
});

async function page(request) {
  const cached = () => caches.match("/index.html", { cacheName: CACHE });
  if (!self.navigator.onLine) {
    const saved = await cached();
    if (saved) return saved;
  }
  try {
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), PAGE_TIMEOUT_MS));
    const response = await Promise.race([fetch(request), timeout]);
    if (response?.ok) return response;
    return (await cached()) ?? response;
  } catch {
    return (await cached()) ?? Response.error();
  }
}

async function savedFirst(request, cacheName) {
  const hit = await caches.match(request, { cacheName, ignoreVary: true });
  if (hit) return hit;
  if (cacheName === CACHE && new URL(request.url).pathname.startsWith("/assets/")) {
    // Older open tabs may still request a hashed chunk from the previous build.
    const older = await caches.match(request);
    if (older) return older;
  }
  const res = await fetch(request);
  const url = new URL(request.url);
  const keep = cacheName === FONT_CACHE || url.pathname.startsWith("/assets/");
  if (keep && (res.ok || res.type === "opaque")) {
    const cache = await caches.open(cacheName);
    cache.put(request, res.clone()).catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (request.mode === "navigate") return event.respondWith(page(request));
    if (url.pathname === "/sw.js") return;
    return event.respondWith(savedFirst(request, CACHE));
  }
  if (FONT_HOSTS.includes(url.hostname)) return event.respondWith(savedFirst(request, FONT_CACHE));
});
