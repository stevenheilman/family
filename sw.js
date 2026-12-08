// Minimal service worker so the Family Command Center can be installed as an app.
// Always tries the network first, so family members see the latest version;
// falls back to the last saved copy of the page only when offline.
const CACHE = "fam-v3";
const SHELL = ["./", "manifest.webmanifest", "icons/fam-192.png", "icons/fam-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    // Skip the browser's HTTP cache for the page itself so updates show right away.
    (req.mode === "navigate" ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(req))
      .then((res) => {
        if (res.ok && (req.mode === "navigate" || SHELL.some((p) => req.url.endsWith(p.replace("./", ""))))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === "navigate" ? "./" : req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req.mode === "navigate" ? "./" : req))
  );
});
