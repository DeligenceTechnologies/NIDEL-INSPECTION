// NIDEL Inspect service worker.
// - The app itself (the page, its scripts, styles, fonts and icons) is kept
//   on the phone, so the installed app opens without signal and the camera
//   flow can keep saving photos on the device (they upload later).
// - Inspection data, photos, reports and anything from Supabase are never
//   cached here: they always come from the network.
// Change VERSION to drop the old copy after an update.
const VERSION = "nidel-shell-2026-12-16a";
const SHELL = [
  "/",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icons/icon-192.png",
];

const connectionPage = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#ffffff">
  <title>No internet connection | NIDEL Inspect</title>
  <style>
    *{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#f8f9fb;color:#1a1b21;font:16px system-ui,sans-serif;padding:24px;text-align:center}
    main{max-width:400px;display:grid;justify-items:center;gap:14px}h1{font-size:22px;font-weight:600;margin:0}p{line-height:1.6;color:#5d5f6b;margin:0}button{min-height:44px;background:#00236f;color:#fff;border:0;border-radius:4px;padding:0 22px;font:inherit;font-weight:600;cursor:pointer}button:focus-visible{outline:2px solid #4059aa;outline-offset:3px}
  </style>
</head>
<body><main>
  <svg width="56" height="56" viewBox="0 0 32 32" role="img" aria-label="NIDEL Inspect"><rect width="32" height="32" rx="6" fill="#00236f"/><path d="M8 15.2 16 8.5l8 6.7V24a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 8 24z" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="m12.3 18.4 2.6 2.6 4.9-5.3" fill="none" stroke="#ffb68e" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
  <h1>No internet connection</h1>
  <p>Connect to the internet to open this page. We'll reconnect automatically.</p>
  <button type="button" id="retry">Try again</button>
  <script>
    let checking = false;
    async function reconnect() {
      if (checking) return;
      checking = true;
      try {
        const response = await fetch('/manifest.webmanifest', {cache:'no-store', signal:AbortSignal.timeout(5000)});
        if (response.ok && /^NIDEL/.test((await response.json()).name)) location.reload();
      } catch {} finally { checking = false; }
    }
    document.getElementById('retry').addEventListener('click', reconnect);
    window.addEventListener('online', reconnect);
    setInterval(reconnect, 3000);
    reconnect();
  </script>
</main></body></html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("nidel-shell-") && k !== VERSION)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const sameOrigin = (url) => url.origin === self.location.origin;
// Built files have a content hash in their name, so a cached copy never goes stale.
const isAsset = (url) =>
  sameOrigin(url) &&
  (url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/favicon.svg");

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate") {
    // Pages: the network first; without signal, the saved app shell (the
    // app then shows its own offline state), and as a last resort a notice.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && sameOrigin(url)) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put("/", copy));
          }
          return response;
        })
        .catch(async () => {
          const shell = await caches.match("/", { cacheName: VERSION });
          return (
            shell ||
            new Response(connectionPage, {
              status: 503,
              headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
              },
            })
          );
        }),
    );
    return;
  }
  if (isAsset(url)) {
    event.respondWith(
      caches.match(request, { cacheName: VERSION }).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
  // Everything else (Supabase, photos, reports): straight to the network.
});
