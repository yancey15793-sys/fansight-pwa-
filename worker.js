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
   - /push/key (GET), /push/sub, /push/del, /push/test (POST, JSON) : les alertes, gardées et envoyées par le Durable
     Object Alerts (voir « Alertes » plus bas).
   - GET /?squad=1&name=<club>&country=<pays en anglais> (ou &team=<id API-Football>) : l'effectif d'un club de
     football chez API-Football, avec la photo de chaque joueur. La clé est le secret API_FOOTBALL_KEY du Worker,
     jamais envoyée à l'app. Offre gratuite : 100 requêtes par jour, d'où le cache de Cloudflare (seules les
     réponses valides) : correspondance nom → club 30 jours, effectif 7 jours.
   - GET /?afm=1&d=<AAAA-MM-JJ>&k=<coup d'envoi, secondes>&h=<club qui reçoit>&a=<club qui se déplace> : l'xG, les tirs
     dans et hors de la surface et les notes des joueurs d'un match chez API-Football, pour le centre de match. Gardés
     dans le Durable Object (voir « Centre de match » plus bas).
   - GET /cal/<code>.ics : le calendrier des suivis en iCalendar, pour l'abonnement du téléphone, sans Origin ;
     POST /cal/set et /cal/del : l'app y range ou y coupe la liste de ses suivis (voir « Calendrier » plus bas).
   - POST /xfer/put, /xfer/get et /xfer/del : la copie des réglages vers un autre appareil par un code court ; un texte
     chiffré par l'app, gardé dix minutes (voir « Copie vers un autre appareil » plus bas). */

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
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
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

/* API-Football pour le centre de match (demande n° 58) : xG, tirs dans et hors de la surface, notes et chiffres des joueurs.
   L'app envoie la date, l'heure du coup d'envoi et les noms ESPN des deux clubs ; le Worker trouve le match chez API-Football
   (même coup d'envoi à 20 min près, un des deux noms qui se ressemble), lit ses statistiques et ses joueurs, et garde le tout
   dans le Durable Object (SQLite) : un match fini n'est plus jamais redemandé, et garde son xG et ses notes après la fenêtre
   de dates de l'offre gratuite (hier à demain). En direct, au plus une lecture toutes les 10 minutes par match. */
const AFM_FIN = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO']);
const AFM_LIVE = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'SUSP', 'INT', 'LIVE']);
const afmK = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\b(fc|cf|sc|ac|afc|ssc|as|us|rc|cd|ud|sd|fk|sk|bk|if|club|de|del|la|le|of|and|the|calcio|football|futbol|hove|albion|athletic|town|city|united)\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim();
// deux noms se ressemblent : un mot de 4 lettres au moins en commun, ou le début de l'un dans l'autre (« olympiakos » et « olympiacos »)
function afmSame(a, b) {
  const x = afmK(a).split(' ').filter(w => w.length >= 4), y = afmK(b).split(' ').filter(w => w.length >= 4);
  return x.some(w => y.some(v => v === w || (w.length >= 6 && v.length >= 6 && w.slice(0, 6) === v.slice(0, 6))));
}
function afmPick(list, kick, home, away) {
  const near = (list || []).filter(f => f && f.fixture && Math.abs((+f.fixture.timestamp || 0) - kick) <= 20 * 60);
  const both = near.filter(f => afmSame(f.teams.home.name, home) && afmSame(f.teams.away.name, away));
  if (both.length === 1) return both[0];
  const one = near.filter(f => afmSame(f.teams.home.name, home) || afmSame(f.teams.away.name, away));
  return one.length === 1 ? one[0] : null;
}
const afmN = v => { if (v == null || v === '') return null; const n = parseFloat(String(v).replace('%', '')); return isFinite(n) ? n : null; };
function afmShape(fx, stats, players) {
  const hid = fx.teams.home.id, side = id => id === hid ? 'h' : 'a';
  const out = { ok: true, fx: fx.fixture.id, fin: AFM_FIN.has(fx.fixture.status && fx.fixture.status.short), xg: [null, null], st: { h: {}, a: {} }, pl: null };
  (stats || []).forEach(t => { const s = side(t.team && t.team.id); const m = {}; (t.statistics || []).forEach(x => { m[x.type] = x.value; });
    const xg = afmN(m.expected_goals); if (xg != null) out.xg[s === 'h' ? 0 : 1] = xg;
    out.st[s] = { sib: afmN(m['Shots insidebox']), sob: afmN(m['Shots outsidebox']) }; });
  if (out.xg[0] == null || out.xg[1] == null) out.xg = null;
  if (out.st.h.sib == null && out.st.a.sib == null) out.st = null;
  const pl = { h: [], a: [] };
  (players || []).forEach(t => { const s = side(t.team && t.team.id);
    (t.players || []).forEach(p => { const x = (p.statistics || [])[0] || {}; const gm = x.games || {}; const min = +gm.minutes || 0;
      if (!min) return; // remplaçant pas entré : rien à montrer
      const r = afmN(gm.rating);
      const ph = p.player && typeof p.player.photo === 'string' && /^https:\/\/media\.api-sports\.io\/football\/players\/\d+\.png$/.test(p.player.photo) ? p.player.photo : '';
      pl[s].push({ n: String((p.player && p.player.name) || ''), num: gm.number != null ? +gm.number : null, pos: gm.position || '', min, sub: !!gm.substitute, cap: gm.captain === true, r: r && r > 0 ? r : null, ph,
        g: +((x.goals || {}).total) || 0, as: +((x.goals || {}).assists) || 0, sv: +((x.goals || {}).saves) || 0, sh: +((x.shots || {}).total) || 0, kp: +((x.passes || {}).key) || 0,
        drs: +((x.dribbles || {}).success) || 0, dw: +((x.duels || {}).won) || 0, tk: +((x.tackles || {}).total) || 0, int: +((x.tackles || {}).interceptions) || 0 }); }); });
  if (pl.h.length || pl.a.length) out.pl = pl;
  if (!out.xg && !out.st && !out.pl) return { ok: false, why: 'pas couvert' };
  return out;
}
// une fixture allégée de la liste du jour : seulement ce qui sert à la retrouver
const afmSlim = f => ({ fixture: { id: f.fixture.id, timestamp: f.fixture.timestamp, status: { short: f.fixture.status && f.fixture.status.short } }, teams: { home: { id: f.teams.home.id, name: f.teams.home.name }, away: { id: f.teams.away.id, name: f.teams.away.name } } });
const AFM = { LIVE: 10 * 60e3, PLAYERS: 30 * 60e3, DAY_LIVE: 20 * 60e3, DAY_IDLE: 3 * 3600e3, MISS: 6 * 3600e3, OK: 30 * 60e3, END: 3 * 3600e3, PER_DAY: 90, PER_MIN: 8 };
async function afmRoute(qs, env, origin) {
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (!env || !env.ALERTS) return new Response(JSON.stringify({ ok: false, why: 'indisponible' }), { status: 503, headers: cors(origin, h) });
  const p = new URLSearchParams(); ['d', 'k', 'h', 'a'].forEach(k => p.set(k, String(qs.get(k) || '').slice(0, 80)));
  const r = await env.ALERTS.get(env.ALERTS.idFromName('main')).fetch('https://alertes.invalid/afm?' + p);
  return new Response(r.body, { status: r.status, headers: cors(origin, h) });
}

/* ---- Alertes (notifications web) ----
   L'app envoie à /push/sub son abonnement push (adresse anonyme du service d'Apple, de Google ou de Mozilla), ses clubs,
   ses matchs à cloche, ses choix d'alertes, son fuseau et ses réglages sans spoiler. Un seul Durable Object (« main »,
   stockage SQLite) garde tout cela et se réveille tout seul : toutes les 20 s pendant un match suivi (de 20 min avant
   le coup d'envoi à la fin), toutes les 30 min sinon. À chaque réveil il lit le résumé ESPN de chaque match en cours,
   compare avec ce qu'il a déjà envoyé et pousse les nouveaux événements, chiffrés (RFC 8291) et signés (VAPID, RFC 8292).
   La paire de clés VAPID est créée par le Durable Object lui-même et ne quitte pas son stockage : aucun secret à poser.
   Offre gratuite de Cloudflare : 50 requêtes sortantes par réveil (d'où le budget et la file d'attente). */
const AL_ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
const AL = { FAST: 20e3, IDLE: 30 * 60e3, FX_TTL: 6 * 3600e3, BEFORE: 20 * 60e3, AFTER: 5 * 3600e3, BUDGET: 45, FX_MAX: 12, MAX_SUBS: 300, MAX_BODY: 24 * 1024 };
const AL_SPORTS = ['soccer', 'basketball', 'football', 'hockey', 'baseball', 'rugby'];
const AL_PUSH_HOST = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const AL_TYPES = ['kick', 'goal', 'red', 'close', 'end', 'ply', 'week', 'night'];
const b64u = buf => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => { const t = atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4)); const o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o; };
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const utf8 = s => new TextEncoder().encode(s);
const isStr = (v, re, max = 200) => typeof v === 'string' && v.length <= max && (!re || re.test(v));

/* chiffrement d'un message push (aes128gcm, RFC 8291) pour l'abonnement {endpoint, keys: {p256dh, auth}} */
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}
async function pushEncrypt(sub, text, salt = crypto.getRandomValues(new Uint8Array(16)), eph = null) {
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const kp = eph || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, kp.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, cat(utf8('WebPush: info\0'), ua, as), 32);
  const cek = await hkdf(salt, ikm, utf8('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(salt, ikm, utf8('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(utf8(text), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // taille d'enregistrement : 4096
  return cat(salt, rs, new Uint8Array([as.length]), as, ct);
}
/* en-tête VAPID : jeton ES256 pour l'origine du service push, valable 1 h (refait toutes les 30 min) */
async function vapidAuth(endpoint, vapid, now = Date.now()) {
  const aud = new URL(endpoint).origin;
  const head = b64u(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(utf8(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 3600, sub: 'https://yancey15793-sys.github.io/fansight-pwa-/' })));
  const key = await crypto.subtle.importKey('jwk', vapid.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(head + '.' + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${vapid.pub}`;
}
async function vapidMake() {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey); delete jwk.key_ops; delete jwk.ext;
  return { pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)), jwk };
}

/* ---- Rugby (n° 11 de la liste du 29 décembre 2026) ----
   ESPN (sports/rugby/{numéro}) : le calendrier d'une équipe n'y répond pas (erreur 500). Les matchs viennent donc du tableau des scores de
   chaque compétition, mois par mois (d'après les jours de match que donne ESPN ; le relevé d'un mois perd son dernier jour, demandé à part),
   gardé 6 h et partagé entre les abonnés, les alertes et le calendrier. Un club joue le Top 14 et la Champions Cup, une sélection le Tournoi
   des Six Nations et la Coupe du monde. Six clubs ont deux numéros chez ESPN : le second ne porte que des doublons, écartés ici.
   Les noms sont ceux de l'app (RU_T d'index.html, vérifiés par tests/static.mjs). */
const RUG = { TTL: 6 * 3600e3, FAIL: 15 * 60e3, CLUB: ['270559', '271937'], NAT: ['180659', '164205'] };
const RUG_TWIN = { 126831: '143737', 289546: '25922', 289545: '289337', 289360: '25920', 289852: '143736', 289553: '270567' };
const RUG_NM = {
  1: 'Angleterre', 2: 'Écosse', 3: 'Irlande', 4: 'Pays de Galles', 5: 'Afrique du Sud', 6: 'Australie', 8: 'Nouvelle-Zélande', 9: 'France', 10: 'Argentine', 11: 'États-Unis', 12: 'Roumanie', 14: 'Fidji', 15: 'Samoa', 16: 'Tonga',
  20: 'Italie', 23: 'Japon', 25: 'Canada', 27: 'Portugal', 29: 'Uruguay', 81: 'Géorgie', 25898: 'Bath', 25899: 'Bristol', 25900: 'Gloucester', 25901: 'Harlequins', 25903: 'Leicester', 25907: 'Northampton', 25908: 'Sale',
  25909: 'Saracens', 25912: 'Bayonne', 25916: 'Castres', 25917: 'Clermont', 25918: 'Montpellier', 25920: 'Perpignan', 25921: 'Stade Français', 25922: 'Toulouse', 25923: 'Connacht', 25924: 'Leinster', 25925: 'Munster',
  25952: 'Glasgow', 25953: 'Bulls', 25958: 'Lions', 25962: 'Stormers', 25965: 'Cardiff', 25986: 'Toulon', 99855: 'Racing 92', 116227: 'Exeter', 119318: 'La Rochelle', 143736: 'Lyon', 143737: 'Bordeaux-Bègles', 270567: 'Pau',
  289211: 'Espagne', 289243: 'Chili', 289268: 'Hong Kong', 289337: 'Vannes', 289356: 'Zimbabwe'
};
const RUG_PT = { 1: 5, 2: 2, 3: 3, 4: 3 }; // essai, transformation, pénalité, drop
const rugId = v => RUG_TWIN[v] || String(v || '');
const rugLast = ym => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(4), 0)); return d.toISOString().slice(0, 10).replace(/-/g, ''); };
const rugDays = j => { const c = j && ((j.leagues || [])[0] || {}).calendar; return Array.isArray(c) ? [...new Set(c.filter(x => typeof x === 'string').map(x => x.slice(0, 10).replace(/-/g, '')).filter(x => /^\d{8}$/.test(x)))].sort() : null; };
// les mois à lire entre deux dates, et ce qu'on demande pour chacun
const rugMonths = (days, a, b) => { const lo = alYmd(a), hi = alYmd(b); return [...new Set(days.filter(d => d >= lo && d <= hi).map(d => d.slice(0, 6)))]; };
const rugAsk = (ym, days) => { const l = rugLast(ym); return [`${ym}&limit=300`].concat(days.includes(l) ? [`${l}&limit=100`] : []); };
// les matchs d'un relevé, sans les doublons, dans la forme du calendrier (h : le club qui reçoit)
function rugShape(js, lg) {
  const seen = new Set(), gs = [];
  js.forEach(j => ((j && j.events) || []).forEach(e => {
    const c = (e.competitions || [])[0] || {}, cs = c.competitors || [], id = String(e.id || ''); if (!/^\d{1,12}$/.test(id) || seen.has(id)) return; seen.add(id);
    const side = h => { const x = cs.find(q => q.homeAway === h) || {}, t = x.team || {}, i = rugId(t.id || x.id); return { n: RUG_NM[i] || t.displayName || t.name || '', id: i, tw: !!RUG_TWIN[t.id || x.id] }; };
    const H = side('home'), A = side('away'), at = String(e.date || c.date || ''), tv = c.timeValid !== false && !(lg !== '164205' && /T00:00(:00)?Z$/.test(at)); // une heure pas fixée est écrite « minuit »
    const g = { u: 'espn-' + id, id, sp: 'rugby', lg, ln: '', d: Date.parse(at) || 0, tv, st: calStat({ status: e.status || c.status }), h: { n: H.n, id: H.id }, a: { n: A.n, id: A.id }, v: calVen(c.venue), wk: 0, po: 0, tw: H.tw || A.tw };
    if (g.d && g.h.n && g.a.n) gs.push(g);
  }));
  const k = g => [g.h.id, g.a.id].sort().join('-');
  return gs.filter(g => !g.tw || !gs.some(x => x !== g && !x.tw && k(x) === k(g) && Math.abs(x.d - g.d) < 4 * 86400e3)).map(({ tw, ...g }) => g);
}
/* les actions du résumé : l'essai (avec le score après sa transformation) et le carton rouge. Un essai de pénalité n'est pas dans la liste
   d'ESPN : si le compte ne retombe pas sur le score, les essais partent sans score, comme les buts en football. */
function rugEv(g, c) {
  let h = 0, a = 0, last = null;
  for (const d of c.details || []) {
    const ty = String((d.type && d.type.id) || ''), team = rugId(d.team && d.team.id), p = RUG_PT[ty] || 0; if (team !== g.H.id && team !== g.A.id) continue;
    if (team === g.H.id) h += p; else a += p;
    const w = (((d.participants || [])[0] || {}).athlete) || {}, who = w.displayName || '', dv = (d.clock && d.clock.displayValue) || '', e = { who, wid: String(w.id || ''), min: alMin(dv), team, h, a }, key = [team, dv, who].join('|');
    if (ty === '2' && last && last.team === team) { last.h = h; last.a = a; }
    if (p) last = null;
    if (ty === '1') g.ev.push(last = Object.assign({ k: 'goal', key: 'g|' + key }, e));
    else if (ty === '6') g.ev.push(Object.assign({ k: 'red', key: 'r|' + key }, e));
  }
  if (g.st !== 'pre' && (String(h) !== g.H.s || String(a) !== g.A.s)) g.ev.forEach(x => { x.noScore = true; });
}

/* ---- lecture d'un résumé ESPN : état, équipes, score et événements du match ---- */
const alGoal = (x, as) => { x.as = as.filter(p => p.id).map(p => ({ id: String(p.id), n: p.displayName || '' })); return x.as.length ? [x, Object.assign({}, x, { k: 'ast', key: x.key + '|' + x.as.map(p => p.n).join(','), gk: x.key })] : [x]; }; // le but, puis ses passeurs (à part : ESPN les ajoute parfois après coup)
const alMin = c => String(c || '').replace(/'/g, '').replace(/^(\d+)\s*\+\s*(\d+)$/, '$1e+$2').replace(/^(\d+)$/, '$1e');
function alGame(j, sp, lg) {
  const c = j && j.header && (j.header.competitions || [])[0]; if (!c) return null;
  const ru = sp === 'rugby';
  const tm = x => { const id = String(x.team && x.team.id || x.id || ''), o = { id, n: (x.team && (x.team.shortDisplayName || x.team.name || x.team.displayName)) || '', f: (x.team && x.team.displayName) || '', s: x.score == null ? '' : String(x.score) };
    if (ru) { o.id = rugId(id); if (RUG_NM[o.id]) o.n = o.f = RUG_NM[o.id]; } return o; };
  const H = (c.competitors || []).find(x => x.homeAway === 'home'), A = (c.competitors || []).find(x => x.homeAway === 'away'); if (!H || !A) return null;
  const st = (c.status && c.status.type) || {};
  const g = { id: String(c.id || j.header.id || ''), sp, lg, soc: sp === 'soccer', eu: sp === 'soccer' || ru, d: ru && j.header.timeValid === false ? 0 : Date.parse(c.date) || 0, st: st.state || 'pre', off: /POSTPONED|CANCELED|CANCELLED|SUSPENDED|ABANDONED/.test(st.name || ''),
    H: tm(H), A: tm(A), ln: (j.header.league && j.header.league.name) || '', ev: [], box: (j.boxscore && j.boxscore.players) || [],
    per: +(c.status && c.status.period) || 0, clk: String((c.status && c.status.displayClock) || '') }; // la période et l'horloge, pour la fin serrée
  if (g.soc) {
    let h = 0, a = 0; // un but contre son camp : ESPN donne l'équipe qui en profite (19 matchs vérifiés le 29 décembre 2026)
    for (const e of j.keyEvents || []) {
      const ty = (e.type && e.type.text) || '', pt = (e.participants || []).map(p => (p && p.athlete) || {}), who = (pt[0] || {}).displayName || '', wid = String((pt[0] || {}).id || ''), team = String((e.team && e.team.id) || ''), min = alMin(e.clock && e.clock.displayValue);
      const key = [team, (e.clock && e.clock.displayValue) || '', who].join('|');
      if (e.scoringPlay && !/shootout/i.test(ty)) { const og = /own goal/i.test(ty); if (team === g.H.id) h++; else a++; g.ev.push(...alGoal({ k: 'goal', key: 'g|' + key, who, wid, min, pen: /penalty/i.test(ty), og, h, a, team }, og ? [] : pt.slice(1, 2))); }
      else if (/red card/i.test(ty)) g.ev.push({ k: 'red', key: 'r|' + key, who, wid, min, team, h, a });
    }
    // contrôle : si le décompte ne retombe pas sur le score d'ESPN, les buts partent sans score
    if (g.st !== 'pre' && (String(h) !== g.H.s || String(a) !== g.A.s)) g.ev.forEach(x => { x.noScore = true; });
  } else if (ru) rugEv(g, c);
  else if (sp === 'hockey') { // les buts, pour les joueurs suivis seulement (alMsg n'en dit rien aux clubs) ; pas la séance de tirs au but
    for (const e of j.plays || []) {
      const p = e.period || {}, pt = e.participants || []; if (!e.scoringPlay || p.displayValue === 'SO' || /shootout/i.test((e.type && e.type.text) || '')) continue;
      const w = ((pt.find(x => x.type === 'scorer') || {}).athlete) || {}, clk = (e.clock && e.clock.displayValue) || '', team = String((e.team && e.team.id) || ''); if (!w.id) continue;
      g.ev.push(...alGoal({ k: 'goal', key: ['g', team, p.number, clk, w.displayName].join('|'), who: w.displayName || '', wid: String(w.id), min: p.number > 3 ? 'en prolongation' : `${p.number === 1 ? '1re' : p.number + 'e'} période`, h: +e.homeScore || 0, a: +e.awayScore || 0, team }, pt.filter(x => x.type === 'assister').map(x => x.athlete || {})));
    }
  }
  return g;
}
/* les événements d'un match à l'instant t, dans l'ordre : 15 min avant, coup d'envoi, buts et cartons rouges, fin */
function alKeys(g, t) {
  const out = [];
  if (g.off) return out;
  if (g.st === 'pre' && t >= g.d - 15 * 60e3 && t < g.d + 10 * 60e3) out.push({ k: 'kick', key: 'p' });
  if (g.st === 'in' || g.st === 'post') out.push({ k: 'kick', key: 'k' });
  out.push(...g.ev);
  if (alClose(g)) out.push({ k: 'close', key: 'c' });
  if (g.st === 'post') out.push({ k: 'end', key: 'e' });
  return out;
}
/* la fin serrée (demande n° 8 de la liste du 27 décembre 2026) : une fois par match, dans les dernières minutes, à petit écart.
   Football : dès la 80e minute, au plus un but d'écart. NBA, WNBA : les 5 dernières minutes du 4e quart-temps (de la 2e mi-temps
   en NCAA), au plus 5 points. NFL : les 5 dernières minutes du 4e quart-temps, au plus 8 points. NHL : les 5 dernières minutes de la
   3e période, au plus un but. MLB : dès la 9e manche, au plus 2 points. Rugby : dès la 70e minute, au plus 7 points (un essai transformé). La prolongation compte (l'écart y est petit par nature). */
const alSecs = c => { const m = /^(\d+):(\d{2})/.exec(String(c || '')); return m ? +m[1] * 60 + +m[2] : /^\d+(\.\d)?$/.test(String(c || '')) ? Math.round(+c) : NaN; };
function alClose(g) {
  if (g.st !== 'in' || g.off) return false;
  const h = +g.H.s, a = +g.A.s; if (!isFinite(h) || !isFinite(a) || g.H.s === '' || g.A.s === '') return false; const d = Math.abs(h - a);
  if (g.soc) { const m = parseInt(g.clk, 10); return g.per >= 2 && g.per <= 4 && m >= 80 && d <= 1; } // sans les tirs au but
  if (g.sp === 'rugby') return g.per >= 2 && parseInt(g.clk, 10) >= 70 && d <= 7;
  const last = { basketball: /college/.test(g.lg) ? 2 : 4, football: 4, hockey: 3 }[g.sp], lim = { basketball: 5, football: 8, hockey: 1, baseball: 2 }[g.sp];
  if (lim == null || d > lim) return false;
  if (g.sp === 'baseball') return g.per >= 9;
  const sec = alSecs(g.clk); return g.per > last || (g.per === last && isFinite(sec) && sec <= 300);
}
const alTeamKey = (sp, lg, id) => sp === 'soccer' || sp === 'rugby' ? sp + ':' + id : `${sp}/${lg}:${id}`;
/* l'heure de l'abonné : jour de la semaine (1 = lundi), heure, minute et date du jour (AAAA-MM-JJ) */
function alLocal(tz, t) {
  try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
    return { wd: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1, h: +p.hour, mi: +p.minute, day: `${p.year}-${p.month}-${p.day}` }; } catch (e) { return null; }
}
/* « Ta semaine est prête » (demande n° 72, partie 7) : le lundi de 8 h à midi, une fois par semaine, sans aucun score */
function alWeek(sub, t) {
  if (!(sub.a || {}).week || !(sub.t || []).length) return null;
  const l = alLocal(sub.tz, t); if (!l || l.wd !== 1 || l.h < 8 || l.h >= 12 || sub.wk === l.day) return null;
  const n = (sub.t || []).map(x => x.n).filter(Boolean); const list = n.length > 3 ? `${n.slice(0, 2).join(', ')} et ${n.length - 2} autres clubs` : n.length > 1 ? `${n.slice(0, -1).join(', ')} et ${n[n.length - 1]}` : n[0] || '';
  return { day: l.day, m: { t: 'Ta semaine est prête', b: `${list ? list + ' : l' : 'L'}es résultats, le classement et les buteurs de la semaine.`, u: './', ttl: 4 * 3600 } };
}
const alLocalHour = (tz, t) => { try { return +new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(new Date(t)); } catch (e) { return 12; } };
/* le texte d'une notification, pour un abonné (null : rien à lui envoyer) */
function alMsg(g, e, sub, t) {
  const p = sub.a || {};
  if (p[e.k] === false) return null;
  if (e.k !== 'end' && alNight(sub, t)) return null;
  const hide = alHid(g, sub);
  if (hide && (e.k === 'goal' || e.k === 'red' || e.k === 'close')) return null; // dire qu'un match est serré dévoile le score
  if (!g.eu && (e.k === 'goal' || e.k === 'red')) return null;
  const ln = (sub.L || {})[g.sp + '/' + g.lg] || g.ln;
  const vs = g.eu ? `${g.H.n} – ${g.A.n}` : `${g.A.n} – ${g.H.n}`;
  const line = (h, a) => g.eu ? `${g.H.n} ${h} – ${a} ${g.A.n}` : `${g.A.n} ${a} – ${h} ${g.H.n}`;
  const u = './?m=' + encodeURIComponent(g.id);
  if (e.key === 'p') return { t: vs, b: `Coup d’envoi dans 15 min${ln ? ' · ' + ln : ''}`, u, ttl: 900 };
  if (e.key === 'k') return { t: vs, b: `C’est parti${ln ? ' · ' + ln : ''}`, u, ttl: 900 };
  if (e.k === 'goal') return { t: `${g.soc ? 'But' : 'Essai'} ! ${e.noScore ? vs : line(e.h, e.a)}`, b: `${e.who || (e.team === g.H.id ? g.H.f : g.A.f)}${e.pen ? ' (penalty)' : e.og ? ' (contre son camp)' : ''}${e.min ? ', ' + e.min : ''}`, u, ttl: 1800 };
  if (e.k === 'red') return { t: `Carton rouge · ${e.team === g.H.id ? g.H.f : g.A.f}`, b: `${e.who}${e.min ? ', ' + e.min : ''}${e.noScore ? '' : ' · ' + line(e.h, e.a)}`, u, ttl: 1800 };
  if (e.k === 'close') return { t: `Fin serrée · ${line(g.H.s, g.A.s)}`, b: `${alWhen(g)}${ln ? ' · ' + ln : ''}`, u, ttl: 1200 };
  if (e.k === 'end') return hide ? { t: 'Fin du match', b: `${vs} est terminé. ${(sub.w || []).includes(g.id) ? 'Score masqué : tu le regardes plus tard.' : 'Score masqué, mode sans spoiler.'}`, u, ttl: 10800 } : { t: 'Fin du match', b: `${line(g.H.s, g.A.s)}${ln ? ' · ' + ln : ''}`, u, ttl: 10800 };
  return null;
}
/* le moment du match, en français : « 82e minute », « 4e quart-temps, 3:12 à jouer », « Prolongation », « 9e manche » */
function alWhen(g) {
  if (g.eu) { const m = alMin(g.clk); return g.per >= 3 ? `Prolongation, ${m}` : /\+/.test(m) ? m : `${m} minute`; } // « 82e minute », « 90e+3 »
  if (g.sp === 'baseball') return `${g.per}e manche`;
  const last = { basketball: /college/.test(g.lg) ? 2 : 4, football: 4, hockey: 3 }[g.sp] || 4;
  if (g.per > last) return g.sp === 'hockey' && g.per >= 5 ? 'Tirs au but' : 'Prolongation';
  const p = g.sp === 'hockey' ? `${g.per}e période` : last === 2 ? `${g.per}e mi-temps` : `${g.per}e quart-temps`;
  return isFinite(alSecs(g.clk)) ? `${p}, ${g.clk} à jouer` : p;
}
/* un abonné suit-il ce match ? (ses clubs, sauf le match coupé, ou une cloche) */
const alWants = (sub, g) => (sub.b || []).some(b => b.id === g.id) || (!(sub.m || []).includes(g.id) && [g.H.id, g.A.id].some(id => (sub.t || []).some(x => alTeamKey(x.sp, x.lg, x.id) === alTeamKey(g.sp, g.lg, id))));

/* ---- les joueurs suivis (n° 4 de la liste du 29 décembre 2026) ----
   L'app envoie chaque joueur suivi avec son club (p : { sp, lg, id, tm, h }, h = 1 en mode sans spoiler). Les matchs de son club
   sont surveillés comme ceux d'un club suivi (en football, toutes ses compétitions d'un coup : soccer/all). Football : son but,
   sa passe décisive, son carton rouge ; NHL : son but, sa passe ; NBA, WNBA, NCAA, NFL, NHL, MLB : ses chiffres à la fin du match.
   Un match d'une sélection ou d'un autre club compte aussi si l'abonné le reçoit déjà (équipe suivie, cloche). Une seule
   notification par abonné et par événement : celle du joueur remplace celle du club, ou s'y ajoute à la fin du match. */
// w : les matchs que l'abonné regarde plus tard, masqués un par un (idée B de la liste du 29 décembre 2026)
const alHid = (g, sub) => { const s = sub.spo || {}; return (sub.w || []).includes(g.id) || [g.H.id, g.A.id].some(id => (s.t || []).includes(alTeamKey(g.sp, g.lg, id))) || (s.l || []).includes(g.sp + '/' + g.lg); };
const alNight = (sub, t) => { const hr = alLocalHour(sub.tz, t); return (sub.a || {}).night !== false && (hr >= 23 || hr < 7); };
// les joueurs suivis par l'abonné qui peuvent être dans ce match (mine : l'abonné reçoit déjà ce match)
const alPlys = (sub, g, mine) => (sub.a || {}).ply === false || (sub.m || []).includes(g.id) ? []
  : (sub.p || []).filter(p => p.sp === g.sp && (g.soc || p.lg === g.lg) && (mine || p.tm === g.H.id || p.tm === g.A.id));
const alEt = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1] : l[0] || '';
const alPl = (v, one, many) => `${String(v).replace(/\.0$/, '').replace('.', ',')} ${Math.abs(parseFloat(v)) >= 2 ? many : one}`;
/* ses chiffres dans la feuille de match d'ESPN, avec les mots de l'app (null : pas joué, ou pas dans la feuille) */
function alLine(g, id) {
  const R = {}; let n = '';
  for (const T of g.box || []) for (const G of T.statistics || []) for (const a of G.athletes || []) {
    if (!a || !a.athlete || String(a.athlete.id) !== id || a.didNotPlay || !(a.stats || []).length) continue;
    n = a.athlete.displayName || a.athlete.shortName || n; const k = G.name || G.type || 'x', o = R[k] = {}; (G.labels || []).forEach((l, i) => { o[String(l).toUpperCase()] = a.stats[i]; });
  }
  const ks = Object.keys(R); if (!n || !ks.length) return null;
  const v = x => { const y = parseFloat(x); return isFinite(y) ? y : 0; }, p = (o, l, one, many, min = 1) => v(o[l]) >= min ? alPl(o[l], one, many) : '';
  let b = [];
  if (g.sp === 'basketball') { const o = R[ks[0]]; if (!v(o.MIN) && !v(o.PTS)) return null; b = [alPl(v(o.PTS), 'point', 'points'), p(o, 'REB', 'rebond', 'rebonds'), p(o, 'AST', 'passe déc.', 'passes déc.'), p(o, 'STL', 'interception', 'interceptions', 3), p(o, 'BLK', 'contre', 'contres', 3)].filter(Boolean); if (b.length < 2 && v(o.MIN)) b[0] += ` en ${parseInt(o.MIN, 10)} min`; }
  else if (g.sp === 'hockey') {
    if (R.goalies) { const o = R.goalies; if (!v(o.SA) && !v(o.TOI)) return null; b = [`${alPl(v(o.SV), 'arrêt', 'arrêts')} sur ${alPl(v(o.SA), 'tir', 'tirs')}`]; }
    else { const o = R[ks[0]]; if (!v(o.TOI)) return null; b = [p(o, 'G', 'but', 'buts'), p(o, 'A', 'passe déc.', 'passes déc.'), p(o, 'S', 'tir', 'tirs')]; if (!v(o.G) && !v(o.A)) b.unshift(`Ni but ni passe${v(o.S) ? '' : ` en ${parseInt(o.TOI, 10)} min`}`); }
  } else if (g.sp === 'baseball') {
    const B = R.batting, P = R.pitching;
    if (P && v(P.IP)) b.push(alPl(P.IP, 'manche', 'manches'), alPl(v(P.K), 'retrait sur prises', 'retraits sur prises'), alPl(v(P.ER), 'point mérité', 'points mérités'));
    if (B && (v(B.AB) || v(B.BB))) b.push(`${alPl(v(B.H), 'coup sûr', 'coups sûrs')} sur ${alPl(v(B.AB), 'présence', 'présences')}`, p(B, 'HR', 'circuit', 'circuits'), p(B, 'RBI', 'point produit', 'points produits'));
  } else if (g.sp === 'football') {
    const td = o => p(o, 'TD', 'touchdown', 'touchdowns'), A = R.passing, C = R.rushing, E = R.receiving, D = R.defensive, I = R.interceptions, K = R.kicking, y = (o, one, many = one) => alPl(v(o.YDS), 'yard ' + one, 'yards ' + many);
    if (A && /^\d+\/[1-9]/.test(A['C/ATT'] || '')) b.push(`${A['C/ATT'].replace('/', ' sur ')} à la passe`, alPl(v(A.YDS), 'yard', 'yards'), td(A), p(A, 'INT', 'interception', 'interceptions'));
    if (C && v(C.CAR) && !(A && !v(C.TD))) b.push(y(C, 'à la course'), td(C));
    if (E && v(E.REC)) b.push(alPl(E.REC, 'réception', 'réceptions'), y(E, 'reçu', 'reçus'), td(E));
    if (!b.length && D && v(D.TOT)) b.push(alPl(D.TOT, 'plaquage', 'plaquages'), p(D, 'SACKS', 'sack', 'sacks'));
    if (!A && I && v(I.INT)) b.push(alPl(I.INT, 'interception', 'interceptions'));
    if (!b.length && K && /^\d+\/\d+/.test(K.FG || '')) b.push(`${K.FG.replace('/', ' sur ')} au pied`, p(K, 'PTS', 'point', 'points'));
  }
  b = b.filter(Boolean); return b.length ? { n, b: b.join(', ') } : null;
}
/* le message d'un joueur pour un événement ; club : le message du club que l'abonné recevrait sinon (null : aucun) */
function alPlyMsg(g, e, sub, t, ps, club) {
  const all = alHid(g, sub), see = all ? [] : ps.filter(p => !p.h), has = id => see.some(p => p.id === id);
  const vs = g.soc ? `${g.H.n} – ${g.A.n}` : `${g.A.n} – ${g.H.n}`, sc = (h, a) => e.noScore ? vs : g.soc ? `${g.H.n} ${h} – ${a} ${g.A.n}` : `${g.A.n} ${a} – ${h} ${g.H.n}`;
  const u = './?m=' + encodeURIComponent(g.id), ln = (sub.L || {})[g.sp + '/' + g.lg] || g.ln;
  if (e.k === 'goal' || e.k === 'ast') {
    if (alNight(sub, t) || e.og) return club;
    const as = (e.as || []).filter(x => has(x.id));
    if (e.k === 'goal' && has(e.wid)) { const n = g.ev.filter(x => x.k === 'goal' && !x.og && x.wid === e.wid).findIndex(x => x.key === e.key), w = ['But', 'Doublé', 'Triplé', 'Quadruplé'][n] || 'But';
      return { t: `${w} ! ${e.who}`, b: `${sc(e.h, e.a)}${e.min ? ', ' + e.min : ''}${e.pen ? ' (penalty)' : ''}${(e.as || []).length ? ' · passe : ' + alEt(e.as.map(x => x.n)) : ''}`, u, ttl: 1800 }; }
    if (as.length) return { t: `Passe décisive ! ${alEt(as.map(x => x.n))}`, b: `${sc(e.h, e.a)}${e.min ? ', ' + e.min : ''} · but : ${e.who}`, u, ttl: 1800 };
    return club;
  }
  if (e.k === 'red' && has(e.wid) && !alNight(sub, t)) return { t: `Carton rouge · ${e.who}`, b: `${sc(e.h, e.a)}${e.min ? ', ' + e.min : ''}`, u, ttl: 1800 };
  if (e.k !== 'end') return club;
  const L = ps.map(p => ({ h: all || p.h, l: alLine(g, p.id) })).filter(x => x.l), ok = L.filter(x => !x.h).map(x => x.l);
  if (ok.length) {
    const end = club ? club.b : `${sc(g.H.s, g.A.s)}${ln ? ' · ' + ln : ''}`; let two = ''; // le service worker garde 240 caractères : une ligne entière ou rien
    for (const x of ok) { const l = `${x.n} : ${x.b}\n`; if (two.length + l.length + end.length <= 240) two += l; }
    if (club) return Object.assign({}, club, { b: `${end}\n${two}`.trim() });
    return { t: ok.length > 2 ? 'Tes joueurs' : alEt(ok.map(x => x.n)), b: `${ok.length > 1 ? two : ok[0].b + '\n'}${end}`, u, ttl: 10800 };
  }
  if (club || !L.length) return club;
  return { t: 'Fin du match', b: `${vs} est terminé (${alEt(L.slice(0, 3).map(x => x.l.n))}). Chiffres et score masqués${(sub.w || []).includes(g.id) ? ' : tu le regardes plus tard.' : ', mode sans spoiler.'}`, u, ttl: 10800 };
}

/* ---- F1, tennis et UFC (n° 4 de la liste du 27 décembre 2026) ----
   ESPN n'a pas de résumé par séance, par match ou par combat dans ces sports : le tableau du jour (scoreboard?dates=AAAAMMJJ,
   40 à 100 Ko) donne toutes les séances d'un Grand Prix, tous les matchs d'un tournoi et tous les combats d'un gala, avec leur état.
   Le programme de la F1 et de l'UFC (les 21 jours à venir) est relu toutes les 6 h ; le tableau du jour, toutes les 20 s pendant
   une séance ou un gala suivi, et pour le tennis (l'horaire n'est connu que la veille) toutes les 30 min, puis toutes les 20 s
   dès qu'un match d'un joueur suivi va commencer ou a commencé.
   F1 : le départ des qualifications et de la course (15 min avant, puis au début), l'arrivée de la course (le podium et la place
   de tes pilotes). Tennis : le début et la fin des matchs de tes joueurs, avec le score. UFC : le début du gala (15 min avant,
   puis au premier combat) et l'issue des combats de tes combattants, ou du combat principal si tu suis l'UFC. */
const AL_SOLO = { racing: ['f1'], tennis: ['atp', 'wta'], mma: ['ufc'] };
const AL_SX = { TTL: 6 * 3600e3, TN_IDLE: 30 * 60e3, LIVE: 4 * 3600e3, TN_LATE: 3 * 3600e3 };
// les tournois en français (TN_NM d'index.html)
const AL_TN = [[/^Australian Open/, 'Open d’Australie'], [/^(French Open|Roland Garros)/, 'Roland-Garros'], [/^Wimbledon/, 'Wimbledon'], [/^US Open/, 'US Open'],
  [/Next Gen ATP Finals/, 'Next Gen ATP Finals'], [/ATP Finals/, 'ATP Finals'], [/WTA Finals/, 'WTA Finals'], [/Paris Masters/, 'Masters de Paris'], [/Monte-?Carlo Masters/, 'Masters de Monte-Carlo'], [/Shanghai Masters/, 'Masters de Shanghai']];
const alTnName = en => { for (const [re, fr] of AL_TN) if (re.test(en || '')) return fr; return String(en || '').replace(/\s+(presented|powered|sponsored)\s+by\s+.*$/i, '').replace(/\s+by\s+[A-Z].*$/, '').trim(); };
const alOrd = n => n === 1 ? '1er' : n + 'e';
// le nom court d'un pilote, d'un joueur ou d'un combattant : « M. Verstappen » donne « Verstappen »
const alLast = x => { const a = (x && x.athlete) || {}; const s = String(a.shortName || '').replace(/^(\p{Lu}[\p{Ll}]?\.[\s-]*)+/u, '').trim(); return s || String(a.displayName || a.fullName || '').trim().split(/\s+/).slice(-1)[0] || ''; };
const alYmd = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
const alSt = c => { const s = (c && c.status && c.status.type) || {}; return { st: s.state || 'pre', done: !!s.completed, stn: s.name || '', off: /CANCEL|POSTPONED/.test(s.name || '') }; };

/* un Grand Prix : les qualifications et la course, avec l'ordre d'ESPN */
function alF1(e) {
  if (!e || !Array.isArray(e.competitions)) return null;
  const ses = e.competitions.map(c => { const ab = (c.type && c.type.abbreviation) || '';
    return Object.assign({ id: String(c.id || ''), ab, d: Date.parse(c.date) || 0,
      ord: (c.competitors || []).filter(x => x && x.id).map(x => ({ id: String(x.id), n: alLast(x), o: +x.order || 99 })).sort((a, b) => a.o - b.o) }, alSt(c)); })
    .filter(s => /^\d{1,12}$/.test(s.id) && (s.ab === 'Qual' || s.ab === 'Race'));
  return { id: String(e.id || ''), gp: calGp(e.name), ses };
}
/* un gala : chaque combat dans l'ordre de la carte, le dernier est le combat principal */
function alUfc(e) {
  if (!e || !Array.isArray(e.competitions) || /Contender Series/i.test(e.name || '')) return null;
  const m = /^(.*?):\s*(.+)$/.exec(e.name || ''); const n = m ? `${m[1].trim()} · ${m[2].replace(/\s+vs\.?\s+/gi, ' vs ').trim()}` : String(e.name || 'UFC');
  const bs = e.competitions.map(c => { const det = (c.details || []).map(d => (d.type && d.type.text) || '');
    return Object.assign({ id: String(c.id || ''), d: Date.parse(c.date) || 0, rd: +(c.status && c.status.period) || 0, clk: String((c.status && c.status.displayClock) || ''),
      how: det.some(x => /Winner Kotko/i.test(x)) ? 'ko' : det.some(x => /Winner Submission/i.test(x)) ? 'sub' : det.some(x => /Winner Decision/i.test(x)) ? 'dec' : '',
      p: (c.competitors || []).slice().sort((a, b) => (+a.order || 0) - (+b.order || 0)).map(x => ({ id: String(x.id || ''), n: alLast(x), w: !!x.winner,
        sc: ((((x.linescores || [])[0] || {}).linescores) || []).map(l => +l.value).filter(v => isFinite(v) && v > 0) })) }, alSt(c)); })
    .filter(b => /^\d{1,12}$/.test(b.id) && b.p.length === 2 && b.p.every(x => x.id));
  bs.forEach((b, i) => { b.main = i === bs.length - 1; });
  return { id: String(e.id || ''), n, d: Date.parse(e.date) || (bs[0] && bs[0].d) || 0, bs };
}
/* les matchs du tableau principal d'un tournoi, en simple */
function alTnMs(e, lg) {
  const g = (e.groupings || []).find(x => x.grouping && x.grouping.slug === (lg === 'wta' ? 'womens-singles' : 'mens-singles')); if (!g) return [];
  const tn = alTnName(e.name);
  return (g.competitions || []).filter(c => !/Qualif/i.test((c.round && c.round.displayName) || '')).map(c => Object.assign({ id: String(c.id || ''), d: Date.parse(c.date) || 0, tv: c.timeValid !== false, tn,
    p: (c.competitors || []).slice().sort((a, b) => (+a.order || 0) - (+b.order || 0)).map(x => ({ id: String(x.id || ''), n: alLast(x), w: !!x.winner,
      s: (x.linescores || []).map(l => ({ v: l.value != null && isFinite(+l.value) ? Math.round(+l.value) : null, tb: l.tiebreak != null && isFinite(+l.tiebreak) ? +l.tiebreak : null })) })) }, alSt(c)))
    .filter(m => /^\d{1,12}$/.test(m.id) && m.p.length === 2 && m.p.every(x => +x.id > 0));
}
// le score d'un match vu du vainqueur : « 6-4 3-6 7-6 »
const alTnScore = (w, l) => w.s.map((x, i) => [x.v, (l.s[i] || {}).v]).filter(([a, b]) => a != null && b != null).map(([a, b]) => `${a}-${b}`).join(' ');
// l'issue d'un combat, en français (comme mmRes d'index.html)
function alHow(b) {
  const w = b.p.find(x => x.w), l = b.p.find(x => !x.w); const when = b.rd ? `${alOrd(b.rd)} round${b.clk ? ', ' + b.clk : ''}` : '';
  if (!w) return b.p[0].sc.length && b.p[0].sc.length === b.p[1].sc.length ? 'Match nul' : 'Sans décision';
  const sc = w.sc.length && w.sc.length === l.sc.length ? w.sc.map((v, i) => [v, l.sc[i]]) : null;
  if (b.how === 'dec' || (b.how === '' && sc)) { let lab = 'Décision'; if (sc) { const n = sc.filter(([x, y]) => x > y).length, eq = sc.filter(([x, y]) => x === y).length; lab = n === sc.length ? 'Décision unanime' : eq ? 'Décision majoritaire' : 'Décision partagée'; }
    return sc ? `${lab} · ${sc.map(([x, y]) => `${x}-${y}`).join(', ')}` : lab; }
  return [b.how === 'ko' ? 'KO/TKO' : b.how === 'sub' ? 'Soumission' : 'Avant la limite', when].filter(Boolean).join(' · ');
}

/* ce qu'un abonné suit dans ces sports : s.x = [{ sp, lg, id, d }] (id vide : toute la compétition ; d : les pilotes d'une écurie) */
const alX = (s, lg) => (s.x || []).filter(x => x.lg === lg);
const alXids = (s, lg) => { const o = new Set(); alX(s, lg).forEach(x => { if (/^\d/.test(x.id)) o.add(x.id); (x.d || []).forEach(d => o.add(d)); }); return o; };
const alSpo = (s, lg, ids) => { const p = (s.spo || {}); const sp = lg === 'f1' ? 'racing' : lg === 'ufc' ? 'mma' : 'tennis';
  return (p.l || []).includes(`${sp}/${lg}`) || (p.t || []).some(k => k.startsWith(`${sp}/${lg}:`) && (lg === 'f1' || ids.includes(k.slice(sp.length + lg.length + 2)))); };
// la nuit calme et les types d'alertes coupés, comme pour les matchs
function alQuiet(s, k, t) { const p = s.a || {}; if (p[k] === false) return true; const hr = alLocalHour(s.tz, t); return p.night !== false && (hr >= 23 || hr < 7) && k !== 'end'; }

/* les événements d'une séance, d'un match ou d'un combat à l'instant t : 15 min avant (si l'heure est sûre), le début, la fin */
function alSoloKeys(x, t, pre = true) {
  const out = []; if (x.off) return out;
  if (pre && x.st === 'pre' && t >= x.d - 15 * 60e3 && t < x.d + 10 * 60e3) out.push('p');
  if (x.st === 'in' || x.st === 'post') out.push('k');
  if (x.st === 'post') out.push('e');
  return out;
}
/* le texte d'une notification de F1 (null : rien pour cet abonné) */
function alF1Msg(gp, ses, key, s, t) {
  if (!alX(s, 'f1').length) return null;
  const k = key === 'e' ? 'end' : 'kick'; if (alQuiet(s, k, t)) return null;
  const race = ses.ab === 'Race', u = './?gp=' + encodeURIComponent(gp.id);
  if (key === 'p') return { t: gp.gp, b: race ? 'Départ de la course dans 15 min' : 'Qualifications dans 15 min', u, ttl: 900 };
  if (key === 'k') return { t: gp.gp, b: race ? 'La course est partie' : 'Les qualifications commencent', u, ttl: 900 };
  if (!race) return null; // l'arrivée de la course seulement
  const ids = alXids(s, 'f1');
  if (alSpo(s, 'f1', [...ids])) return { t: gp.gp, b: 'La course est terminée. Résultat masqué, mode sans spoiler.', u, ttl: 10800 };
  const pod = ses.ord.slice(0, 3); if (pod.length < 3) return null;
  const mine = ses.ord.filter((x, i) => i >= 3 && ids.has(x.id)).slice(0, 2).map(x => `${x.n} ${alOrd(ses.ord.indexOf(x) + 1)}`);
  return { t: `${gp.gp} · Arrivée`, b: pod.map((x, i) => `${i + 1}. ${x.n}`).join(' · ') + (mine.length ? ' · ' + mine.join(', ') : ''), u, ttl: 10800 };
}
/* tennis : le début et la fin d'un match d'un joueur suivi */
function alTnMsg(m, lg, key, s, t) {
  const ids = alXids(s, lg); if (!m.p.some(x => ids.has(x.id)) || key === 'p') return null;
  const k = key === 'e' ? 'end' : 'kick'; if (alQuiet(s, k, t)) return null;
  const vs = `${m.p[0].n} – ${m.p[1].n}`, u = `./?tn=${lg}.${encodeURIComponent(m.id)}`;
  if (key === 'k') return { t: vs, b: `Le match commence · ${m.tn}`, u, ttl: 900 };
  if (alSpo(s, lg, m.p.map(x => x.id))) return { t: 'Fin du match', b: `${vs} est terminé. Score masqué, mode sans spoiler.`, u, ttl: 10800 };
  const w = m.p.find(x => x.w), l = m.p.find(x => !x.w); if (!w || !l) return m.stn === 'STATUS_CANCELED' ? null : { t: 'Fin du match', b: `${vs} · ${m.tn}`, u, ttl: 10800 };
  if (m.stn === 'STATUS_WALKOVER') return { t: `${w.n} passe au tour suivant`, b: `Forfait de ${l.n} · ${m.tn}`, u, ttl: 10800 };
  const sc = alTnScore(w, l);
  return { t: `${w.n} bat ${l.n}`, b: [sc + (m.stn === 'STATUS_RETIRED' ? ', abandon de ' + l.n : ''), m.tn].filter(Boolean).join(' · '), u, ttl: 10800 };
}
/* UFC : le début du gala, puis l'issue des combats suivis */
function alUfcMsg(ev, b, key, s, t) {
  const all = alX(s, 'ufc').some(x => !x.id), ids = alXids(s, 'ufc');
  const mineEv = ev.bs.some(x => x.p.some(y => ids.has(y.id)));
  if (!b) { // le gala
    if (!all && !mineEv) return null; if (alQuiet(s, 'kick', t)) return null;
    return { t: ev.n, b: key === 'p' ? 'Le gala commence dans 15 min' : 'Le gala commence', u: './?mmev=' + encodeURIComponent(ev.id), ttl: 900 };
  }
  if (!(b.p.some(y => ids.has(y.id)) || (all && b.main)) || alQuiet(s, 'end', t)) return null;
  const vs = `${b.p[0].n} – ${b.p[1].n}`, u = './?mmb=' + encodeURIComponent(b.id);
  if (alSpo(s, 'ufc', b.p.map(x => x.id))) return { t: 'Combat terminé', b: `${vs} est terminé. Résultat masqué, mode sans spoiler.`, u, ttl: 10800 };
  const w = b.p.find(x => x.w), l = b.p.find(x => !x.w);
  return { t: w ? `${w.n} bat ${l.n}` : vs, b: `${alHow(b)} · ${ev.n}`, u, ttl: 10800 };
}

/* ce que l'app envoie : tout est vérifié, le reste est écarté */
function alClean(o) {
  if (!o || typeof o !== 'object') return null;
  const s = o.s || {}, k = s.keys || {};
  let ep; try { ep = new URL(s.endpoint); } catch (e) { return null; }
  if (ep.protocol !== 'https:' || !AL_PUSH_HOST.test(ep.hostname) || String(s.endpoint).length > 1024) return null;
  if (!isStr(k.p256dh, /^[A-Za-z0-9_-]{80,100}$/) || !isStr(k.auth, /^[A-Za-z0-9_-]{16,32}$/)) return null;
  const lgOk = v => isStr(v, /^[a-z0-9._-]{1,40}$/), spOk = v => AL_SPORTS.includes(v), idOk = v => isStr(v, /^\d{1,12}$/);
  const a = {}; AL_TYPES.forEach(x => { a[x] = !(o.a && o.a[x] === false); });
  let tz = 'UTC'; if (isStr(o.tz, /^[A-Za-z_+\-/0-9]{1,40}$/)) { try { new Intl.DateTimeFormat('en', { timeZone: o.tz }); tz = o.tz; } catch (e) { } }
  const t = (Array.isArray(o.t) ? o.t : []).slice(0, 40).filter(x => x && spOk(x.sp) && lgOk(x.lg) && idOk(x.id)).map(x => ({ sp: x.sp, lg: x.lg, id: x.id, c: (Array.isArray(x.c) ? x.c : []).filter(lgOk).slice(0, 16), n: isStr(x.n, null, 60) ? x.n.replace(/[\u0000-\u001f]/g, '') : '' }));
  const b = (Array.isArray(o.b) ? o.b : []).slice(0, 40).filter(x => x && idOk(x.id) && spOk(x.sp) && lgOk(x.lg) && Number.isFinite(x.d)).map(x => ({ id: x.id, sp: x.sp, lg: x.lg, d: x.d }));
  const m = (Array.isArray(o.m) ? o.m : []).filter(idOk).slice(0, 100);
  const w = (Array.isArray(o.w) ? o.w : []).filter(idOk).slice(0, 60); // les matchs regardés plus tard
  // les joueurs suivis : leur numéro ESPN, leur club (tm), masqués ou pas (h)
  const p = (Array.isArray(o.p) ? o.p : []).filter(v => v && spOk(v.sp) && lgOk(v.lg) && idOk(v.id) && idOk(v.tm)).slice(0, 30).map(v => Object.assign({ sp: v.sp, lg: v.lg, id: v.id, tm: v.tm }, v.h ? { h: 1 } : {}));
  // F1, tennis, UFC : la compétition entière (id vide, F1 et UFC), un pilote, une écurie (t…, avec ses pilotes), un joueur, un combattant
  const x = (Array.isArray(o.x) ? o.x : []).slice(0, 40).filter(v => v && AL_SOLO[v.sp] && AL_SOLO[v.sp].includes(v.lg) && (v.id === '' ? v.lg === 'f1' || v.lg === 'ufc' : isStr(v.id, /^t?\d{1,12}$/)))
    .map(v => ({ sp: v.sp, lg: v.lg, id: v.id, d: (Array.isArray(v.d) ? v.d : []).filter(idOk).slice(0, 6) }));
  const spo = { t: (o.spo && Array.isArray(o.spo.t) ? o.spo.t : []).filter(v => isStr(v, /^[a-z]+(\/[a-z0-9._-]+)?:t?\d{1,12}$/, 60)).slice(0, 60), l: (o.spo && Array.isArray(o.spo.l) ? o.spo.l : []).filter(v => isStr(v, /^[a-z]+\/[a-z0-9._-]{1,40}$/, 60)).slice(0, 60) };
  const L = {}; if (o.L && typeof o.L === 'object') Object.entries(o.L).slice(0, 200).forEach(([kk, v]) => { if (isStr(kk, /^[a-z]+\/[a-z0-9._-]{1,40}$/, 60) && isStr(v, null, 80)) L[kk] = v.replace(/[\u0000-\u001f]/g, ''); });
  return { s: { endpoint: String(s.endpoint), keys: { p256dh: k.p256dh, auth: k.auth } }, a, tz, t, b, m, w, x, p, spo, L };
}
const alId = async ep => b64u(await crypto.subtle.digest('SHA-256', utf8(ep))).slice(0, 24);
const etDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)).replace(/-/g, '');

export class Alerts {
  constructor(ctx, env) { this.ctx = ctx; this.st = ctx.storage; this.env = env; this.jwt = {}; this.rd = new Map(); }
  now() { return Date.now(); }
  async vapid() { let v = await this.st.get('vapid'); if (!v) { v = await vapidMake(); await this.st.put('vapid', v); } return v; }
  async fetch(req) {
    const u = new URL(req.url), p = u.pathname;
    try {
      if (p === '/key') return Response.json({ key: (await this.vapid()).pub });
      if (p === '/afm') return Response.json(await this.afm(u.searchParams));
      if (p === '/cal') {
        const id = u.searchParams.get('id') || '', rec = calId(id) ? await this.st.get('cl:' + id) : null;
        if (!rec) return new Response('Adresse inconnue', { status: 404 });
        const t = this.now(); return new Response(rec.off ? calText([], t) : await this.cal(rec.c), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
      }
      if (p === '/calset' || p === '/caldel') {
        const o = await req.json().catch(() => null), id = o && o.id;
        if (!calId(id) || (p === '/calset' && !(isStr(o.c, null, 400) && calParse(o.c)))) return new Response(JSON.stringify({ ok: false, why: 'invalide' }), { status: 400 });
        const old = await this.st.get('cl:' + id);
        if (!old && (await this.st.list({ prefix: 'cl:', limit: CAL.MAX_IDS })).size >= CAL.MAX_IDS) return new Response(JSON.stringify({ ok: false, why: 'plein' }), { status: 507 });
        await this.st.put('cl:' + id, p === '/calset' ? { c: o.c, at: this.now() } : { off: 1, at: this.now() });
        return Response.json({ ok: true });
      }
      if (p === '/tick') { await this.xferClean(); if (!(await this.st.getAlarm()) && (await this.st.list({ prefix: 's:', limit: 1 })).size) await this.st.setAlarm(this.now() + 1000); return Response.json({ ok: true }); }
      const o = await req.json().catch(() => null);
      if (p.startsWith('/xf')) return await this.xfer(p.slice(3), o);
      if (p === '/sub') {
        const c = alClean(o); if (!c) return Response.json({ error: 'Abonnement invalide' }, { status: 400 });
        const id = 's:' + await alId(c.s.endpoint), old = await this.st.get(id);
        if (!old && (await this.st.list({ prefix: 's:', limit: AL.MAX_SUBS + 1 })).size >= AL.MAX_SUBS) return Response.json({ error: 'Trop d’abonnés' }, { status: 503 });
        await this.st.put(id, Object.assign(c, { at: this.now(), tt: old && old.tt || 0, wk: old && old.wk || '' }));
        const al = await this.st.getAlarm(); if (!al || al > this.now() + 5000) await this.st.setAlarm(this.now() + 2000); // nouveaux clubs : calendriers lus tout de suite
        return Response.json({ ok: true, key: (await this.vapid()).pub });
      }
      if (p === '/del') { if (o && isStr(o.endpoint, /^https:\/\//, 1024)) await this.st.delete('s:' + await alId(o.endpoint)); return Response.json({ ok: true }); }
      if (p === '/test') {
        if (!o || !isStr(o.endpoint, /^https:\/\//, 1024)) return Response.json({ error: 'Abonnement inconnu' }, { status: 404 });
        const id = 's:' + await alId(o.endpoint), sub = await this.st.get(id); if (!sub) return Response.json({ error: 'Abonnement inconnu' }, { status: 404 });
        if (this.now() - (sub.tt || 0) < 60e3) return Response.json({ error: 'Une alerte d’essai par minute' }, { status: 429 });
        sub.tt = this.now(); await this.st.put(id, sub);
        const r = await this.send(id, sub, { t: 'Les alertes marchent', b: 'Tu recevras ici le coup d’envoi, les buts, les essais, les cartons rouges et la fin des matchs de tes clubs, et les alertes de tes joueurs.', u: './', ttl: 600 });
        return Response.json({ ok: r === 'ok', status: r }, { status: r === 'ok' ? 200 : 502 });
      }
    } catch (e) { return Response.json({ error: 'Erreur des alertes' }, { status: 500 }); }
    return new Response('Introuvable', { status: 404 });
  }
  /* copie vers un autre appareil : « tri » garde l'heure de fin de chaque dépôt, « tr:<numéro> » le texte chiffré */
  async xferClean() { const t = this.now(), i = (await this.st.get('tri')) || {}; let n = 0; for (const k of Object.keys(i)) if (i[k] <= t) { delete i[k]; n++; await this.st.delete('tr:' + k); } if (n) await this.st.put('tri', i); return i; }
  async xfer(op, o) {
    const t = this.now(), no = (status, why) => Response.json({ ok: false, why }, { status }), id = o && o.id;
    if (!isStr(id, /^[A-Za-z0-9_-]{22}$/, 22)) return no(400, 'invalide');
    const i = await this.xferClean();
    if (op === 'put') {
      if (!isStr(o.d, /^[A-Za-z0-9_-]{40,}$/, XF.MAX_D)) return no(400, 'invalide');
      if (i[id]) return no(409, 'pris'); if (Object.keys(i).length >= XF.MAX) return no(507, 'plein');
      i[id] = t + XF.TTL; await this.st.put('tr:' + id, o.d); await this.st.put('tri', i); return Response.json({ ok: true, s: XF.TTL / 1000 });
    }
    if (op === 'del') { if (i[id]) { delete i[id]; await this.st.delete('tr:' + id); await this.st.put('tri', i); } return Response.json({ ok: true }); }
    const m = this.miss && this.miss.t > t - XF.TTL ? this.miss : (this.miss = { t, n: 0 }); if (m.n >= XF.MISS) return no(429, 'essais');
    const d = i[id] ? await this.st.get('tr:' + id) : null; if (!d) { m.n++; return no(404, 'inconnu'); }
    return Response.json({ ok: true, d });
  }
  /* un envoi ; un abonnement expiré (404, 410) est oublié */
  async send(id, sub, m) {
    try {
      const v = await this.vapid(), aud = new URL(sub.s.endpoint).origin, t = this.now();
      if (!this.jwt[aud] || this.jwt[aud].at < t - 1800e3) this.jwt[aud] = { at: t, h: await vapidAuth(sub.s.endpoint, v, t) };
      const body = await pushEncrypt(sub.s, JSON.stringify({ t: m.t, b: m.b, u: m.u }));
      const r = await fetch(sub.s.endpoint, { method: 'POST', body, headers: { 'Authorization': this.jwt[aud].h, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', 'TTL': String(m.ttl || 3600), 'Urgency': 'high' } });
      if (r.status === 404 || r.status === 410) { await this.st.delete(id); return 'gone'; }
      return r.ok ? 'ok' : 'err' + r.status;
    } catch (e) { return 'err'; }
  }
  async alarm() {
    const t = this.now(); let budget = AL.BUDGET;
    const subs = [...(await this.st.list({ prefix: 's:' })).entries()];
    let q = (await this.st.get('q')) || []; const q0 = q.length;
    if (!subs.length) { await this.st.put('q', []); return; } // plus d'abonné : plus de réveil
    // 1. les calendriers des clubs suivis (championnat et coupes), relus toutes les 6 h
    const refs = new Map(); subs.forEach(([, s]) => (s.t || []).forEach(x => [x.lg, ...(x.c || [])].forEach(lg => refs.set(`${x.sp}/${lg}:${x.id}`, { sp: x.sp, lg, id: x.id, cl: 1 }))));
    // les clubs des joueurs suivis (en football, toutes les compétitions en une lecture) ; cl : un club suivi, qui a ses propres alertes
    subs.forEach(([, s]) => (s.a || {}).ply !== false && (s.p || []).forEach(x => { const lg = x.sp === 'soccer' ? 'all' : x.lg, k = `${x.sp}/${lg}:${x.tm}`; if (!refs.has(k)) refs.set(k, { sp: x.sp, lg, id: x.tm }); }));
    let stale = 0; const fxs = new Map(), rug = new Map();
    for (const [k, r] of refs) {
      if (r.sp === 'rugby') { // un relevé par compétition, partagé par tous ses clubs ; un match dont l'heure n'est pas fixée attend le prochain relevé
        if (!rug.has(r.lg)) { const B = { n: Math.max(0, budget - (AL.BUDGET - AL.FX_MAX)) }, n0 = B.n, x = await this.rugby(r.lg, t, t + 21 * 86400e3, B); budget -= n0 - B.n; if (x.miss) stale++; rug.set(r.lg, x.ev); }
        fxs.set(k, { gs: rug.get(r.lg).filter(g => g.tv && g.st !== 'can' && (g.h.id === r.id || g.a.id === r.id) && g.d > t - 86400e3 && g.d < t + 21 * 86400e3) }); continue;
      }
      const fx = await this.st.get('fx:' + k); fxs.set(k, fx);
      if (fx && t - fx.at < AL.FX_TTL) continue;
      if (budget <= AL.BUDGET - AL.FX_MAX) { stale++; continue; }
      budget--;
      try {
        const res = await fetch(`${AL_ESPN}${r.sp}/${r.lg}/teams/${r.id}/schedule${r.sp === 'soccer' ? '?fixture=true' : ''}`, { headers: { 'Accept': 'application/json' } });
        const j = res.ok ? await res.json() : null;
        const gs = j && Array.isArray(j.events) ? j.events.map(e => ({ id: String(e.id), lg: (e.league && e.league.slug) || r.lg, d: Date.parse(e.date) || 0 })).filter(g => g.d > t - 86400e3 && g.d < t + 21 * 86400e3) : (fx ? fx.gs : []);
        if (fx && j) fx.gs.forEach(g => { if (g.d <= t && g.d > t - AL.AFTER && !gs.some(x => x.id === g.id)) gs.push(g); }); // un match commencé reste surveillé, même si ESPN le sort du programme
        const nf = { at: res.ok ? t : t - AL.FX_TTL + 15 * 60e3, gs }; fxs.set(k, nf); await this.st.put('fx:' + k, nf);
      } catch (e) { const nf = { at: t - AL.FX_TTL + 15 * 60e3, gs: fx ? fx.gs : [] }; fxs.set(k, nf); await this.st.put('fx:' + k, nf); }
    }
    // 2. les matchs à surveiller maintenant (20 min avant jusqu'à la fin) et le prochain coup d'envoi
    const games = new Map(); let next = Infinity;
    const add = (id, sp, lg, d, cl) => { if (d > t + AL.BEFORE) { next = Math.min(next, d - AL.BEFORE); return; } if (d < t - AL.AFTER) return; const o = games.get(id); if (o) { o.cl = o.cl || cl; return; } games.set(id, { id, sp, lg, d, cl }); };
    for (const [k, r] of refs) { const fx = fxs.get(k); (fx ? fx.gs : []).forEach(g => add(g.id, r.sp, g.lg, g.d, r.cl)); }
    subs.forEach(([, s]) => (s.b || []).forEach(b => add(b.id, b.sp, b.lg, b.d, 1)));
    // 3. le résumé ESPN de chaque match, puis les événements nouveaux
    let live = false;
    for (const ref of games.values()) {
      const rec = (await this.st.get('g:' + ref.id)) || null;
      if (rec && rec.done) continue;
      // un match qui n'intéresse qu'un joueur suivi, sans but à annoncer (NBA, NFL, MLB) : une lecture par minute suffit pour ses chiffres à la fin
      if (rec && !ref.cl && ref.sp !== 'soccer' && ref.sp !== 'hockey' && t - (this.rd.get(ref.id) || 0) < 55e3) { live = true; continue; }
      if (budget <= 0) { live = true; break; }
      budget--; this.rd.set(ref.id, t); if (this.rd.size > 200) this.rd.clear();
      let g = null;
      try { const res = await fetch(`${AL_ESPN}${ref.sp}/${ref.lg}/summary?event=${ref.id}`, { headers: { 'Accept': 'application/json' } }); if (res.ok) g = alGame(await res.json(), ref.sp, ref.lg); } catch (e) { }
      if (!g || !g.id) { live = true; continue; }
      const keys = alKeys(g, t);
      if (!rec) { // premier regard sur un match déjà commencé : rien de rétroactif
        await this.st.put('g:' + g.id, { sent: g.st === 'pre' ? [] : keys.map(e => e.key), done: g.st === 'post' || g.off, at: t });
        if (g.st !== 'post' && !g.off) live = true;
        continue;
      }
      const fresh = keys.filter(e => !rec.sent.includes(e.key));
      for (const e of fresh) for (const [id, s] of subs) {
        if (e.gk && fresh.some(x => x.key === e.gk)) continue; // la passe est dite avec le but
        const mine = !!ref.cl && alWants(s, g), ps = alPlys(s, g, mine); if (!mine && !ps.length) continue;
        const club = mine ? alMsg(g, e, s, t) : null, m = ps.length ? alPlyMsg(g, e, s, t, ps, club) : club; if (m) q.push({ id, m });
      }
      const done = g.st === 'post' || g.off;
      if (fresh.length || done !== !!rec.done) { // écrit seulement quand quelque chose a changé (quota d'écritures)
        rec.sent.push(...fresh.map(e => e.key)); rec.done = done; rec.at = t;
        if (rec.sent.length > 120) rec.sent = rec.sent.slice(-120);
        await this.st.put('g:' + g.id, rec);
      }
      if (!rec.done) live = true;
    }
    // 3 bis. la F1, le tennis et l'UFC (même budget de requêtes)
    { const B = { n: budget }, r = await this.solo(subs, t, B, q); budget = B.n; if (r.live) live = true; next = Math.min(next, r.next); }
    // 4. le lundi matin, « Ta semaine est prête » (une fois par semaine et par abonné), puis le prochain lundi 8 h
    let wkNext = Infinity;
    for (const [id, s] of subs) { const w = alWeek(s, t); if (w) { q.push({ id, m: w.m }); s.wk = w.day; await this.st.put(id, s); }
      const l = (s.a || {}).week && (s.t || []).length && alLocal(s.tz, t); if (l && l.wd === 1 && l.h === 7) wkNext = Math.min(wkNext, t + (60 - l.mi) * 60e3 + 5e3); }
    // 5. les envois, dans la limite des requêtes de ce réveil ; le reste attend le suivant
    const subMap = new Map(subs);
    while (q.length && budget > 0) { const { id, m } = q.shift(); const s = subMap.get(id); if (!s) continue; budget--; await this.send(id, s, m); }
    if (q.length || q0) await this.st.put('q', q);
    // 6. le prochain réveil
    const wait = q.length ? 3000 : live || stale ? AL.FAST : Math.max(60e3, Math.min(AL.IDLE, next - t, wkNext - t));
    await this.st.setAlarm(t + wait);
    // ménage : matchs finis depuis 2 jours
    if (Math.random() < 0.02) { for (const [k, v] of await this.st.list({ prefix: 'g:' })) if (v.done && t - v.at > 2 * 86400e3) await this.st.delete(k);
      for (const [k, v] of await this.st.list({ prefix: 'ry:' })) if (t - v.at > 2 * 86400e3) await this.st.delete(k); }
  }
  /* les matchs d'une compétition de rugby entre hier (14 jours pour le calendrier) et t1 : les jours de match, puis chaque mois (voir « Rugby ») */
  async rugby(lg, t, t1, B) {
    const get = async q => { if (B.n <= 0) return null; B.n--; try { const r = await fetch(`${AL_ESPN}rugby/${lg}/scoreboard${q}`, { headers: { 'Accept': 'application/json' } }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    const ck = 'ry:' + lg; let c = await this.st.get(ck), miss = false;
    if (!c || t - c.at >= RUG.TTL) {
      if (B.n <= 0) miss = true; else { const days = rugDays(await get('')); c = days ? { at: t, days } : { at: t - RUG.TTL + RUG.FAIL, days: c ? c.days : [] }; await this.st.put(ck, c); }
    }
    const ev = [];
    for (const ym of rugMonths(c ? c.days : [], t - CAL.PAST, t1)) {
      const k = ck + ':' + ym; let m = await this.st.get(k); const ask = rugAsk(ym, c.days);
      if (!m || t - m.at >= RUG.TTL) {
        if (B.n < ask.length) miss = true; else { const js = await Promise.all(ask.map(q => get('?dates=' + q))); m = js.every(Boolean) ? { at: t, ev: rugShape(js, lg) } : { at: t - RUG.TTL + RUG.FAIL, ev: m ? m.ev : [] }; await this.st.put(k, m); }
      }
      if (m) ev.push(...m.ev);
    }
    return { ev, miss };
  }

  /* F1, tennis et UFC (voir « F1, tennis et UFC ») : le programme, le tableau du jour, puis les événements nouveaux */
  async solo(subs, t, B, q) {
    let live = false, next = Infinity;
    const want = lg => subs.some(([, s]) => alX(s, lg).length);
    const get = async u => { if (B.n <= 0) { live = true; return null; } B.n--; try { const r = await fetch(AL_ESPN + u, { headers: { 'Accept': 'application/json' } }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    // une séance, un match, un combat ou un gala : ce qui est déjà parti est gardé (g:x…) ; vu pour la première fois après son début, rien de rétroactif
    const step = async (gid, st, keys, done, mk) => {
      let rec = await this.st.get('g:' + gid);
      if (!rec && st !== 'pre') { await this.st.put('g:' + gid, { sent: keys, done, at: t }); return; }
      if (!rec) rec = { sent: [], done: false, at: t, nw: 1 }; // pas encore commencé : « 15 min avant » peut partir dès ce premier regard
      const fresh = keys.filter(k => !rec.sent.includes(k));
      for (const k of fresh) for (const [id, s] of subs) { const m = mk(k, s); if (m) q.push({ id, m }); }
      if (fresh.length || done !== !!rec.done || rec.nw) { delete rec.nw; rec.sent.push(...fresh); rec.done = done; rec.at = t; await this.st.put('g:' + gid, rec); }
    };
    const isDone = async gid => { const r = await this.st.get('g:' + gid); return !!(r && r.done); };
    // le programme des 21 jours à venir, relu toutes les 6 h (un échec : 15 min)
    const prog = async (lg, path, parse) => {
      const p = await this.st.get('sx:' + lg); if (p && t - p.at < AL_SX.TTL) return p.ev;
      const j = await get(`${path}/scoreboard?dates=${alYmd(t - 86400e3)}-${alYmd(t + 21 * 86400e3)}`);
      const ev = j && Array.isArray(j.events) ? j.events.map(parse).filter(Boolean) : (p ? p.ev : []);
      await this.st.put('sx:' + lg, { at: j ? t : t - AL_SX.TTL + 15 * 60e3, ev }); return ev;
    };
    // F1 : les qualifications et la course de 20 min avant à 4 h après le départ
    if (want('f1')) {
      const ev = await prog('f1', 'racing/f1', e => { const g = alF1(e); return g && g.ses.length ? { id: g.id, s: g.ses.map(x => ({ id: x.id, d: x.d })) } : null; });
      const act = new Map();
      for (const g of ev) for (const x of g.s) {
        if (x.d - AL.BEFORE > t) { next = Math.min(next, x.d - AL.BEFORE); continue; }
        if (t - x.d > AL_SX.LIVE || await isDone('x' + x.id)) continue;
        if (!act.has(g.id)) act.set(g.id, { d: x.d, s: new Set() }); act.get(g.id).s.add(x.id);
      }
      for (const [gid, a] of act) {
        const j = await get(`racing/f1/scoreboard?dates=${etDay(a.d)}`); const e = j && (j.events || []).find(x => String(x.id) === gid); const g = e && alF1(e);
        if (!g) { live = true; continue; }
        for (const ses of g.ses) { if (!a.s.has(ses.id)) continue; const done = ses.st === 'post' || ses.off;
          await step('x' + ses.id, ses.st, alSoloKeys(ses, t), done, (k, s) => alF1Msg(g, ses, k, s, t)); if (!done) live = true; }
      }
    }
    // UFC : chaque gala de 20 min avant son début à 8 h après le dernier combat prévu
    if (want('ufc')) {
      const ev = await prog('ufc', 'mma/ufc', e => { const g = alUfc(e); return g && g.bs.length ? { id: g.id, d: g.d, end: Math.max(g.d, ...g.bs.map(b => b.d)) } : null; });
      for (const x of ev) {
        if (x.d - AL.BEFORE > t) { next = Math.min(next, x.d - AL.BEFORE); continue; }
        if (t - x.end > 2 * AL_SX.LIVE || await isDone('xu' + x.id)) continue;
        const j = await get(`mma/ufc/scoreboard?dates=${etDay(x.d)}`); const e = j && (j.events || []).find(y => String(y.id) === x.id); const g = e && alUfc(e);
        if (!g) { live = true; continue; }
        const on = g.bs.some(b => b.st !== 'pre'), done = g.bs.every(b => b.st === 'post' || b.off);
        const keys = done && !on ? [] : [...(!on && t >= g.d - 15 * 60e3 && t < g.d + 10 * 60e3 ? ['p'] : []), ...(on ? ['k'] : [])];
        await step('xu' + g.id, on ? 'in' : 'pre', keys, done, (k, s) => alUfcMsg(g, null, k, s, t));
        for (const b of g.bs) await step('x' + b.id, b.st, b.st === 'post' && !b.off ? ['e'] : [], b.st === 'post' || b.off, (k, s) => alUfcMsg(g, b, k, s, t));
        if (!done) live = true;
      }
    }
    // tennis : le tableau du jour toutes les 30 min, toutes les 20 s autour des matchs de tes joueurs
    for (const lg of AL_SOLO.tennis) {
      if (!want(lg)) continue;
      const ids = new Set(); subs.forEach(([, s]) => alXids(s, lg).forEach(i => ids.add(i))); const sig = [...ids].sort().join(',');
      const hot = m => m.st === 'in' || (m.st === 'pre' && t >= m.d - AL.BEFORE && t - m.d < AL_SX.TN_LATE * 4);
      const p = await this.st.get('sx:tn:' + lg);
      if (p && p.sig === sig && t - p.at < AL_SX.TN_IDLE && !p.ms.some(hot)) { next = Math.min(next, p.at + AL_SX.TN_IDLE, ...p.ms.filter(m => m.st === 'pre').map(m => m.d - AL.BEFORE)); continue; }
      const j = await get(`tennis/${lg}/scoreboard?dates=${etDay(t)}`);
      if (!j) { live = true; continue; }
      const ms = (j.events || []).flatMap(e => alTnMs(e, lg)).filter(m => m.p.some(x => ids.has(x.id)));
      for (const m of ms) await step('x' + m.id, m.st, alSoloKeys(m, t, false), m.st === 'post' || m.off, (k, s) => alTnMsg(m, lg, k, s, t));
      const sm = ms.filter(m => m.st !== 'post' && !m.off).map(m => ({ id: m.id, st: m.st, d: m.d }));
      await this.st.put('sx:tn:' + lg, { at: t, sig, ms: sm });
      if (sm.some(hot)) live = true; else next = Math.min(next, t + AL_SX.TN_IDLE, ...sm.filter(m => m.st === 'pre').map(m => m.d - AL.BEFORE));
    }
    return { live, next };
  }
  /* ---- Centre de match (demande n° 58) : API-Football, gardé ici pour toujours ----
     Offre gratuite : 100 requêtes par jour, 10 par minute, et seulement les matchs d'hier à demain. D'où : la liste des
     matchs du jour relue au plus toutes les 20 min pendant un match (3 h sinon), les statistiques d'un match toutes les
     10 min, ses joueurs toutes les 30 min, puis une dernière lecture à la fin ; un match fini n'est plus redemandé.
     Budget : 90 requêtes par jour (le reste pour les effectifs), 8 par minute ; au-delà, la dernière réponse gardée. */
  async afBudget(n) {
    const t = this.now(), day = new Date(t).toISOString().slice(0, 10);
    let q = await this.st.get('afq'); if (!q || q.day !== day) q = { day, n: 0, r: [] };
    q.r = q.r.filter(x => t - x < 60e3);
    if (q.n + n > AFM.PER_DAY || q.r.length + n > AFM.PER_MIN) return false;
    q.n += n; for (let i = 0; i < n; i++) q.r.push(t); await this.st.put('afq', q); return true;
  }
  async afDay(d, key, live) {
    const k = 'afd:' + d, old = await this.st.get(k), t = this.now();
    if (old && t - old.at < (live ? AFM.DAY_LIVE : AFM.DAY_IDLE)) return old.list;
    if (!(await this.afBudget(1))) return old ? old.list : null;
    const list = (await afGet('/fixtures?date=' + d, key, {})).filter(f => f && f.fixture && f.teams).map(afmSlim);
    await this.st.put(k, { at: t, list }); return list;
  }
  /* le calendrier d'une liste de suivis (voir « Calendrier ») */
  async cal(c) {
    const o = calParse(c); if (!o) return null;
    const t = this.now(); let budget = CAL.BUDGET; const data = { tm: [], f1: [], mm: [] };
    for (const s of calSources(o, t)) {
      const key = 'cs:' + s.u.slice(AL_ESPN.length); let rec = await this.st.get(key);
      if ((!rec || t - rec.at > CAL.TTL) && budget > 0) {
        budget--;
        try { const r = await fetch(s.u, { headers: { 'Accept': 'application/json' } }); rec = r.ok ? { at: t, ev: calShape(s, await r.json()) } : { at: t - CAL.TTL + CAL.FAIL, ev: rec ? rec.ev : [] }; }
        catch (e) { rec = { at: t - CAL.TTL + CAL.FAIL, ev: rec ? rec.ev : [] }; }
        await this.st.put(key, rec);
      }
      if (rec) data[s.k].push(...rec.ev);
    }
    for (const [lgs, ids] of [[RUG.CLUB, o.rc], [RUG.NAT, o.rn]]) if (ids.length) for (const lg of lgs) {
      const B = { n: budget }, x = await this.rugby(lg, t, t + CAL.AHEAD, B); budget = B.n;
      data.tm.push(...x.ev.filter(g => ids.includes(g.h.id) || ids.includes(g.a.id)));
    }
    return calText(calItems(o, data, t), t);
  }
  async afm(qs) {
    const d = String(qs.get('d') || ''), k = +qs.get('k'), h = afNorm(qs.get('h')).slice(0, 60), a = afNorm(qs.get('a')).slice(0, 60);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !(k > 1e9 && k < 1e10) || h.length < 2 || a.length < 2) return { ok: false, why: 'demande invalide' };
    const id = ('af:' + d + ':' + afmK(h) + '|' + afmK(a)).slice(0, 120), t = this.now(), kick = k * 1000;
    const old = await this.st.get(id), od = old && old.d;
    if (od && od.ok && od.fin) return od;
    const live = t >= kick - 5 * 60e3 && t <= kick + AFM.END;
    if (old && t - old.at < (live ? AFM.LIVE : od && od.ok ? AFM.OK : AFM.MISS)) return od;
    if (t < kick - 5 * 60e3) return { ok: false, why: 'pas commencé' };
    const key = this.env && this.env.API_FOOTBALL_KEY; if (!key) return od || { ok: false, why: 'clé absente' };
    // offre gratuite : hier, aujourd'hui et demain seulement (en temps universel)
    const dd = Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(new Date(t).toISOString().slice(0, 10) + 'T00:00:00Z')) / 86400e3);
    if (dd < -1 || dd > 1) { const r = od || { ok: false, why: 'hors de la fenêtre' }; if (!od) await this.st.put(id, { at: t, d: r }); return r; }
    try {
      const list = await this.afDay(d, key, live); if (!list) return od || { ok: false, why: 'quota' };
      const fx = afmPick(list, k, h, a);
      if (!fx) { const r = { ok: false, why: 'match introuvable' }; await this.st.put(id, { at: t, d: r }); return r; }
      const over = AFM_FIN.has(fx.fixture.status.short) || t > kick + AFM.END;
      const wantPl = over || !od || !od.pl || t - (old.pt || 0) >= AFM.PLAYERS;
      if (!(await this.afBudget(wantPl ? 2 : 1))) return od || { ok: false, why: 'quota' };
      const stats = await afGet('/fixtures/statistics?fixture=' + fx.fixture.id, key, {});
      const players = wantPl ? await afGet('/fixtures/players?fixture=' + fx.fixture.id, key, {}) : null;
      let r = afmShape(fx, stats, players || []);
      if (!wantPl && od && od.pl && r.ok) r.pl = od.pl; else if (!wantPl && od && od.pl) r = Object.assign({}, od, { fin: false });
      if (r.ok) r.fin = over;
      await this.st.put(id, { at: t, pt: wantPl ? t : old && old.pt || 0, d: r });
      return r;
    } catch (e) { return od || { ok: false, why: String(e && e.message || e).slice(0, 120) }; }
  }
}
/* ---- Calendrier (demande n° 72, partie 2) ----
   GET /cal/<code>.ics : les matchs des suivis en iCalendar (RFC 5545), pour l'abonnement du calendrier du téléphone,
   qui relit l'adresse tout seul. Le code (22 caractères tirés au hasard par l'app) ne dit rien de personne : le Durable
   Object garde pour lui la liste des suivis (« cl:<code> »), que l'app range et met à jour (POST /cal/set, avec l'Origin
   de l'app) ou coupe (POST /cal/del : le calendrier se vide, l'adresse reste connue). 1 000 adresses au plus.
   Pas d'Origin sur la lecture (le calendrier de l'iPhone n'en envoie pas) ; seules des données publiques d'ESPN en sortent.
   Suivis, séparés par « ~ » (20 au plus) : s<id> un club ou une sélection de football (toutes ses compétitions, d'après
   soccer/all) ; nba.<id>, wnba.<id>, ncaa.<id>, nfl.<id>, nhl.<id>, mlb.<id> un club des autres sports (saison et playoffs) ;
   rc<id> un club de rugby (Top 14, Champions Cup), rn<id> une sélection (Tournoi des Six Nations, Coupe du monde) ;
   f1 les Grands Prix (qualifications, sprint, course) ; ufc tous les galas ; mm<id> les galas d'un combattant.
   Les calendriers d'ESPN sont gardés 6 h dans le Durable Object (un échec : 30 min), 40 lectures au plus par demande.
   Aucun score : le calendrier ne gâche rien (mode sans spoiler). */
const CAL = { TTL: 6 * 3600e3, FAIL: 30 * 60e3, BUDGET: 40, MAX: 20, PAST: 14 * 86400e3, AHEAD: 400 * 86400e3, MAX_IDS: 1000 };
const calId = v => typeof v === 'string' && /^[A-Za-z0-9_-]{22}$/.test(v);
const CAL_APP = 'https://yancey15793-sys.github.io/fansight-pwa-/';
const CAL_US = { nba: ['basketball', 'nba'], wnba: ['basketball', 'wnba'], ncaa: ['basketball', 'mens-college-basketball'], nfl: ['football', 'nfl'], nhl: ['hockey', 'nhl'], mlb: ['baseball', 'mlb'] };
// noms des compétitions comme dans l'app (LEAGUES d'index.html, vérifiés par tests/static.mjs)
const CAL_LG = { 'eng.1': 'Premier League', 'esp.1': 'Liga', 'fra.1': 'Ligue 1', 'uefa.champions': 'Ligue des champions', 'ita.1': 'Serie A', 'ger.1': 'Bundesliga', 'ned.1': 'Eredivisie', 'por.1': 'Liga Portugal',
  'fra.2': 'Ligue 2', 'eng.2': 'Championship', 'esp.2': 'LaLiga 2', 'ita.2': 'Serie B', 'ger.2': '2. Bundesliga', 'ned.2': 'Keuken Kampioen Divisie', 'bra.1': 'Brasileirão', 'usa.1': 'MLS',
  'ksa.1': 'Saudi Pro League', 'usa.open': 'US Open Cup', 'concacaf.leagues.cup': 'Leagues Cup', 'concacaf.champions': 'Coupe des champions de la Concacaf', 'bra.copa_do_brazil': 'Coupe du Brésil',
  'conmebol.libertadores': 'Copa Libertadores', 'conmebol.sudamericana': 'Copa Sudamericana', 'conmebol.recopa': 'Recopa Sudamericana', 'ksa.kings.cup': 'Coupe du Roi saoudienne',
  'afc.champions': 'Ligue des champions de l’AFC', 'afc.cup': 'AFC Champions League Two',
  'nba': 'NBA', 'wnba': 'WNBA', 'mens-college-basketball': 'NCAA', 'uefa.europa': 'Ligue Europa', 'uefa.europa.conf': 'Ligue Conférence', 'fifa.world': 'Coupe du monde', 'uefa.nations': 'Ligue des nations',
  'conmebol.america': 'Copa América', 'caf.nations': 'Coupe d’Afrique des nations', 'caf.nations_qual': 'Éliminatoires de la CAN', 'afc.asian.cup': 'Coupe d’Asie des nations', 'concacaf.gold': 'Gold Cup', 'concacaf.nations.league': 'Ligue des nations de la Concacaf', 'fifa.wwc': 'Coupe du monde féminine', 'uefa.w.nations': 'Ligue des nations féminine', 'fifa.friendly': 'Matchs amicaux', 'fifa.worldq.uefa': 'Éliminatoires de la Coupe du monde, Europe', 'fifa.worldq.conmebol': 'Éliminatoires de la Coupe du monde, Amérique du Sud',
  'fifa.worldq.concacaf': 'Éliminatoires de la Coupe du monde, Amérique du Nord et centrale', 'fifa.worldq.caf': 'Éliminatoires de la Coupe du monde, Afrique', 'fifa.worldq.afc': 'Éliminatoires de la Coupe du monde, Asie',
  'fifa.worldq.ofc': 'Éliminatoires de la Coupe du monde, Océanie', 'uefa.euroq': 'Éliminatoires de l’EURO', 'uefa.euro': 'EURO', 'fra.coupe_de_france': 'Coupe de France', 'eng.fa': 'FA Cup',
  'eng.league_cup': 'Coupe de la Ligue anglaise', 'esp.copa_del_rey': 'Copa del Rey', 'ger.dfb_pokal': 'Coupe d’Allemagne', 'ita.coppa_italia': 'Coupe d’Italie', 'fra.super_cup': 'Trophée des champions',
  'eng.charity': 'Community Shield', 'esp.super_cup': 'Supercoupe d’Espagne', 'ger.super_cup': 'Supercoupe d’Allemagne', 'ita.super_cup': 'Supercoupe d’Italie', 'uefa.super_cup': 'Supercoupe de l’UEFA',
  'fifa.intercontinental_cup': 'Coupe intercontinentale', 'club.friendly': 'Match amical', '270559': 'Top 14', '271937': 'Champions Cup', '180659': 'Tournoi des Six Nations', '164205': 'Coupe du monde de rugby', 'nfl': 'NFL', 'mlb': 'MLB', 'nhl': 'NHL' };
// diffuseur habituel en France (TV_FR d'index.html)
const CAL_TV = { 'eng.1': 'Canal+', 'esp.1': 'beIN Sports', 'fra.1': 'Ligue 1+ et beIN Sports', 'fra.2': 'beIN Sports', 'usa.1': 'Apple TV', 'uefa.champions': 'Canal+', 'uefa.europa': 'Canal+', 'uefa.europa.conf': 'Canal+', nba: 'beIN Sports et NBA League Pass',
  nfl: 'beIN Sports et NFL Game Pass (DAZN)', nhl: 'NHL.tv', f1: 'Canal+', ufc: 'RMC Sport', 270559: 'Canal+', 271937: 'beIN Sports', 180659: 'France Télévisions', 164205: 'TF1' };
const CAL_LEN = { soccer: 2, basketball: 2.5, football: 3.5, hockey: 2.5, baseball: 3, rugby: 2 }; // durée d'un match, en heures
// Grands Prix en français, sans le sponsor (F1_GPN d'index.html)
const CAL_GP = [[/Bahrain Grand Prix in Malaysia/, 'de Bahreïn, en Malaisie'], [/Abu Dhabi/, 'd’Abou Dhabi'], [/Las Vegas/, 'de Las Vegas'], [/S[ãa]o Paulo/, 'de São Paulo'], [/Mexico City/, 'de Mexico'],
  [/United States/, 'des États-Unis'], [/Barcelona/, 'de Barcelone-Catalogne'], [/Emilia/, 'd’Émilie-Romagne'], [/Australian/, 'd’Australie'], [/Chinese/, 'de Chine'], [/Japanese/, 'du Japon'],
  [/Saudi Arabian/, 'd’Arabie saoudite'], [/Bahrain/, 'de Bahreïn'], [/Miami/, 'de Miami'], [/Canadian/, 'du Canada'], [/Monaco/, 'de Monaco'], [/Spanish/, 'd’Espagne'], [/Austrian/, 'd’Autriche'],
  [/British/, 'de Grande-Bretagne'], [/Belgian/, 'de Belgique'], [/Hungarian/, 'de Hongrie'], [/Dutch/, 'des Pays-Bas'], [/Italian/, 'd’Italie'], [/Azerbaijan/, 'd’Azerbaïdjan'], [/Singapore/, 'de Singapour'],
  [/Portuguese/, 'du Portugal'], [/Turkish/, 'de Turquie'], [/Malaysian/, 'de Malaisie'], [/French/, 'de France'], [/German/, 'd’Allemagne'], [/Qatar Grand Prix$/, 'du Qatar']];
const calGp = en => { for (const [re, fr] of CAL_GP) if (re.test(en || '')) return 'Grand Prix ' + fr; return en || 'Grand Prix'; };
const CAL_SES = { Qual: ['Qualifications', 1], SS: ['Qualifications du sprint', 1], SR: ['Sprint', 1], Race: ['Course', 2] }; // les essais libres n'y sont pas

/* la liste des suivis de l'adresse, ou null si elle est mal formée */
function calParse(c) {
  const items = String(c || '').split('~');
  if (!c || items.length > CAL.MAX || items.some(x => !x)) return null;
  const o = { teams: [], f1: false, ufc: false, mm: [], rc: [], rn: [] };
  for (const x of items) {
    let m;
    if (x === 'f1') o.f1 = true;
    else if (x === 'ufc') o.ufc = true;
    else if ((m = /^mm(\d{1,10})$/.exec(x))) o.mm.push(m[1]);
    else if ((m = /^(r[cn])(\d{1,10})$/.exec(x))) o[m[1]].push(rugId(m[2]));
    else if ((m = /^s(\d{1,10})$/.exec(x))) o.teams.push({ sp: 'soccer', lg: 'all', id: m[1] });
    else if ((m = /^([a-z]{3,4})\.(\d{1,10})$/.exec(x)) && CAL_US[m[1]]) o.teams.push({ sp: CAL_US[m[1]][0], lg: CAL_US[m[1]][1], id: m[2] });
    else return null;
  }
  return o;
}
/* les adresses ESPN à lire pour cette liste */
function calSources(o, t) {
  const y = new Date(t).getUTCFullYear(), out = [];
  o.teams.forEach(r => {
    const base = `${AL_ESPN}${r.sp}/${r.lg}/teams/${r.id}/schedule`;
    if (r.sp === 'soccer') out.push({ k: 'tm', r, u: base }, { k: 'tm', r, u: base + '?fixture=true' });
    else out.push({ k: 'tm', r, u: base }, { k: 'tm', r, u: base + '?seasontype=3' });
  });
  if (o.f1) [y, y + 1].forEach(yy => out.push({ k: 'f1', u: `${AL_ESPN}racing/f1/scoreboard?dates=${yy}` }));
  if (o.ufc || o.mm.length) { const d = x => new Date(x).toISOString().slice(0, 10).replace(/-/g, ''); out.push({ k: 'mm', u: `${AL_ESPN}mma/ufc/scoreboard?dates=${d(t - CAL.PAST)}-${d(t + 180 * 86400e3)}` }); }
  return out;
}
const calStat = c => { const n = c && c.status && c.status.type && c.status.type.name || ''; return /POSTPONED/.test(n) ? 'ppd' : /CANCEL/.test(n) ? 'can' : ''; };
const calVen = v => v ? [v.fullName, v.address && v.address.city].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', ') : '';
/* une réponse d'ESPN réduite à ce que le calendrier montre */
function calShape(s, j) {
  const ev = j && Array.isArray(j.events) ? j.events : [];
  if (s.k === 'tm') return ev.map(e => {
    const c = (e.competitions || [])[0] || {}, cs = c.competitors || [];
    const side = h => { const x = cs.find(q => q.homeAway === h) || {}, tm = x.team || {}; return { n: s.r.sp === 'soccer' ? tm.displayName || tm.shortDisplayName || '' : tm.shortDisplayName || tm.displayName || '', id: String(tm.id || x.id || '') }; };
    return { u: 'espn-' + e.id, id: String(e.id), sp: s.r.sp, lg: (e.league && e.league.slug) || s.r.lg, ln: (e.league && e.league.name) || '', d: Date.parse(e.date) || 0, tv: c.timeValid !== false,
      st: calStat(c), h: side('home'), a: side('away'), v: calVen(c.venue), wk: e.week && e.week.number && s.r.lg === 'nfl' ? e.week.number : 0, po: e.seasonType && e.seasonType.type === 3 ? 1 : 0 };
  }).filter(g => g.d && g.h.n && g.a.n);
  if (s.k === 'f1') { const out = []; ev.forEach(e => (e.competitions || []).forEach(c => { const ty = c.type && c.type.abbreviation, S = CAL_SES[ty]; if (!S) return;
    out.push({ u: 'f1-' + c.id, d: Date.parse(c.date) || 0, len: S[1], t: calGp(e.name) + ' · ' + S[0], v: calVen(e.circuit), st: calStat(c) }); })); return out.filter(x => x.d); }
  if (s.k === 'mm') return ev.map(e => {
    const cs = e.competitions || [], last = cs[cs.length - 1] || {}, m = /^(.*?):\s*(.+)$/.exec(e.name || '');
    const t = m ? m[1].trim() + ' · ' + m[2].replace(/\s+vs\.?\s+/gi, ' vs ').trim() : (e.name || 'UFC');
    const bouts = cs.map((c, i) => ({ f: (c.competitors || []).map(x => ({ id: String(x.id || (x.athlete && x.athlete.id) || ''), n: (x.athlete && x.athlete.displayName) || '' })), main: i === cs.length - 1 }));
    return { u: 'ufc-' + e.id, d: Date.parse(e.date) || 0, end: Date.parse(last.date) || 0, t, v: calVen((e.venues || [])[0] || last.venue), st: calStat(last), b: bouts };
  }).filter(x => x.d);
  return [];
}
/* texte iCalendar : échappement, lignes pliées à 75 octets, fins de ligne CRLF */
const calEsc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function calFold(line) {
  const enc = new TextEncoder(); if (enc.encode(line).length <= 75) return line;
  const out = []; let cur = '', n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; }
  out.push(cur); return out.join('\r\n ');
}
const calDt = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const calDay = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
const calYmd = t => calDay(t);
function calEvent(x, stamp) {
  const L = ['BEGIN:VEVENT', 'UID:' + x.u + '@fansight', 'DTSTAMP:' + stamp];
  if (x.allDay) L.push('DTSTART;VALUE=DATE:' + calDay(x.d), 'DTEND;VALUE=DATE:' + calDay(x.d + 86400e3));
  else L.push('DTSTART:' + calDt(x.d), 'DTEND:' + calDt(x.e));
  const pre = x.st === 'ppd' ? 'Reporté · ' : x.st === 'can' ? 'Annulé · ' : '';
  L.push('SUMMARY:' + calEsc(pre + x.t));
  if (x.v) L.push('LOCATION:' + calEsc(x.v));
  if (x.desc) L.push('DESCRIPTION:' + calEsc(x.desc));
  if (x.url) L.push('URL:' + x.url);
  if (x.cat) L.push('CATEGORIES:' + calEsc(x.cat));
  if (x.st === 'can') L.push('STATUS:CANCELLED');
  L.push('TRANSP:TRANSPARENT', 'END:VEVENT');
  return L.map(calFold).join('\r\n');
}
/* les événements du calendrier, du plus proche au plus lointain */
function calItems(o, data, t) {
  const seen = new Set(), out = [], lo = t - CAL.PAST, hi = t + CAL.AHEAD;
  const push = x => { if (seen.has(x.u) || x.d < lo || x.d > hi) return; seen.add(x.u); out.push(x); };
  data.tm.forEach(g => {
    const comp = CAL_LG[g.lg] || g.ln || '', tv = CAL_TV[g.lg];
    const t1 = g.sp === 'soccer' || g.sp === 'rugby' ? `${g.h.n} – ${g.a.n}` : `${g.a.n} – ${g.h.n}`; // comme dans l'app : en football et en rugby le club qui reçoit d'abord
    const desc = [[comp, g.wk ? `semaine ${g.wk}` : '', g.po ? 'playoffs' : ''].filter(Boolean).join(' · '), g.tv ? '' : 'Horaire à confirmer.', tv ? 'Diffuseur habituel en France : ' + tv + '.' : '',
].filter(Boolean).join('\n');
    push({ u: g.u, d: g.d, e: g.d + CAL_LEN[g.sp] * 3600e3, allDay: !g.tv, t: t1, v: g.v, desc, url: CAL_APP + '?m=' + g.id + '&d=' + calYmd(g.d), cat: comp, st: g.st });
  });
  data.f1.forEach(s => push({ u: s.u, d: s.d, e: s.d + s.len * 3600e3, t: s.t, v: s.v, desc: 'Formule 1.\nDiffuseur habituel en France : Canal+.', url: CAL_APP, cat: 'Formule 1', st: s.st }));
  data.mm.forEach(g => {
    const mine = g.b.filter(b => b.f.some(f => o.mm.includes(f.id)));
    if (!o.ufc && !mine.length) return;
    const main = g.b.find(b => b.main), vs = b => b.f.map(f => f.n).filter(Boolean).join(' contre ');
    const desc = [main && vs(main) ? 'Combat principal : ' + vs(main) + '.' : '', ...mine.filter(b => !b.main).map(b => 'Ton combattant : ' + vs(b) + '.'),
      mine.some(b => b.main) ? 'Ton combattant est au combat principal.' : '', 'Diffuseur habituel en France : RMC Sport.'].filter(Boolean).join('\n');
    push({ u: g.u, d: g.d, e: Math.max(g.end, g.d) + 3600e3, t: g.t, v: g.v, desc, url: CAL_APP, cat: 'UFC', st: g.st });
  });
  return out.sort((a, b) => a.d - b.d);
}
function calText(items, t) {
  const stamp = calDt(t);
  const head = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FanSight//Calendrier des suivis//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:FanSight',
    'X-WR-CALDESC:' + calEsc('Les matchs de tes suivis dans FanSight, mis à jour tout seuls. Sans les scores.'), 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  return [...head.map(calFold), ...items.map(x => calEvent(x, stamp)), 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

/* la lecture du calendrier : sans Origin (le calendrier du téléphone n'en envoie pas), CORS pour l'app seulement ;
   l'écriture (POST /cal/set, /cal/del) passe par la vérification de l'Origin, comme les alertes */
async function calRoute(request, env, path) {
  const origin = request.headers.get('Origin') || '', txt = { 'Content-Type': 'text/plain; charset=utf-8' };
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Méthode non autorisée', { status: 405, headers: Object.assign({ Allow: 'GET, HEAD' }, txt) });
  const m = /^\/cal\/([A-Za-z0-9_-]{22})\.ics$/.exec(path);
  if (!m) return new Response('Adresse inconnue', { status: 404, headers: txt });
  if (!env || !env.ALERTS) return new Response('Calendrier indisponible', { status: 503, headers: txt });
  const x = await env.ALERTS.get(env.ALERTS.idFromName('main')).fetch('https://alertes.invalid/cal?id=' + m[1]);
  if (x.status === 404) return new Response('Adresse inconnue', { status: 404, headers: txt });
  if (!x.ok) return new Response('Calendrier indisponible', { status: 502, headers: txt });
  const h = { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Disposition': 'inline; filename="fansight.ics"', 'X-Content-Type-Options': 'nosniff' };
  if (ORIGINS.includes(origin)) Object.assign(h, { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' });
  return new Response(request.method === 'HEAD' ? null : await x.text(), { headers: h });
}
async function calSetRoute(request, env, origin, path) {
  if (!env || !env.ALERTS) return fail(503, 'Calendrier indisponible', origin);
  if (request.method !== 'POST') return fail(405, 'Méthode non autorisée', origin);
  if (!/^application\/json\b/.test(request.headers.get('Content-Type') || '')) return fail(415, 'JSON attendu', origin);
  const body = await request.text(); if (body.length > 1024) return fail(413, 'Trop lourd', origin);
  const r = await env.ALERTS.get(env.ALERTS.idFromName('main')).fetch('https://alertes.invalid/' + (path === '/cal/set' ? 'calset' : 'caldel'), { method: 'POST', body, headers: { 'Content-Type': 'application/json' } });
  const out = new Response(r.body, r); Object.entries(cors(origin, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' })).forEach(([k, v]) => out.headers.set(k, v)); return out;
}

/* ---------- Copie vers un autre appareil (n° 10 de la liste du 29 décembre 2026 au soir) ----------
   L'app tire d'un code de huit caractères un numéro de dépôt et une clé, puis dépose ici ses réglages chiffrés. Le Worker ne reçoit ni le
   code ni la clé. Un dépôt est refusé après dix minutes, effacé au dépôt suivant ou au réveil des 30 minutes ; au bout de quarante numéros
   inconnus en dix minutes, toutes les lectures attendent. */
const XF = { TTL: 600e3, MAX_D: 90000, MAX: 60, MISS: 40 };
async function xferRoute(request, env, origin, path) {
  if (!env || !env.ALERTS) return fail(503, 'Copie indisponible', origin);
  const op = path.slice('/xfer/'.length); if (!['put', 'get', 'del'].includes(op)) return fail(404, 'Introuvable', origin);
  if (request.method !== 'POST') return fail(405, 'Méthode non autorisée', origin);
  if (!/^application\/json\b/.test(request.headers.get('Content-Type') || '')) return fail(415, 'JSON attendu', origin);
  const body = await request.text(); if (body.length > XF.MAX_D + 100) return fail(413, 'Trop lourd', origin);
  const r = await env.ALERTS.get(env.ALERTS.idFromName('main')).fetch('https://alertes.invalid/xf' + op, { method: 'POST', body, headers: { 'Content-Type': 'application/json' } });
  const out = new Response(r.body, r); Object.entries(cors(origin, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' })).forEach(([k, v]) => out.headers.set(k, v)); return out;
}

async function alRoute(request, env, origin, path) {
  const h = (r) => { const out = new Response(r.body, r); Object.entries(cors(origin, { 'Cache-Control': 'no-store' })).forEach(([k, v]) => out.headers.set(k, v)); return out; };
  if (!env || !env.ALERTS) return fail(503, 'Alertes indisponibles', origin);
  const sub = path.slice('/push'.length);
  if (!['/key', '/sub', '/del', '/test'].includes(sub)) return fail(404, 'Introuvable', origin);
  if ((sub === '/key') !== (request.method === 'GET')) return fail(405, 'Méthode non autorisée', origin);
  let body = null;
  if (request.method === 'POST') {
    if (!/^application\/json\b/.test(request.headers.get('Content-Type') || '')) return fail(415, 'JSON attendu', origin);
    body = await request.text(); if (body.length > AL.MAX_BODY) return fail(413, 'Trop lourd', origin);
  }
  const stub = env.ALERTS.get(env.ALERTS.idFromName('main'));
  return h(await stub.fetch('https://alertes.invalid' + sub, { method: request.method, body, headers: { 'Content-Type': 'application/json' } }));
}

const fail = (status, msg, origin) => new Response(msg, { status, headers: cors(origin || 'null', { 'Content-Type': 'text/plain; charset=utf-8' }) });

export default {
  // filet de sécurité des alertes : toutes les 30 min, le Durable Object vérifie qu'un réveil est prévu
  async scheduled(event, env, ctx) { if (env && env.ALERTS) ctx.waitUntil(env.ALERTS.get(env.ALERTS.idFromName('main')).fetch('https://alertes.invalid/tick', { method: 'POST' })); },
  async fetch(request, env, ctx) {
    const cp = new URL(request.url).pathname;
    if (cp.startsWith('/cal/') && cp.endsWith('.ics')) return calRoute(request, env, cp);
    const origin = request.headers.get('Origin') || '';
    if (!allowedOrigin(origin, new URL(request.url).hostname)) return fail(403, 'Origine non autorisée');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    const path = new URL(request.url).pathname;
    if (path.startsWith('/push/')) return alRoute(request, env, origin, path);
    if (path === '/cal/set' || path === '/cal/del') return calSetRoute(request, env, origin, path);
    if (path.startsWith('/xfer/')) return xferRoute(request, env, origin, path);
    if (request.method !== 'GET') return fail(405, 'Méthode non autorisée', origin);

    const qs = new URL(request.url).searchParams, raw = qs.get('url') || '', og = qs.get('og') === '1';
    if (qs.get('squad') === '1') return afSquad(qs, env, origin, new URL(request.url).hostname);
    if (qs.get('afm') === '1') return afmRoute(qs, env, origin);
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
