// BorrApp — service worker
// Cachea el "app shell" (HTML/CSS/JS/librería) para que la app abra sin conexión.
// Los datos (viajes, gastos) NUNCA pasan por acá: viven en localStorage, en el
// contexto de la página. Este archivo solo resuelve la carga offline de la interfaz.

// IMPORTANTE: subí esta versión cada vez que cambies index.html/styles.css/app.js
// y hagas un deploy. Si no la subís, los usuarios van a seguir viendo la versión
// vieja cacheada aunque el archivo en el servidor haya cambiado.
const CACHE_VERSION = "borrapp-shell-v2";

const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./xlsx.full.min.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-512-maskable.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Solo manejamos GET; todo lo demás (si algún día hay red) pasa directo.
  if (request.method !== "GET") return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      return fetch(request)
        .then((response) => {
          // Cachea copias nuevas de mismo-origen a medida que se piden,
          // para que la próxima carga offline también las tenga.
          if (response.ok && new URL(request.url).origin === self.location.origin) {
            const clone = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => {
          // Sin red y sin cache: si es una navegación (abrir la app), devolvé
          // el shell como último recurso en vez de una pantalla de error.
          if (request.mode === "navigate") {
            return caches.match("./index.html");
          }
          return Response.error();
        });
    }),
  );
});
