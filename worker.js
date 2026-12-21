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
     sans lire plus de 512 Ko. Sert aux actus dont le flux n'a pas d'image (comme dans Carnet). */

const ORIGINS = ['https://yancey15793-sys.github.io'];
// bbc : plus de flux BBC depuis le 21 décembre 2026, mais les articles gardés dans l'archive s'ouvrent encore dans le lecteur
const SITES = ['lequipe.fr', 'bfmtv.com', 'bbci.co.uk', 'bbc.co.uk', 'bbc.com', 'theguardian.com', 'basketusa.com', 'basketsession.com', 'footmercato.net', 'nytimes.com', 'espn.com',
  'onzemondial.com', 'foot01.com', 'sofoot.com', 'feeds.feedburner.com', 'feedproxy.google.com', 'topmercato.com'];
const UA = 'Mozilla/5.0 (compatible; FanSight/0.3; lecteur RSS)';
const MAX_URL = 2048;
const MAX_BODY = 3 * 1024 * 1024;
const OG_MAX = 512 * 1024;
// adresse du Worker de production ; les aperçus de branche ont un préfixe (<id>-fansight-pwa.…)
const PROD = /^fansight-pwa\.[a-z0-9-]+\.workers\.dev$/;

const allowedOrigin = (o, host) => ORIGINS.includes(o) || (!PROD.test(host) && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
const toHttps = u => { if (u.protocol === 'http:') u.protocol = 'https:'; return u; };
const allowedHost = h => SITES.some(s => h === s || h.endsWith('.' + s));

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

const fail = (status, msg, origin) => new Response(msg, { status, headers: cors(origin || 'null', { 'Content-Type': 'text/plain; charset=utf-8' }) });

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    if (!allowedOrigin(origin, new URL(request.url).hostname)) return fail(403, 'Origine non autorisée');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== 'GET') return fail(405, 'Méthode non autorisée', origin);

    const qs = new URL(request.url).searchParams, raw = qs.get('url') || '', og = qs.get('og') === '1';
    if (!raw || raw.length > MAX_URL) return fail(400, 'Paramètre url manquant', origin);
    let target;
    try { target = new URL(raw); } catch (e) { return fail(400, 'Adresse invalide', origin); }
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return fail(400, 'Adresse invalide', origin);
    toHttps(target);
    if (!allowedHost(target.hostname)) return fail(403, 'Site non autorisé', origin);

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
      if (!allowedHost(target.hostname)) return fail(403, 'Redirection vers un site non autorisé', origin);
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
