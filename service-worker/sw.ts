export {};

declare const self: ServiceWorkerGlobalScope;

const CACHE_VERSION = "khru-v2";
const APP_SHELL = ["/", "/index.html", "/favicon.svg", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // Network-first for HTML navigations so deployments update promptly.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          void caches
            .open(CACHE_VERSION)
            .then((cache) => cache.put(request, clone));
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return (
            cached ?? (await caches.match("/index.html")) ?? Response.error()
          );
        }),
    );
    return;
  }

  // Cache-first for same-origin static/audio assets and Google Fonts.
  const isCacheableOrigin =
    url.origin === self.location.origin ||
    url.origin === "https://fonts.googleapis.com" ||
    url.origin === "https://fonts.gstatic.com";

  if (!isCacheableOrigin) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }

      return fetch(request).then((response) => {
        if (response.ok || response.type === "opaque") {
          const clone = response.clone();
          void caches
            .open(CACHE_VERSION)
            .then((cache) => cache.put(request, clone));
        }
        return response;
      });
    }),
  );
});
