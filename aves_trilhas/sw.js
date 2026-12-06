/* ════════════════════════════════════════
   SERVICE WORKER — Aves & Trilhas
   Permite funcionamento 100% offline
════════════════════════════════════════ */

const CACHE_NAME  = 'aves-trilhas-v1';
const CACHE_STATIC = [
  './',
  './index.html',
  './src/data/aves.js',
  './src/data/trilhas.js',
  './src/data/sons.js',
  './src/data/perfis-som.js',
  './src/modules/ui.js',
  './src/modules/som.js',
  './src/modules/fotos.js',
  './src/modules/aves.js',
  './src/modules/trilhas.js',
  './src/modules/quiz.js',
  './src/modules/camera.js',
  './src/modules/registros.js',
  './src/modules/mapa.js',
  './src/modules/notif.js',
  './src/modules/detector.js',
  './src/styles/base.css',
  './src/styles/variables.css',
];

/* ── Instalar: pré-cacheiar arquivos essenciais ── */
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // addAll falha se um arquivo der erro — usar Promise.allSettled
      return Promise.allSettled(
        CACHE_STATIC.map(url =>
          cache.add(url).catch(err => {
            console.warn('[SW] Não foi possível cachear:', url, err);
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

/* ── Ativar: limpar caches antigos ── */
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

/* ── Fetch: Cache-first para assets locais, Network-first para externos ── */
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Ignorar requests que não são GET
  if (event.request.method !== 'GET') return;

  // Recursos externos (Leaflet, VLibras, Wikimedia) — Network-first com fallback
  const isExternal = url.origin !== self.location.origin;

  if (isExternal) {
    event.respondWith(
      fetch(event.request)
        .then(resp => {
          // Cachear respostas externas bem-sucedidas (ex: tiles do mapa)
          if (resp.ok) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return resp;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Recursos locais — Cache-first
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;

      return fetch(event.request).then(resp => {
        if (resp.ok) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return resp;
      }).catch(() => {
        // Fallback para index.html em caso de navegação
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('Offline — recurso não disponível', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      });
    })
  );
});
