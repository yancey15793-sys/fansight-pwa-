/* FanSight · partie 1 : tests du Worker (worker.js), sans réseau.
   fetch est remplacé par un faux serveur : on vérifie ce que le Worker accepte, refuse,
   transmet et demande au cache de Cloudflare. */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const f = join(mkdtempSync(join(tmpdir(), 'fs-worker-')), 'worker.mjs');
writeFileSync(f, readFileSync(join(ROOT, 'worker.js'), 'utf8'));
const W = (await import(pathToFileURL(f).href)).default;

const calls = [];
// faux API-Football : erreurs en 200 avec un objet errors, comme le vrai
const AFX = { quota: false };
const afRes = (response, errors = []) => new Response(JSON.stringify({ errors, response }), { status: 200, headers: { 'Content-Type': 'application/json', 'x-ratelimit-requests-remaining': '97' } });
const afT = (id, name, country, national = false) => ({ team: { id, name, country, national, logo: `https://media.api-sports.io/football/teams/${id}.png` } });
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), init });
  const u = new URL(url);
  if (u.hostname === 'v3.football.api-sports.io') {
    if (init.headers?.['x-apisports-key'] !== 'cle-de-test') return afRes([], { token: 'Error/Missing application key.' });
    if (AFX.quota) return afRes([], { requests: 'You have reached the request limit for the day.' });
    const q = u.searchParams;
    if (u.pathname === '/teams') {
      const s = q.get('search');
      if (s === 'Liverpool') return afRes([afT(40, 'Liverpool', 'England'), afT(1234, 'Liverpool', 'Uruguay'), afT(5555, 'Liverpool W', 'England')]);
      if (s === 'germain') return afRes([afT(85, 'Paris Saint Germain', 'France'), afT(1611, 'Paris Saint Germain W', 'France')]);
      return afRes([]);
    }
    if (u.pathname === '/players/squads') {
      const id = +q.get('team');
      const names = { 40: ['Alisson Becker', 'Mohamed Salah'], 85: ['G. Donnarumma', 'O. Dembélé'] }[id];
      if (!names) return afRes([]);
      return afRes([{ team: { id, name: id === 40 ? 'Liverpool' : 'Paris Saint Germain', logo: '' }, players: names.map((n, i) => ({ id: id * 100 + i, name: n, age: 25 + i, number: i + 1, position: i ? 'Attacker' : 'Goalkeeper', photo: i === 1 && id === 85 ? 'http://evil.example/x.png' : `https://media.api-sports.io/football/players/${id * 100 + i}.png` })) }]);
    }
  }
  if (u.hostname === 'site.api.espn.com')
    return new Response(JSON.stringify({ sports: [{ leagues: [{ teams: Array.from({ length: 20 }, (_, i) => ({ team: { id: String(i) } })) }] }] }),
      { status: 200, headers: { 'Content-Type': 'application/json;charset=UTF-8', 'Set-Cookie': 'suivi=1', 'X-Secret': 'non' } });
  if (u.pathname === '/redir-ok') return new Response('', { status: 301, headers: { Location: 'https://www.theguardian.com/football/rss' } });
  if (u.pathname === '/redir-bad') return new Response('', { status: 302, headers: { Location: 'https://evil.example.com/x' } });
  if (u.pathname === '/loop') return new Response('', { status: 302, headers: { Location: '/loop' } });
  if (u.pathname === '/absent') return new Response('introuvable', { status: 404 });
  if (u.pathname === '/og-abs') return new Response('<html><head><meta content="https://cdn.foot01.com/img/a.jpg?w=1200&amp;h=630" property="og:image"></head><body>x</body></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
  if (u.pathname === '/og-rel') return new Response('<html><head><meta property="og:image" content="/img/b.jpg"></head></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
  if (u.pathname === '/og-http') return new Response('<html><head><meta name="twitter:image" content="http://cdn.sofoot.com/c.jpg"></head></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
  if (u.pathname === '/og-ld') return new Response('<html><head><script type="application/ld+json">{"image":{"@type":"ImageObject","url":"https:\\/\\/cdn.topmercato.com\\/d.jpg"}}</script></head></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
  if (u.pathname === '/og-none') return new Response('<html><head><title>x</title></head><body><img src="logo.svg"></body></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
  if (u.pathname === '/og-tard') { // l'en-tête n'arrive qu'après 2 Mo : rien n'est lu au-delà de 512 Ko
    let sent = 0; const chunk = new TextEncoder().encode('<!-- ' + 'x'.repeat(64 * 1024) + ' -->');
    return new Response(new ReadableStream({ pull(c) { if (sent > 2 * 1024 * 1024) { c.enqueue(new TextEncoder().encode('<meta property="og:image" content="https://cdn.foot01.com/tard.jpg"></head>')); return c.close(); } sent += chunk.length; c.enqueue(chunk); } }), { status: 200, headers: { 'Content-Type': 'text/html' } });
  }
  if (u.pathname === '/redir-http') return new Response('', { status: 301, headers: { Location: 'http://www.theguardian.com/football/rss' } });
  if (u.pathname === '/lourd-annonce') return new Response('x', { status: 200, headers: { 'Content-Type': 'text/html', 'Content-Length': String(4 * 1024 * 1024) } });
  if (u.pathname === '/lourd' || u.pathname === '/moyen') {
    const total = (u.pathname === '/lourd' ? 4 : 2.5) * 1024 * 1024; let sent = 0; const chunk = new Uint8Array(64 * 1024).fill(97);
    return new Response(new ReadableStream({ pull(c) { if (sent >= total) return c.close(); sent += chunk.length; c.enqueue(chunk); } }), { status: 200, headers: { 'Content-Type': 'text/html' } });
  }
  return new Response('<rss><channel><title>ok</title></channel></rss>', { status: 200, headers: { 'Content-Type': 'application/rss+xml' } });
};

const O = 'https://yancey15793-sys.github.io';
const req = (target, { origin = O, method = 'GET', host = 'fansight-pwa.test', og = false } = {}) =>
  W.fetch(new Request('https://' + host + '/' + (target === null ? '' : '?' + (og ? 'og=1&' : '') + 'url=' + encodeURIComponent(target)), { method, headers: origin ? { Origin: origin } : {} }));
// cache de Cloudflare simulé (caches.default)
const CACHE = new Map();
globalThis.caches = { default: { match: async k => { const v = CACHE.get(k.url); return v ? new Response(v) : undefined; }, put: async (k, r) => { CACHE.set(k.url, await r.text()); } } };
const ENV = { API_FOOTBALL_KEY: 'cle-de-test' };
const sq = (params, { origin = O, env = ENV } = {}) => W.fetch(new Request('https://fansight-pwa.test/?squad=1&' + params, { headers: origin ? { Origin: origin } : {} }), env);
const afCalls = () => calls.filter(c => c.url.startsWith('https://v3.football.api-sports.io')).length;
const ogIs = want => async r => { const j = await r.json(); return j.img !== want ? 'image ' + JSON.stringify(j.img) + ' au lieu de ' + JSON.stringify(want) : r.headers.get('access-control-allow-origin') !== O ? 'autorisation CORS absente' : ''; };
const last = () => calls[calls.length - 1];
const fails = [];
async function t(name, p, want, check) {
  const r = await p; let why = '';
  if (r.status !== want) why = `statut ${r.status} au lieu de ${want}`;
  else if (check) why = (await check(r)) || '';
  console.log((why ? 'ÉCHEC ' : 'OK    ') + name + (why ? ' : ' + why : ''));
  if (why) fails.push(name);
}

await t('liste des clubs ESPN depuis l\'app', req('https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/teams?limit=200'), 200, async r => {
  const j = await r.json();
  if (j.sports[0].leagues[0].teams.length !== 20) return 'contenu modifié';
  if (r.headers.get('access-control-allow-origin') !== O) return 'autorisation CORS absente';
  if (r.headers.get('set-cookie') || r.headers.get('x-secret')) return 'en-têtes du site transmis';
  if (last().init.cf?.cacheTtlByStatus?.['200-299'] !== 86400) return 'cache de 24 h non demandé';
  if (!/FanSight/.test(last().init.headers?.['User-Agent'] || '')) return 'agent FanSight absent';
});
await t('flux L\'Équipe (cache 5 min)', req('https://dwh.lequipe.fr/api/edito/rss?path=/Football/'), 200, async r =>
  !(await r.text()).includes('<rss') ? 'flux non transmis' : last().init.cf?.cacheTtlByStatus?.['200-299'] !== 300 ? 'cache de 5 min non demandé' : '');
await t('article BBC (cache 1 h)', req('https://www.bbc.com/sport/football/articles/abc'), 200, () =>
  last().init.cf?.cacheTtlByStatus?.['200-299'] !== 3600 ? 'cache de 1 h non demandé' : '');
await t('flux Basket Session accepté', req('https://www.basketsession.com/feed/'), 200, async r =>
  !(await r.text()).includes('<rss') ? 'flux non transmis' : '');
await t('flux YouTube d\'une chaîne officielle (cache 5 min)', req('https://www.youtube.com/feeds/videos.xml?playlist_id=UULFWJ2lWNubArHWmf3FIHbfcQ'), 200, () =>
  last().init.cf?.cacheTtlByStatus?.['200-299'] !== 300 ? 'cache de 5 min non demandé' : '');
await t('page YouTube autre que les flux refusée', req('https://www.youtube.com/watch?v=UDqRsJTSwss'), 403);
await t('faux domaine YouTube refusé (youtube.com.evil.io)', req('https://youtube.com.evil.io/feeds/videos.xml'), 403);
await t('flux Foot Mercato accepté', req('https://www.footmercato.net/flux-rss'), 200);
await t('flux The Athletic accepté', req('https://www.nytimes.com/athletic/rss/nba/'), 200);
await t('faux domaine refusé (nytimes.com.evil.io)', req('https://nytimes.com.evil.io/athletic/rss/nba/'), 403);
await t('sous-domaine accepté (feeds.bbci.co.uk)', req('https://feeds.bbci.co.uk/sport/football/rss.xml'), 200);
await t('page de test sur localhost', req('https://www.theguardian.com/football/rss', { origin: 'http://localhost:8767' }), 200);
await t('erreur du site transmise (404)', req('https://www.espn.com/absent'), 404);
await t('site hors liste refusé', req('https://example.com/'), 403);
await t('faux domaine refusé (espn.com.evil.io)', req('https://espn.com.evil.io/x'), 403);
await t('faux domaine refusé (notespn.com)', req('https://notespn.com/x'), 403);
await t('lien en http lu en https (anciens liens d\'articles)', req('http://www.espn.com/x'), 200, () =>
  last().url !== 'https://www.espn.com/x' ? 'demandé en ' + last().url : '');
await t('redirection vers http lue en https', req('https://www.espn.com/redir-http'), 200, () =>
  last().url !== 'https://www.theguardian.com/football/rss' ? 'demandé en ' + last().url : '');
await t('localhost refusé sur le Worker de production', req('https://www.theguardian.com/football/rss', { origin: 'http://localhost:8767', host: 'fansight-pwa.yancey15793.workers.dev' }), 403);
await t('localhost accepté sur un aperçu de branche', req('https://www.theguardian.com/football/rss', { origin: 'http://localhost:8767', host: '3b8312f7-fansight-pwa.yancey15793.workers.dev' }), 200);
await t('l\'app acceptée sur le Worker de production', req('https://www.theguardian.com/football/rss', { host: 'fansight-pwa.yancey15793.workers.dev' }), 200);
await t('réponse annoncée trop lourde refusée (plus de 3 Mo)', req('https://www.espn.com/lourd-annonce'), 502);
await t('réponse trop lourde coupée en cours de lecture', req('https://www.espn.com/lourd'), 200, async r => {
  try { const b = await r.arrayBuffer(); return b.byteLength > 3 * 1024 * 1024 ? 'transmise en entier (' + b.byteLength + ' octets)' : ''; } catch (e) { return ''; }
});
await t('réponse de 2,5 Mo transmise en entier', req('https://www.espn.com/moyen'), 200, async r => {
  const b = await r.arrayBuffer(); return b.byteLength !== 2.5 * 1024 * 1024 ? b.byteLength + ' octets reçus' : '';
});
await t('protocole ftp: refusé', req('ftp://www.espn.com/x'), 400);
await t('autre origine refusée', req('https://www.theguardian.com/football/rss', { origin: 'https://evil.example.com' }), 403);
await t('requête sans origine refusée', req('https://www.theguardian.com/football/rss', { origin: '' }), 403);
await t('protocole file: refusé', req('file:///etc/passwd'), 400);
await t('adresse trop longue refusée', req('https://www.espn.com/' + 'a'.repeat(2100)), 400);
await t('redirection vers un site de la liste suivie', req('https://www.espn.com/redir-ok'), 200);
await t('redirection hors liste refusée', req('https://www.espn.com/redir-bad'), 403);
await t('boucle de redirections arrêtée', req('https://www.espn.com/loop'), 502);
await t('POST refusé', req('https://www.espn.com/', { method: 'POST' }), 405);
await t('pré-vol OPTIONS accepté', req('https://www.espn.com/', { method: 'OPTIONS' }), 204);
await t('adresse manquante', req(null), 400);
await t('flux Onze Mondial accepté', req('https://www.onzemondial.com/rss/index.html'), 200);
await t('flux Foot01 accepté', req('https://www.foot01.com/news.rss'), 200);
await t('flux So Foot (Feedburner) accepté', req('https://feeds.feedburner.com/SoFoot'), 200);
await t('flux So Foot (site) accepté', req('https://www.sofoot.com/rss'), 200);
await t('flux Top Mercato accepté', req('https://www.topmercato.com/feed/'), 200);
await t('autre flux Google refusé (feeds.google.com)', req('https://news.google.com/rss'), 403);
await t('image de partage : og:image après content, &amp; décodé', req('https://www.foot01.com/og-abs', { og: true }), 200, ogIs('https://cdn.foot01.com/img/a.jpg?w=1200&h=630'));
await t('image de partage : adresse relative résolue', req('https://www.sofoot.com/og-rel', { og: true }), 200, ogIs('https://www.sofoot.com/img/b.jpg'));
await t('image de partage : twitter:image en http lue en https', req('https://www.sofoot.com/og-http', { og: true }), 200, ogIs('https://cdn.sofoot.com/c.jpg'));
await t('image de partage : données structurées', req('https://www.topmercato.com/og-ld', { og: true }), 200, ogIs('https://cdn.topmercato.com/d.jpg'));
await t('image de partage absente : null, gardé 10 min', req('https://www.onzemondial.com/og-none', { og: true }), 200, async r => (await ogIs(null)(r)) || (r.headers.get('cache-control') !== 'public, max-age=600' ? 'cache ' + r.headers.get('cache-control') : ''));
await t('image de partage : rien lu au-delà de 512 Ko', req('https://www.foot01.com/og-tard', { og: true }), 200, ogIs(null));
await t('image de partage : page en erreur, null', req('https://www.espn.com/absent', { og: true }), 200, ogIs(null));
await t('image de partage : site hors liste refusé', req('https://example.com/a', { og: true }), 403);

// ---- photos des joueurs (API-Football) ----
await t('effectif : clé absente du Worker (503)', sq('name=Liverpool&country=England', { env: {} }), 503);
await t('effectif : origine inconnue refusée', sq('name=Liverpool&country=England', { origin: 'https://evil.example.com' }), 403);
await t('effectif : nom manquant (400)', sq('name=Li&country=England'), 400);
{ const before = afCalls();
  await t('effectif de Liverpool (Angleterre, pas l\'Uruguay ni l\'équipe féminine) avec photos', sq('name=Liverpool&country=England'), 200, async r => {
    const txt = await r.text(), j = JSON.parse(txt);
    if (j.team?.id !== 40) return 'club ' + j.team?.id;
    if (j.players.length !== 2 || !j.players.every(p => /^https:\/\/media\.api-sports\.io\/football\/players\/\d+\.png$/.test(p.photo))) return 'photos ' + JSON.stringify(j.players);
    if (txt.includes('cle-de-test')) return 'la clé est dans la réponse';
    if (r.headers.get('access-control-allow-origin') !== O) return 'autorisation CORS absente';
    if (r.headers.get('x-af-remaining') !== '97') return 'quota restant absent';
    if (afCalls() - before !== 2) return (afCalls() - before) + ' requêtes à API-Football au lieu de 2';
  });
  const b2 = afCalls();
  await t('effectif de Liverpool redemandé : servi par le cache, aucune requête', sq('name=Liverpool&country=England'), 200, () => afCalls() !== b2 ? 'nouvelle requête à API-Football' : '');
}
await t('« Paris Saint-Germain » : nom complet introuvable, cherché par « germain », photo http écartée', sq('name=' + encodeURIComponent('Paris Saint-Germain') + '&country=France'), 200, async r => {
  const j = await r.json();
  return j.team?.id !== 85 ? 'club ' + j.team?.id : j.players[1].photo !== '' ? 'photo hors media.api-sports.io gardée' : '';
});
await t('effectif par numéro de club, sans recherche', sq('team=40'), 200, async r => (await r.json()).players.length !== 2 ? 'effectif' : '');
await t('club introuvable (404)', sq('name=Inconnu%20United&country=England'), 404);
AFX.quota = true; CACHE.delete('https://af-cache.fansight.invalid/squad?t=40');
await t('quota du jour atteint : erreur 502, rien gardé', sq('team=40'), 502, async r => /request limit/.test((await r.json()).error) ? (CACHE.has('https://af-cache.fansight.invalid/squad?t=40') ? 'erreur mise en cache' : '') : 'message absent');
AFX.quota = false;
await t('après le quota : l\'effectif revient', sq('team=40'), 200);

console.log(fails.length ? `\n${fails.length} test(s) du Worker en échec.` : '\nTous les tests du Worker passent.');
process.exit(fails.length ? 1 : 0);
