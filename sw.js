// code: network pehle (nayi update foran). Bari files: cache se foran, peeche se taaza.
const CODE = 'shr-v31', DATA = 'shr-data';
const DATA_PATH = /\/(assets|audio|sky|ui|lib)\//;
// game ka code aur libraries install par hi mehfooz karo, taake internet ke baghair bhi khule
const precache = () => fetch('files.json', { cache:'no-cache' }).then(r => r.json()).then(list => Promise.all(list
  .filter(u => !/^(assets|audio|sky|ui)\//.test(u))
  .map(u => fetch(u, { cache:'no-cache' }).then(res => res.status === 200 && caches.open(u.startsWith('lib/') ? DATA : CODE).then(c => c.put(u, res))))));
self.addEventListener('install', e => e.waitUntil(precache().catch(() => {}).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CODE && n !== DATA).map(n => caches.delete(n)))).then(() => clients.claim())));
const get = (e, name) => fetch(e.request).then(res => {
  if (res.status === 200) { const copy = res.clone(); e.waitUntil(caches.open(name).then(c => c.put(e.request, copy))); }
  return res;
});
self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || r.headers.has('range') || url.origin !== location.origin) return;
  if (DATA_PATH.test(url.pathname)) {
    e.respondWith(caches.open(DATA).then(c => c.match(r)).then(hit => {
      const net = get(e, DATA);
      if (!hit) return net;
      e.waitUntil(net.catch(() => {}));
      return hit;
    }));
  } else e.respondWith(get(e, CODE).catch(() => caches.match(r, { ignoreSearch:true }).then(x => x || Response.error())));
});
