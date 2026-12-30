// BetterReads offline support.
// Change VERSION whenever you upload a new index.html, so phones pick up the update.
const VERSION = "v27";
const APP = `betterreads-app-${VERSION}`;
const EXTRAS = "betterreads-extras"; // fonts, CSV reader, Firebase code and book covers, kept across updates

const APP_FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./favicon.png",
];

const EXTRA_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com", "cdnjs.cloudflare.com", "covers.openlibrary.org", "www.gstatic.com"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(APP).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("betterreads-app-") && k !== APP).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // The app itself: always check GitHub for the newest version when online
  // (skipping the phone's short-term web cache), and use the saved copy when offline
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req, { cache: "no-cache" })
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(APP).then(c => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then(hit => hit || (req.mode === "navigate" ? caches.match("./index.html") : Response.error())))
    );
    return;
  }

  // Fonts, the CSV reader, Firebase's code and covers rarely change: use the saved copy, fetch it once otherwise.
  // Cover colour sampling asks for covers in a different mode, so that goes straight to the network.
  if (EXTRA_HOSTS.includes(url.hostname) && !(url.hostname === "covers.openlibrary.org" && req.mode === "cors")) {
    event.respondWith(
      caches.open(EXTRAS).then(cache => cache.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok || res.type === "opaque") cache.put(req, res.clone());
        return res;
      })))
    );
  }
  // Everything else (Open Library search, sign-in and your account's database) goes straight to the network.
});
