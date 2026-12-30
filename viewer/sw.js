/* Service worker do Cimaps: guarda o app (HTML/CSS/JS/ícones) para ele abrir mesmo
 * quando o jogo está fechado (o atalho aponta para o servidor do mod, que só existe com o jogo aberto).
 * Rede primeiro, cópia guardada se a rede falhar. /mod/ nunca vem do cache:
 * assim o app sabe quando o jogo está (ou não) conectado. Os mapas ficam no IndexedDB, não aqui. */
const CACHE = 'moderncsl-app-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/mod/')) return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); }
      return r;
    }).catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error())))
  );
});
