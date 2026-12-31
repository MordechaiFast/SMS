const CACHE_NAME = "sms-cache-v12";
const FILES_TO_CACHE = [
  "./index.html",
  "./app.js",
  "./style.css",
  "./manifest.json",
  "./api.js",
  "./keys.js",
  "./planetaryPositions.js",
  "./planetaryData.js",
  "./stars/script.js",
  "./stars/computations.js",
  "./stars/listStars.js",
  "./stars/stars.json",
  "./stars/translations.json",
  "./zmanim/feature.js",
  "./zmanim/computations.js",
  "./zmanim/zmanim.js",
  "./zmanim/temporalHours.js",
  "./icon.png",
  "./icon512.png",
  "./favicon.svg",
  "./favicon.ico",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(FILES_TO_CACHE.map(async (path) => {
      const cacheKey = new URL(path, self.registration.scope);
      const fetchUrl = new URL(cacheKey);
      fetchUrl.searchParams.set("cache-bust", CACHE_NAME);
      const response = await fetch(fetchUrl);
      if (!response.ok) {
        throw new Error(`Unable to cache ${path}: ${response.status}`);
      }
      await cache.put(cacheKey, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames
        .filter((cacheName) => cacheName !== CACHE_NAME)
        .map((cacheName) => caches.delete(cacheName))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (event.request.mode === "navigate") {
    event.respondWith(caches.match("./index.html"));
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    return cached || fetch(event.request);
  })());
});
