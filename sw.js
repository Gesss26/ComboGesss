// Service worker ComboGesss — aumenta VERSION a ogni rilascio per forzare l'aggiornamento
const VERSION = "cg-v11";
const SHELL = `${VERSION}-shell`;
const RUNTIME = `${VERSION}-runtime`;
const SHELL_FILES = [
  "./",
  "./index.html",
  "./statistiche-partita.js",
  "./schedina.js",
  "./conto.js",
  "./home.js",
  "./pengwin.js",
  "./formazioni.js",
  "./manifest.webmanifest",
  "./Splashscreen.png",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL)
      .then((c) => Promise.all(SHELL_FILES.map((f) => c.add(f).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isCacheableHttp(url) {
  return url.protocol === "http:" || url.protocol === "https:";
}

// Rete prima (dati sempre aggiornati), cache se offline
async function networkFirst(request, cacheName) {
  try {
    const fresh = await fetch(request, { cache: "no-cache" });
    const url = new URL(request.url);
    if (fresh && fresh.ok && isCacheableHttp(url)) {
      const cache = await caches.open(cacheName);
      // Il parametro ?t=<timestamp> cambia a ogni richiesta: senza normalizzare, la cache
      // si riempiva di copie dello stesso file Excel. Ora ne tiene una sola per file.
      const clean = new URL(url.href);
      clean.searchParams.delete("t");
      cache.put(clean.href, fresh.clone()).catch(() => {});
    }
    return fresh;
  } catch (err) {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    throw err;
  }
}

// Cache subito, aggiorna in background (librerie CDN, font, bandiere)
async function staleWhileRevalidate(request) {
  const url = new URL(request.url);
  if (!isCacheableHttp(url)) {
    return fetch(request);
  }
  const cache = await caches.open(RUNTIME);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((res) => {
      if (res && (res.ok || res.type === "opaque")) {
        cache.put(request, res.clone()).catch(() => {});
      }
      return res;
    })
    .catch(() => null);
  return cached || (await network) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (!isCacheableHttp(url)) return;

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req, url.pathname.includes("/data/") ? RUNTIME : SHELL));
    return;
  }
  event.respondWith(staleWhileRevalidate(req));
});