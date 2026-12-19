const CACHE = "clock-timer-v2-2-3";

const FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-180.png"
];

// Fetch every file past the browser's HTTP cache. GitHub Pages lets browsers keep files for 10 minutes,
// and cache.addAll() would otherwise store a stale copy and the new version would never appear.
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.all(FILES.map(file =>
        fetch(new Request(file, { cache: "reload" })).then(response => {
          if (!response.ok) throw new Error(file + " " + response.status);
          return cache.put(file, response);
        })
      )))
      .then(() => self.skipWaiting())
  );
});

// Delete every cache except the current version, so old versions never stay behind.
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key !== CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// Page loads: network first (always the newest HTML), falling back to the cache when offline or slow.
async function loadPage() {
  const cache = await caches.open(CACHE);
  try {
    const response = await Promise.race([
      fetch("./index.html", { cache: "no-cache" }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000))
    ]);
    if (response && response.ok) {
      await cache.put("./index.html", response.clone());
      return response;
    }
  } catch (error) {}
  return (await cache.match("./index.html")) || Response.error();
}

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  if (event.request.mode === "navigate") {
    event.respondWith(loadPage());
    return;
  }

  // Everything else (manifest, icons): cache first.
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(cached => {
      if (cached) return cached;

      return fetch(event.request)
        .then(response => {
          if (!response || !response.ok) return response;

          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(event.request, copy));
          return response;
        })
        .catch(() => Response.error());
    })
  );
});
