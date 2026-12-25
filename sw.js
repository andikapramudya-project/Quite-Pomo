/* Quiet Pomo service worker: opens the app without a connection and shows notifications on
 * phones, where pages may not create them directly. Fresh files always win when online. */
const CACHE = "quiet-pomo-v1";
const SHELL = [
  "./", "styles.css", "app.js", "focus-data.js", "motion.js", "sync-core.js", "cloud.js", "firebase-config.js", "timer-worker.js",
  "manifest.webmanifest", "favicon.ico", "assets/icons/favicon.svg", "assets/icons/icon-32.png", "assets/icons/badge-96.png", "assets/icons/icon-192.png", "assets/icons/apple-touch-icon.png",
  "assets/notification/victory.mp3",
];
const VERSIONED = /^https:\/\/(fonts\.gstatic\.com\/|www\.gstatic\.com\/firebasejs\/)/;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL.map((path) => new Request(path, { cache: "no-cache" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("quiet-pomo-") && name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

const save = async (request, response) => {
  if (response.ok || response.type === "opaque") await (await caches.open(CACHE)).put(request, response.clone()).catch(() => {});
  return response;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Background audio is streamed in ranges and is large, so the browser handles it.
  if (request.method !== "GET" || request.headers.has("range") || url.pathname.includes("/assets/audio/")) return;
  if (VERSIONED.test(request.url)) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((response) => save(request, response))));
  } else if (url.origin === location.origin || url.hostname === "fonts.googleapis.com") {
    const fresh = url.origin === location.origin && request.mode !== "navigate" ? new Request(request, { cache: "no-cache" }) : request;
    event.respondWith(fetch(fresh).then((response) => save(request, response)).catch(async () =>
      (await caches.match(request, { ignoreSearch: true })) || (request.mode === "navigate" ? caches.match("./") : undefined) || Response.error()));
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const [client] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (client) await client.focus(); else await self.clients.openWindow("./");
  })());
});
