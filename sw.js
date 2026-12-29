/* FanSight · service worker
   - L'app (index.html) : réseau d'abord (2,5 s), puis la copie gardée.
   - ESPN (scores, classements, calendriers) : réseau d'abord (5 s), puis la dernière réponse gardée,
     marquée par l'en-tête x-fs-cache (heure de la réponse, en ms) pour la ligne « mis à jour il y a… ».
   - Logos ESPN, polices et bibliothèques du lecteur : copie gardée d'abord, 400 fichiers au plus.
   - Actus et proxies : pas touchés (l'app a déjà son propre cache).
   - Alertes : chaque message push du Worker (déjà rédigé, en français) devient une notification ; la toucher ouvre
     l'app sur le match, le Grand Prix ou le combat. Safari exige une notification à chaque message reçu : un message illisible en montre une quand même. */
const V = '0.3.5';
const SHELL = 'fs-shell-' + V, ESPN = 'fs-espn-v1', STATIC = 'fs-static-v1';
// seule l'app est indispensable : une icône absente ne doit pas faire échouer l'installation
const EXTRA_FILES = ['manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];
const STATIC_HOSTS = ['a.espncdn.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];
const MAX = { [ESPN]: 150, [STATIC]: 400 };

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.add('./').then(() => Promise.all(EXTRA_FILES.map(f => c.add(f).catch(() => { })))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('fs-shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const wait = ms => new Promise(r => setTimeout(r, ms, null));
const trimming = {};
function trim(name) {
  if (trimming[name]) return; trimming[name] = true;
  setTimeout(async () => {
    try { const c = await caches.open(name); const ks = await c.keys(); const n = ks.length - MAX[name]; for (let i = 0; i < n; i++) await c.delete(ks[i]); }
    finally { trimming[name] = false; }
  }, 4000);
}
async function stamp(res) {
  const h = new Headers(res.headers); h.set('x-fs-at', String(Date.now()));
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: h });
}

/* L'app : réseau d'abord, copie gardée si le réseau tarde plus de 2,5 s ou manque */
function shellNet(req) {
  return fetch(req).then(async r => { if (r.ok) await (await caches.open(SHELL)).put('./', r.clone()); return r; }).catch(() => null);
}
async function shell(net) {
  const r = await Promise.race([net, wait(2500)]);
  if (r && r.ok) return r;
  const hit = await caches.match('./', { cacheName: SHELL });
  if (hit) return hit;
  return r || (await net) || Response.error();
}

/* ESPN : réseau d'abord ; sinon la dernière réponse, marquée x-fs-cache */
function espnNet(req) {
  return fetch(req).then(async r => {
    if (r.ok) { await (await caches.open(ESPN)).put(req, await stamp(r.clone())); trim(ESPN); }
    return r;
  }).catch(() => null);
}
async function espn(req, net) {
  let r = await Promise.race([net, wait(5000)]);
  if (r && r.ok) return r;
  const hit = await caches.match(req, { cacheName: ESPN, ignoreVary: true });
  if (hit) {
    const h = new Headers(hit.headers); h.set('x-fs-cache', hit.headers.get('x-fs-at') || '0');
    return new Response(await hit.blob(), { status: 200, statusText: 'OK', headers: h });
  }
  return r || (await net) || Response.error();
}

/* Logos, polices, bibliothèques : copie gardée d'abord. On les recharge en mode CORS
   (ces serveurs l'autorisent) pour ne pas garder de réponses opaques. */
async function stat(e) {
  const req = e.request;
  const hit = await caches.match(req.url, { cacheName: STATIC, ignoreVary: true });
  if (hit) return hit;
  try {
    const r = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(STATIC).then(c => c.put(req.url, copy)).then(() => trim(STATIC)).catch(() => { })); return r; }
  } catch (err) { }
  return fetch(req);
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.searchParams.has('fs-check')) return; // vérification de nouvelle version : toujours le réseau
  if (req.mode === 'navigate' && u.origin === location.origin) { const net = shellNet(req); e.waitUntil(net); e.respondWith(shell(net)); return; }
  if (u.origin === location.origin) { e.respondWith(caches.match(req, { ignoreSearch: true }).then(h => h || fetch(req))); return; }
  if (u.searchParams.has('fs-idx')) return; // « Ce jour-là » : des saisons passées, lues une fois et rangées par l'app ; pas de copie ici
  if (u.hostname === 'site.api.espn.com' && !/\/news\b/.test(u.pathname)) { const net = espnNet(req); e.waitUntil(net); e.respondWith(espn(req, net)); return; }
  if (STATIC_HOSTS.includes(u.hostname)) { e.respondWith(stat(e)); return; }
});

self.addEventListener('push', e => {
  let m = {}; try { m = e.data ? e.data.json() : {}; } catch (err) { }
  const t = typeof m.t === 'string' && m.t ? m.t.slice(0, 120) : 'FanSight';
  const b = typeof m.b === 'string' ? m.b.slice(0, 240) : '';
  // un match (m), un Grand Prix (gp), un match de tennis (tn), un gala ou un combat de l'UFC (mmev, mmb) : les liens du Worker
  const u = typeof m.u === 'string' && /^\.\/(\?(m|gp|tn|mmev|mmb)=[\w.-]+)?$/.test(m.u) ? m.u : './';
  e.waitUntil(self.registration.showNotification(t, { body: b, icon: 'icon-192.png', badge: 'icon-192.png', tag: m.u && m.u !== './' ? m.u + '|' + t : undefined, data: { u } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const u = (e.notification.data && e.notification.data.u) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => new URL(x.url).origin === location.origin);
    if (c) { c.postMessage({ fs: 'open', u }); return c.focus(); }
    return self.clients.openWindow(u);
  }));
});
