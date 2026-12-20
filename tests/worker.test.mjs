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
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), init });
  const u = new URL(url);
  if (u.hostname === 'site.api.espn.com')
    return new Response(JSON.stringify({ sports: [{ leagues: [{ teams: Array.from({ length: 20 }, (_, i) => ({ team: { id: String(i) } })) }] }] }),
      { status: 200, headers: { 'Content-Type': 'application/json;charset=UTF-8', 'Set-Cookie': 'suivi=1', 'X-Secret': 'non' } });
  if (u.pathname === '/redir-ok') return new Response('', { status: 301, headers: { Location: 'https://www.theguardian.com/football/rss' } });
  if (u.pathname === '/redir-bad') return new Response('', { status: 302, headers: { Location: 'https://evil.example.com/x' } });
  if (u.pathname === '/loop') return new Response('', { status: 302, headers: { Location: '/loop' } });
  if (u.pathname === '/absent') return new Response('introuvable', { status: 404 });
  if (u.pathname === '/redir-http') return new Response('', { status: 301, headers: { Location: 'http://www.theguardian.com/football/rss' } });
  if (u.pathname === '/lourd-annonce') return new Response('x', { status: 200, headers: { 'Content-Type': 'text/html', 'Content-Length': String(4 * 1024 * 1024) } });
  if (u.pathname === '/lourd' || u.pathname === '/moyen') {
    const total = (u.pathname === '/lourd' ? 4 : 2.5) * 1024 * 1024; let sent = 0; const chunk = new Uint8Array(64 * 1024).fill(97);
    return new Response(new ReadableStream({ pull(c) { if (sent >= total) return c.close(); sent += chunk.length; c.enqueue(chunk); } }), { status: 200, headers: { 'Content-Type': 'text/html' } });
  }
  return new Response('<rss><channel><title>ok</title></channel></rss>', { status: 200, headers: { 'Content-Type': 'application/rss+xml' } });
};

const O = 'https://yancey15793-sys.github.io';
const req = (target, { origin = O, method = 'GET', host = 'fansight-pwa.test' } = {}) =>
  W.fetch(new Request('https://' + host + '/' + (target === null ? '' : '?url=' + encodeURIComponent(target)), { method, headers: origin ? { Origin: origin } : {} }));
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

console.log(fails.length ? `\n${fails.length} test(s) du Worker en échec.` : '\nTous les tests du Worker passent.');
process.exit(fails.length ? 1 : 0);
