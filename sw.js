// Service Worker do "Verificar Autenticidade — Alvará Sanitário".
//
// Objetivo: depois da primeira visita (que precisa de internet), o app continua
// abrindo e verificando QR Codes mesmo em local sem nenhum sinal — a verificação
// em si já era só local (Web Crypto, sem chamar servidor), o que faltava era o
// próprio HTML/ícones conseguirem carregar offline.
//
// Estratégia "stale-while-revalidate": responde na hora com o que já está em
// cache (rápido, funciona offline) e, em paralelo, busca uma versão nova na rede
// pra atualizar o cache — assim uma atualização do site (como essa) chega para
// quem já tinha instalado, sem precisar apagar o app.

const CACHE_NAME = 'verificador-alvara-v2';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Só lida com GET dentro do próprio site — deixa passar direto qualquer
  // outra coisa (ex.: chamadas de terceiros, se algum dia existirem).
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(event.request);

      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            cache.put(event.request, response.clone());
          }
          return response;
        })
        .catch(() => undefined);

      // Offline ou sem cache ainda: espera a rede (que vai falhar rápido se
      // não houver conexão). Com cache: responde na hora, atualiza por trás.
      return cached || (await networkFetch) || cached;
    })
  );
});
