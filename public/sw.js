const CACHE_NAME = "rp-app-shell-v2";

// Solo assets estáticos e inmutables (hasheados por build o generados por
// código): nunca HTML de páginas ni datos. Así la rutina/turnos del alumno
// siempre se ven actualizados, y un service worker viejo no puede mostrar
// contenido desactualizado en la única parte que importa.
const STATIC_CACHE_PATTERNS = [
  /^\/_next\/static\//,
  /^\/icons\//,
  /^\/icon(\.[\w]+)?$/,
  /^\/apple-icon(\.[\w]+)?$/,
  /^\/favicon\.ico$/,
];

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.mode === "navigate") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!STATIC_CACHE_PATTERNS.some((pattern) => pattern.test(url.pathname))) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    }),
  );
});
