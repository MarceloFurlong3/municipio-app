const CACHE = 'municipio-app-v10';
const ASSETS = ['/', '/index.html', '/shared.js', '/views/solicitudes.js', '/views/deposito.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.url.includes('script.google.com')) return;
  // Las respuestas de /api llevan datos con clave: nunca se guardan en el caché
  if (new URL(e.request.url).pathname.startsWith('/api/')) return;
  // Network first — siempre intenta la red, cae al caché solo si no hay conexión
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
