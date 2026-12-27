/* Masm3 v2 service worker: precache shell, delete old caches, network-first for HTML/code */
const V = 'masm3v2-r4';
const SHELL = [
  './',
  'index.html',
  'css/app.css?v=2.4',
  'js/app.js?v=2.4',
  'manifest.json',
  'data/chapters.json',
  'data/terms.json',
  'data/abbreviations.json',
  'data/diagrams.json',
  'data/notes.json',
  'assets/icons/logo.svg',
  'assets/icons/icon-192.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  const isNavOrCode = r.mode === 'navigate' || /\.(html|css|js)(\?|$)/.test(r.url);
  if (isNavOrCode) {
    e.respondWith(
      fetch(r).then(res => {
        if (res.ok && res.status === 200) {
          const cp = res.clone();
          caches.open(V).then(c => c.put(r, cp));
        }
        return res;
      }).catch(() => caches.match(r).then(hit => hit || (r.mode === 'navigate' ? caches.match('index.html') : Response.error())))
    );
    return;
  }
  e.respondWith(
    caches.match(r, { ignoreSearch: true }).then(hit => {
      const net = fetch(r).then(res => {
        if (res.ok && res.status === 200) {
          const cp = res.clone();
          caches.open(V).then(c => c.put(r, cp));
        }
        return res;
      });
      if (hit) { net.catch(() => {}); return hit; }
      return net.catch(() => Response.error());
    })
  );
});
