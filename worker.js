/* FanSight · proxy CORS (Cloudflare Worker)
   Va chercher pour l'app les flux RSS des médias, la liste des clubs d'ESPN et le texte des articles,
   puis les renvoie avec l'autorisation CORS. Usage : GET /?url=<adresse encodée>
   - Liste fermée de sites (SITES) : tout le reste est refusé (403).
   - Réservé aux pages de l'app (ORIGINS). localhost (pages de test) n'est accepté que sur les aperçus
     de branche et en local, jamais sur le Worker de production.
   - Toujours en https : une adresse ou une redirection en http est lue en https.
   - Réponse de 3 Mo au plus (MAX_BODY).
   - Cache Cloudflare : flux 5 min, clubs ESPN 24 h, articles 1 h. Rien n'est enregistré.
   - GET /?og=1&url=<article> : ne renvoie que l'image de partage de la page ({"img": adresse ou null}),
     lue dans son en-tête (og:image, twitter:image, image_src, puis "image" des données structurées),
     sans lire plus de 512 Ko. Sert aux actus dont le flux n'a pas d'image (comme dans Carnet).
   - GET /?squad=1&name=<club>&country=<pays en anglais> (ou &team=<id API-Football>) : l'effectif d'un club de
     football chez API-Football, avec la photo de chaque joueur. La clé est le secret API_FOOTBALL_KEY du Worker,
     jamais envoyée à l'app. Offre gratuite : 100 requêtes par jour, d'où le cache de Cloudflare (seules les
     réponses valides) : correspondance nom → club 30 jours, effectif 7 jours. */

const ORIGINS = ['https://yancey15793-sys.github.io'];
// bbc : plus de flux BBC depuis le 21 décembre 2026, mais les articles gardés dans l'archive s'ouvrent encore dans le lecteur
const SITES = ['lequipe.fr', 'bfmtv.com', 'bbci.co.uk', 'bbc.co.uk', 'bbc.com', 'theguardian.com', 'basketusa.com', 'basketsession.com', 'footmercato.net', 'nytimes.com', 'espn.com',
  'onzemondial.com', 'foot01.com', 'sofoot.com', 'feeds.feedburner.com', 'feedproxy.google.com', 'topmercato.com', 'youtube.com'];
const UA = 'Mozilla/5.0 (compatible; FanSight/0.3; lecteur RSS)';
const MAX_URL = 2048;
const MAX_BODY = 3 * 1024 * 1024;
const OG_MAX = 512 * 1024;
// adresse du Worker de production ; les aperçus de branche ont un préfixe (<id>-fansight-pwa.…)
const PROD = /^fansight-pwa\.[a-z0-9-]+\.workers\.dev$/;

const allowedOrigin = (o, host) => ORIGINS.includes(o) || (!PROD.test(host) && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
const toHttps = u => { if (u.protocol === 'http:') u.protocol = 'https:'; return u; };
const allowedHost = h => SITES.some(s => h === s || h.endsWith('.' + s));
// YouTube : seulement les flux publics des chaînes (résumés vidéo officiels), aucune autre page
const allowedUrl = u => allowedHost(u.hostname) && (!/(^|\.)youtube\.com$/.test(u.hostname) || u.pathname === '/feeds/videos.xml');

function ttlFor(u) {
  if (u.hostname === 'site.api.espn.com' && /\/teams$/.test(u.pathname)) return 86400; // liste des clubs
  if (/rss|feed|\.xml$|\/atom/i.test(u.pathname + u.search)) return 300;                // flux
  return 3600;                                                                          // articles
}

function cors(origin, extra = {}) {
  return Object.assign({
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  }, extra);
}
/* image de partage d'une page (même ordre que Carnet) ; adresse relative résolue, http lu en https */
function ogImage(html, base) {
  const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["']/i)
    || html.match(/<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i)
    || html.match(/"image"\s*:\s*"(https?:[^"]+)"/i) || html.match(/"image"\s*:\s*\{[^}]*?"url"\s*:\s*"(https?:[^"]+)"/i);
  if (!m) return null;
  try {
    const u = toHttps(new URL(m[1].replace(/&amp;/g, '&').replace(/\\\//g, '/'), base));
    return u.protocol === 'https:' && !/\.svg$/i.test(u.pathname) ? u.toString() : null;
  } catch (e) { return null; }
}
async function ogReply(res, target, origin) {
  let html = '';
  if (res.ok && res.body) {
    const rd = res.body.getReader(), dec = new TextDecoder();
    try {
      while (html.length < OG_MAX) { const { done, value } = await rd.read(); if (done) break; html += dec.decode(value, { stream: true }); if (/<\/head>/i.test(html)) break; }
    } catch (e) { }
    try { await rd.cancel(); } catch (e) { }
  }
  const img = html ? ogImage(html.slice(0, OG_MAX), target) : null;
  return new Response(JSON.stringify({ img }), { status: 200, headers: cors(origin, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=' + (img ? 86400 : 600), 'X-Content-Type-Options': 'nosniff' }) });
}

/* ---- API-Football (photos des joueurs) ---- */
const AF = 'https://v3.football.api-sports.io';
const AF_TEAM_TTL = 30 * 86400, AF_SQUAD_TTL = 7 * 86400;
const afNorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const afWords = s => afNorm(s).toLowerCase().split(' ').filter(w => w.length > 2 && !['fc', 'afc', 'cf', 'sc', 'club', 'the'].includes(w));
const afKey = path => new Request('https://af-cache.fansight.invalid' + path);
const json = (o, status, origin, ttl) => new Response(JSON.stringify(o), { status, headers: cors(origin, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=' + ttl, 'X-Content-Type-Options': 'nosniff' }) });

// une requête à API-Football ; ses erreurs (quota, offre, clé) arrivent en 200 avec un objet errors
async function afGet(path, key, meta) {
  let r;
  try { r = await fetch(AF + path, { headers: { 'x-apisports-key': key, 'Accept': 'application/json' } }); } catch (e) { throw new Error('API-Football injoignable'); }
  const left = r.headers.get('x-ratelimit-requests-remaining'); if (left != null) meta.left = left;
  let j; try { j = await r.json(); } catch (e) { throw new Error('API-Football : réponse illisible (' + r.status + ')'); }
  const err = j && j.errors && (Array.isArray(j.errors) ? j.errors.join(' ') : Object.values(j.errors).join(' '));
  if (!r.ok || err) throw new Error('API-Football : ' + (err || r.status));
  return Array.isArray(j.response) ? j.response : [];
}
// mis en cache seulement si la réponse est bonne (une erreur de quota ne doit pas rester 7 jours)
async function afCached(path, ttl, make) {
  const c = typeof caches !== 'undefined' ? caches.default : null, k = afKey(path);
  if (c) { const hit = await c.match(k); if (hit) return hit.json(); }
  const v = await make();
  if (c && v) await c.put(k, new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + (v.none ? 86400 : ttl) } }));
  return v;
}
// le club d'API-Football qui correspond au nom et au pays d'ESPN
function afPick(list, name, country) {
  const want = afWords(name), cn = afNorm(country).toLowerCase();
  let best = null, bs = 0;
  for (const it of list) {
    const t = it && it.team; if (!t || t.national) continue;
    if (cn && afNorm(t.country).toLowerCase() !== cn) continue;
    const got = afWords(t.name), common = want.filter(w => got.includes(w)).length;
    const sc = common / Math.max(want.length, got.length, 1) + (afNorm(t.name).toLowerCase() === afNorm(name).toLowerCase() ? 1 : 0);
    if (sc > bs) { bs = sc; best = t; }
  }
  return bs >= 0.34 ? best : null;
}
async function afSquad(qs, env, origin, host) {
  const key = env && env.API_FOOTBALL_KEY;
  // sur un aperçu de branche, les noms des réglages reçus (jamais leurs valeurs) aident à trouver une clé mal rangée
  if (!key) return json(Object.assign({ error: 'Clé API-Football absente du Worker' }, PROD.test(host) ? {} : { names: Object.keys(env || {}) }), 503, origin, 60);
  const meta = {};
  try {
    let id = /^\d{1,7}$/.test(qs.get('team') || '') ? +qs.get('team') : 0, team = null;
    if (!id) {
      const name = afNorm(qs.get('name')).slice(0, 40), country = afNorm(qs.get('country')).slice(0, 30);
      if (name.length < 3) return json({ error: 'Nom de club manquant' }, 400, origin, 60);
      team = await afCached('/team?n=' + encodeURIComponent(name.toLowerCase()) + '&c=' + encodeURIComponent(country.toLowerCase()), AF_TEAM_TTL, async () => {
        let t = afPick(await afGet('/teams?search=' + encodeURIComponent(name), key, meta), name, country);
        // « Paris Saint Germain » introuvable en entier : on cherche son mot le plus long
        if (!t) { const w = afWords(name).sort((a, b) => b.length - a.length)[0]; if (w && w.length >= 4 && w !== name.toLowerCase()) t = afPick(await afGet('/teams?search=' + encodeURIComponent(w), key, meta), name, country); }
        return t ? { id: t.id, name: t.name, logo: t.logo || '' } : { none: true }; // club absent : gardé aussi, pour ne pas user le quota
      });
      if (!team || team.none) return json({ error: 'Club introuvable chez API-Football', name, country }, 404, origin, 3600);
      id = team.id;
    }
    const sq = await afCached('/squad?t=' + id, AF_SQUAD_TTL, async () => {
      const r = (await afGet('/players/squads?team=' + id, key, meta))[0];
      if (!r || !Array.isArray(r.players) || !r.players.length) return null;
      return { team: { id: r.team && r.team.id || id, name: r.team && r.team.name || '', logo: r.team && r.team.logo || '' },
        players: r.players.map(p => ({ id: p.id, name: p.name || '', number: p.number == null ? null : p.number, pos: p.position || '', age: p.age || null, photo: /^https:\/\/media\.api-sports\.io\//.test(p.photo || '') ? p.photo : '' })) };
    });
    if (!sq) return json({ error: 'Effectif vide chez API-Football', team: id }, 404, origin, 3600);
    const out = json(Object.assign({ fetched: new Date().toISOString() }, sq), 200, origin, 86400);
    if (meta.left != null) out.headers.set('X-AF-Remaining', meta.left);
    return out;
  } catch (e) {
    return json({ error: String(e && e.message || e).slice(0, 200) }, 502, origin, 60);
  }
}

const fail = (status, msg, origin) => new Response(msg, { status, headers: cors(origin || 'null', { 'Content-Type': 'text/plain; charset=utf-8' }) });

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    if (!allowedOrigin(origin, new URL(request.url).hostname)) return fail(403, 'Origine non autorisée');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== 'GET') return fail(405, 'Méthode non autorisée', origin);

    const qs = new URL(request.url).searchParams, raw = qs.get('url') || '', og = qs.get('og') === '1';
    if (qs.get('squad') === '1') return afSquad(qs, env, origin, new URL(request.url).hostname);
    if (!raw || raw.length > MAX_URL) return fail(400, 'Paramètre url manquant', origin);
    let target;
    try { target = new URL(raw); } catch (e) { return fail(400, 'Adresse invalide', origin); }
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return fail(400, 'Adresse invalide', origin);
    toHttps(target);
    if (!allowedUrl(target)) return fail(403, 'Site non autorisé', origin);

    const ttl = ttlFor(target);
    let res;
    // redirections suivies à la main (3 au plus) : chacune doit rester dans la liste des sites
    for (let hop = 0; ; hop++) {
      try {
        res = await fetch(target.toString(), {
          headers: { 'User-Agent': UA, 'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, application/json, text/html;q=0.9, */*;q=0.5', 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.7' },
          redirect: 'manual',
          cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': ttl, '404': 60, '500-599': 0 } }
        });
      } catch (e) { return fail(502, 'Source injoignable', origin); }
      const loc = res.status >= 300 && res.status < 400 && res.headers.get('Location');
      if (!loc) break;
      if (hop >= 3) return fail(502, 'Trop de redirections', origin);
      try { target = new URL(loc, target); } catch (e) { return fail(502, 'Redirection invalide', origin); }
      if (target.protocol !== 'https:' && target.protocol !== 'http:') return fail(403, 'Redirection non autorisée', origin);
      toHttps(target);
      if (!allowedUrl(target)) return fail(403, 'Redirection vers un site non autorisé', origin);
    }

    if (og) return ogReply(res, target, origin);
    const h = cors(origin, { 'Cache-Control': 'public, max-age=' + Math.min(ttl, 300), 'X-Content-Type-Options': 'nosniff' });
    const ct = res.headers.get('Content-Type'); if (ct) h['Content-Type'] = ct;
    // plafond de taille : refus si la taille annoncée le dépasse, sinon coupure au-delà en cours de lecture
    if (+res.headers.get('Content-Length') > MAX_BODY) return fail(502, 'Réponse trop lourde', origin);
    let n = 0;
    const body = res.body && res.body.pipeThrough(new TransformStream({
      transform(chunk, ctl) { n += chunk.byteLength; if (n > MAX_BODY) ctl.error(new Error('Réponse trop lourde')); else ctl.enqueue(chunk); }
    }));
    return new Response(body, { status: res.status, headers: h });
  }
};
