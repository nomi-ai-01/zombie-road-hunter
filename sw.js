// code: network pehle (nayi update foran). Bari files: cache se foran, peeche se taaza.
const CODE = 'shr-v25', DATA = 'shr-data';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CODE && n !== DATA).map(n => caches.delete(n)))).then(() => clients.claim())));
const get = (e, name) => fetch(e.request).then(res => {
  if (res.status === 200) { const copy = res.clone(); e.waitUntil(caches.open(name).then(c => c.put(e.request, copy))); }
  return res;
});
self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || r.headers.has('range') || url.origin !== location.origin) return;
  if (/\/(assets|audio|sky|ui|lib)\//.test(url.pathname)) {
    e.respondWith(caches.open(DATA).then(c => c.match(r)).then(hit => {
      const net = get(e, DATA);
      if (!hit) return net;
      e.waitUntil(net.catch(() => {}));
      return hit;
    }));
  } else e.respondWith(get(e, CODE).catch(() => caches.match(r, { ignoreSearch:true }).then(x => x || Response.error())));
});
