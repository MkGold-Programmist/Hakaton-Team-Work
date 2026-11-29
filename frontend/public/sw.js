// Service worker (PWA): сайт открывается и проверяет сообщения без интернета. /api не кэшируется.
const VERSION = "cg-v1";
const SHELL = ["/", "/index.html", "/widget.html", "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const put = (req, res) => { if (res && res.ok) caches.open(VERSION).then((c) => c.put(req, res)); return res; };

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;

  if (same && (url.pathname.startsWith("/api") || url.pathname.startsWith("/ws"))) return;

  if (req.mode === "navigate") {
    const page = url.pathname.startsWith("/widget") ? "/widget.html" : "/index.html";
    e.respondWith(
      fetch(req).then((res) => put(page, res.clone()) && res)
        .catch(() => caches.match(page).then((r) => r || caches.match("/"))),
    );
    return;
  }

  if (same && url.pathname.startsWith("/assets/")) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res.clone()) && res)));
    return;
  }

  if (same || url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    // Иконки и шрифты: сразу из кэша, в фоне обновляем.
    e.respondWith(caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => put(req, res.clone()) && res).catch(() => hit);
      return hit || net;
    }));
  }
});
