/* FanSight · tests du centre de match côté Worker (demande n° 58) : xG et notes d'API-Football, sans réseau.
   Le Durable Object tourne avec un faux stockage et une horloge réglée à la main ; API-Football répond avec de vraies
   réponses enregistrées le 23 décembre 2026 (fixtures/match/api-football.json, Olympiakos–AEK). */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const f = join(mkdtempSync(join(tmpdir(), 'fs-match-')), 'worker.mjs');
writeFileSync(f, readFileSync(join(ROOT, 'worker.js'), 'utf8'));
const mod = await import(pathToFileURL(f).href);
const W = mod.default, Alerts = mod.Alerts;
const AF = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/match/api-football.json'), 'utf8'));
const O = 'https://yancey15793-sys.github.io';
const fails = [];
async function t(name, fn) { let msg = ''; try { msg = (await fn()) || ''; } catch (e) { msg = 'exception : ' + (e && e.stack || e); } console.log((msg ? 'ÉCHEC ' : 'OK    ') + name + (msg ? ' — ' + msg : '')); if (msg) fails.push(name); }

function store() {
  const m = new Map(); let alarm = null; const cp = v => v === undefined ? undefined : structuredClone(v);
  return { m, async get(k) { return cp(m.get(k)); }, async put(k, v) { m.set(k, cp(v)); }, async delete(k) { return m.delete(k); },
    async list({ prefix = '', limit = Infinity } = {}) { const o = new Map(); for (const [k, v] of [...m.entries()].sort()) { if (k.startsWith(prefix)) o.set(k, cp(v)); if (o.size >= limit) break; } return o; },
    async getAlarm() { return alarm; }, async setAlarm(x) { alarm = x; }, async deleteAlarm() { alarm = null; } };
}
const NET = { calls: [], live: false, quota: false };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.origin !== 'https://v3.football.api-sports.io') throw new Error('réseau interdit : ' + u);
  NET.calls.push(u.pathname + u.search);
  if ((init.headers || {})['x-apisports-key'] !== 'cle-de-test') return Response.json({ errors: { token: 'clé' }, response: [] });
  if (NET.quota) return Response.json({ errors: { requests: 'You have reached the request limit for the day' }, response: [] });
  if (u.pathname === '/fixtures') return Response.json({ errors: [], response: AF.fixtures.map(x => NET.live && x.fixture.id === 1593376 ? Object.assign({}, x, { fixture: Object.assign({}, x.fixture, { status: { short: '2H' } }) }) : x) });
  if (u.pathname === '/fixtures/statistics') return Response.json({ errors: [], response: u.searchParams.get('fixture') === '1593376' ? AF.statistics : [] });
  if (u.pathname === '/fixtures/players') return Response.json({ errors: [], response: u.searchParams.get('fixture') === '1593376' ? AF.players : [] });
  return Response.json({ errors: [], response: [] });
};

const fx = AF.fixtures.find(x => x.fixture.id === 1593376); const K = fx.fixture.timestamp; // coup d'envoi
let clock = K * 1000 + 3 * 3600e3; // trois heures après le coup d'envoi : match fini
const DO = new Alerts({ storage: store() }, { API_FOOTBALL_KEY: 'cle-de-test' }); DO.now = () => clock;
const env = { API_FOOTBALL_KEY: 'cle-de-test', ALERTS: { idFromName: n => n, get: () => ({ fetch: (u, i) => DO.fetch(new Request(u, i)) }) } };
const ask = (q, origin = O) => W.fetch(new Request('https://fansight-pwa.test/?afm=1&' + q, { headers: origin ? { Origin: origin } : {} }), env);
const Q = (h = 'Olympiacos', a = 'AEK Athens', d = '2026-12-23', k = K) => `d=${d}&k=${k}&h=${encodeURIComponent(h)}&a=${encodeURIComponent(a)}`;

await t('match trouvé malgré les noms différents d’ESPN (Olympiacos, AEK Athens) : xG, tirs dans la surface, notes', async () => {
  const r = await ask(Q()); if (r.status !== 200) return 'statut ' + r.status;
  if (r.headers.get('access-control-allow-origin') !== O) return 'autorisation CORS absente';
  if (r.headers.get('cache-control') !== 'no-store') return 'cache ' + r.headers.get('cache-control');
  const j = await r.json();
  if (!j.ok || !j.fin) return 'réponse ' + JSON.stringify(j).slice(0, 120);
  if (JSON.stringify(j.xg) !== '[0.86,0.97]') return 'xG ' + JSON.stringify(j.xg);
  if (j.st.h.sib !== 9 || j.st.a.sob !== 6) return 'tirs ' + JSON.stringify(j.st);
  const all = [...j.pl.h, ...j.pl.a];
  if (all.some(p => !p.min)) return 'un remplaçant pas entré est gardé';
  const roca = j.pl.h.find(p => /Roca/.test(p.n)); if (!roca || roca.r !== 7.82 || roca.g !== 1) return 'Roca ' + JSON.stringify(roca);
  // le brassard (compositions sur un terrain) : un booléen ; ce jour-là, API-Football n'a marqué aucun capitaine
  if (all.some(p => p.cap !== false)) return 'brassard ' + JSON.stringify(all.find(p => p.cap !== false));
  if (all.some(p => p.ph && !/^https:\/\/media\.api-sports\.io\/football\/players\/\d+\.png$/.test(p.ph))) return 'photo hors d’API-Football';
  return NET.calls.length === 3 ? '' : NET.calls.length + ' requêtes au lieu de 3';
});
await t('match fini : plus jamais redemandé, même des jours plus tard (hors de la fenêtre gratuite)', async () => {
  const n = NET.calls.length; clock += 10 * 86400e3;
  const j = await (await ask(Q())).json(); clock -= 10 * 86400e3;
  return !j.ok || !j.xg ? 'données perdues' : NET.calls.length !== n ? 'API-Football redemandée' : '';
});
await t('hors de la fenêtre de l’offre gratuite et rien de gardé : aucune requête', async () => {
  const n = NET.calls.length; const j = await (await ask(Q('Brighton & Hove Albion', 'Ipswich Town', '2026-12-20', 1797948000))).json();
  return j.ok ? 'réponse ok' : NET.calls.length !== n ? 'API-Football demandée' : j.why !== 'hors de la fenêtre' ? j.why : '';
});
await t('match pas commencé : rien demandé', async () => {
  const n = NET.calls.length; const j = await (await ask(Q('Olympiacos', 'AEK Athens', '2026-12-24', Math.round(clock / 1000) + 3600))).json();
  return j.ok || NET.calls.length !== n ? 'demandé trop tôt' : '';
});
await t('match absent de la liste du jour : « introuvable », la liste du jour n’est pas relue', async () => {
  const n = NET.calls.length; const j = await (await ask(Q('Liverpool', 'Arsenal'))).json();
  return j.why !== 'match introuvable' ? 'réponse ' + JSON.stringify(j) : NET.calls.length !== n ? 'liste relue (' + (NET.calls.length - n) + ')' : '';
});
await t('en direct : statistiques toutes les 10 min, joueurs toutes les 30 min, puis une dernière lecture à la fin', async () => {
  const D2 = new Alerts({ storage: store() }, { API_FOOTBALL_KEY: 'cle-de-test' }); let c2 = K * 1000 + 50 * 60e3; D2.now = () => c2;
  const e2 = Object.assign({}, env, { ALERTS: { idFromName: n => n, get: () => ({ fetch: (u, i) => D2.fetch(new Request(u, i)) }) } });
  const a2 = () => W.fetch(new Request('https://fansight-pwa.test/?afm=1&' + Q(), { headers: { Origin: O } }), e2).then(r => r.json());
  NET.live = true; const n0 = NET.calls.length;
  let j = await a2(); if (!j.ok || j.fin) return 'premier appel ' + JSON.stringify(j).slice(0, 80);
  const n1 = NET.calls.length - n0; if (n1 !== 3) return n1 + ' requêtes au premier appel';
  c2 += 5 * 60e3; await a2(); if (NET.calls.length - n0 !== 3) return 'relu avant 10 min';
  c2 += 6 * 60e3; j = await a2(); const n2 = NET.calls.length - n0; if (n2 !== 4) return n2 + ' requêtes après 11 min (statistiques seules attendues)';
  if (!j.pl) return 'joueurs perdus entre deux lectures';
  c2 += 20 * 60e3; await a2(); const n3 = NET.calls.length - n0; if (n3 !== 7) return n3 + ' requêtes après 31 min (liste, statistiques et joueurs attendus)';
  NET.live = false; c2 += 70 * 60e3; j = await a2(); if (!j.fin) return 'fin non vue';
  const n4 = NET.calls.length; c2 += 60 * 60e3; await a2(); return NET.calls.length !== n4 ? 'redemandé après la fin' : '';
});
await t('budget : 8 requêtes par minute au plus, puis la dernière réponse gardée', async () => {
  const D3 = new Alerts({ storage: store() }, { API_FOOTBALL_KEY: 'cle-de-test' }); D3.now = () => K * 1000 + 3 * 3600e3;
  await D3.st.put('afq', { day: new Date(D3.now()).toISOString().slice(0, 10), n: 0, r: Array(7).fill(D3.now()) });
  const n = NET.calls.length; const j = await D3.afm(new URLSearchParams(Q()));
  return NET.calls.length - n !== 1 ? (NET.calls.length - n) + ' requêtes' : j.why !== 'quota' ? 'réponse ' + JSON.stringify(j).slice(0, 80) : '';
});
await t('quota du jour atteint chez API-Football : rien de gardé à tort', async () => {
  const D4 = new Alerts({ storage: store() }, { API_FOOTBALL_KEY: 'cle-de-test' }); D4.now = () => K * 1000 + 3 * 3600e3;
  NET.quota = true; const j = await D4.afm(new URLSearchParams(Q())); NET.quota = false;
  if (j.ok) return 'réponse ok';
  const j2 = await D4.afm(new URLSearchParams(Q())); return j2.ok ? '' : 'pas réessayé après le quota : ' + JSON.stringify(j2).slice(0, 80);
});
await t('sans clé : réponse vide, aucune requête', async () => {
  const D5 = new Alerts({ storage: store() }, {}); D5.now = () => K * 1000 + 3 * 3600e3; const n = NET.calls.length;
  const j = await D5.afm(new URLSearchParams(Q())); return j.ok || NET.calls.length !== n ? 'demandé sans clé' : '';
});
await t('demande invalide ou origine refusée', async () => {
  const a = await (await ask('d=hier&k=1&h=a&a=b')).json(); if (a.ok || a.why !== 'demande invalide') return 'demande invalide acceptée';
  const r = await ask(Q(), 'https://pirate.example'); return r.status !== 403 ? 'origine acceptée (' + r.status + ')' : '';
});

console.log(fails.length ? `\n${fails.length} test(s) en échec.` : '\nTous les tests du centre de match passent.');
process.exit(fails.length ? 1 : 0);
