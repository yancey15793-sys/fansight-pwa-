/* FanSight · tests des alertes du Worker (Durable Object Alerts), sans réseau.
   Le Durable Object tourne ici avec un faux stockage (le même jeu de méthodes que celui de Cloudflare) et une horloge
   réglée à la main ; fetch est remplacé : ESPN répond avec de vrais résumés enregistrés (fixtures/alertes/resumes.json,
   le 23 décembre 2026), et chaque envoi aux services push est gardé, puis déchiffré comme le ferait l'iPhone. */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const f = join(mkdtempSync(join(tmpdir(), 'fs-alertes-')), 'worker.mjs');
writeFileSync(f, readFileSync(join(ROOT, 'worker.js'), 'utf8'));
const mod = await import(pathToFileURL(f).href);
const W = mod.default, Alerts = mod.Alerts;
const RES = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/alertes/resumes.json'), 'utf8'));
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
const O = 'https://yancey15793-sys.github.io';
const fails = [];
async function t(name, fn) { let msg = ''; try { msg = (await fn()) || ''; } catch (e) { msg = 'exception : ' + (e && e.stack || e); } console.log((msg ? 'ÉCHEC ' : 'OK    ') + name + (msg ? ' — ' + msg : '')); if (msg) fails.push(name); }

/* ---- faux stockage d'un Durable Object (API clé-valeur et réveil) ---- */
function store() {
  const m = new Map(); let alarm = null;
  const cp = v => v === undefined ? undefined : structuredClone(v);
  return { m, get alarm() { return alarm; },
    async get(k) { return cp(m.get(k)); }, async put(k, v) { m.set(k, cp(v)); }, async delete(k) { return m.delete(k); },
    async list({ prefix = '', limit = Infinity } = {}) { const o = new Map(); for (const [k, v] of [...m.entries()].sort()) { if (k.startsWith(prefix)) o.set(k, cp(v)); if (o.size >= limit) break; } return o; },
    async getAlarm() { return alarm; }, async setAlarm(x) { alarm = x; }, async deleteAlarm() { alarm = null; } };
}

/* ---- faux réseau ---- */
const NET = { sched: {}, sum: {}, sb: {}, push: [], status: {}, espn: [] };
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith(ESPN)) {
    NET.espn.push(u);
    const m = u.match(/sports\/(.+?)\/teams\/(\d+)\/schedule/); if (m) return Response.json(NET.sched[`${m[1]}:${m[2]}`] || { events: [] });
    const s = u.match(/sports\/(.+?)\/summary\?event=(\d+)/); if (s && NET.sum[s[2]]) return Response.json(NET.sum[s[2]]);
    const sb = u.match(/sports\/(.+?)\/scoreboard\?dates=/); if (sb && NET.sb[sb[1]]) return Response.json({ events: [NET.sb[sb[1]]] }); // F1, tennis, UFC : le tableau du jour
    return new Response('{}', { status: 404 });
  }
  if (/^https:\/\/(web\.push\.apple\.com|fcm\.googleapis\.com)\//.test(u)) { NET.push.push({ url: u, init }); return new Response('', { status: NET.status[u] || 201 }); }
  throw new Error('réseau interdit : ' + u);
};

/* ---- un iPhone abonné : clés de chiffrement et déchiffrement d'un message (RFC 8291) ---- */
const b64u = b => Buffer.from(b).toString('base64url'), unb = s => new Uint8Array(Buffer.from(s, 'base64url'));
async function phone(n) {
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { kp, auth, sub: { endpoint: 'https://web.push.apple.com/QF-tel-' + n, keys: { p256dh: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)), auth: b64u(auth) } } };
}
const hk = async (salt, ikm, info, len) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));
const cat = (...a) => Buffer.concat(a.map(x => Buffer.from(x)));
async function decrypt(ph, body) {
  const b = new Uint8Array(body), salt = b.slice(0, 16), idl = b[20], as = b.slice(21, 21 + idl), ct = b.slice(21 + idl);
  const ua = unb(ph.sub.keys.p256dh);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, ph.kp.privateKey, 256));
  const ikm = await hk(ph.auth, ecdh, cat(Buffer.from('WebPush: info\0'), ua, as), 32);
  const key = await crypto.subtle.importKey('raw', await hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12) }, key, ct));
  if (pt[pt.length - 1] !== 2) throw new Error('délimiteur final absent');
  return JSON.parse(Buffer.from(pt.slice(0, -1)).toString('utf8'));
}
async function vapidOk(auth, endpoint, pub, now) {
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(auth || ''); if (!m) return 'en-tête VAPID mal formé';
  if (m[4] !== pub) return 'clé publique différente de /push/key';
  const p = JSON.parse(Buffer.from(m[2], 'base64url')); if (p.aud !== new URL(endpoint).origin) return 'aud ' + p.aud;
  if (!(p.exp > now / 1000) || p.exp - now / 1000 > 24 * 3600) return 'exp ' + p.exp;
  const k = await crypto.subtle.importKey('raw', unb(m[4]), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  return (await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, unb(m[3]), Buffer.from(m[1] + '.' + m[2]))) ? '' : 'signature fausse';
}

/* ---- un Durable Object et l'enveloppe du Worker ---- */
function make() {
  const st = store(); const d = new Alerts({ storage: st }, {}); let T = Date.parse('2026-12-19T12:00Z'); d.now = () => T;
  const env = { ALERTS: { idFromName: () => 'main', get: () => ({ fetch: (u, i) => d.fetch(new Request(u, i)) }) } };
  const call = (path, body, { method = body ? 'POST' : 'GET', origin = O, ct = 'application/json' } = {}) =>
    W.fetch(new Request('https://fansight-pwa.yancey15793.workers.dev' + path, { method, headers: Object.assign({ Origin: origin }, body ? { 'Content-Type': ct } : {}), body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }), env);
  return { st, d, env, call, set: x => { T = x; }, get T() { return T; } };
}
const L = { 'soccer/eng.1': 'Premier League', 'soccer/esp.1': 'LaLiga', 'soccer/eng.league_cup': 'Coupe de la Ligue anglaise', 'basketball/nba': 'NBA' };
const LIV = { sp: 'soccer', lg: 'eng.1', id: '364', c: ['eng.league_cup'] };
const body = (ph, o = {}) => Object.assign({ s: ph.sub, tz: 'America/Guadeloupe', a: { kick: true, goal: true, red: true, end: true, night: true }, t: [LIV], b: [], m: [], spo: { t: [], l: [] }, L }, o);

/* l'état du match Liverpool – Spurs (19 décembre 2026) à une minute donnée, tiré du vrai résumé ESPN */
const LS = RES['401879200'], KICK = Date.parse(LS.header.competitions[0].date);
function state(st, upto = null, sc = ['', '']) {
  const j = structuredClone(LS); const c = j.header.competitions[0];
  c.status.type = { name: st === 'pre' ? 'STATUS_SCHEDULED' : st === 'in' ? 'STATUS_SECOND_HALF' : 'STATUS_FULL_TIME', state: st, completed: st === 'post' };
  if (st !== 'post') { c.competitors.find(x => x.homeAway === 'home').score = sc[0]; c.competitors.find(x => x.homeAway === 'away').score = sc[1];
    j.keyEvents = upto == null ? [] : j.keyEvents.slice(0, j.keyEvents.findIndex(e => e.clock.displayValue === upto) + 1); }
  return j;
}
NET.sched['soccer/eng.1:364'] = { events: [{ id: '401879200', date: '2026-12-19T17:30Z', league: { slug: 'eng.1' } }] };
const sent = async (phs) => { const out = []; for (const p of NET.push) { const ph = phs.find(x => x.sub.endpoint === p.url); out.push({ who: ph ? ph.n : p.url, ...(ph ? await decrypt(ph, await new Response(p.init.body).arrayBuffer()) : {}) }); } NET.push = []; return out; };
const fmt = l => l.map(x => `${x.who}: ${x.t} / ${x.b}`).join(' | ');

// ---- routes du Worker ----
const A = make();
const P1 = Object.assign(await phone(1), { n: 'suit Liverpool' });
let PUB = '';
await t('/push/key : clé publique VAPID (65 octets), créée une fois et gardée', async () => {
  const r = await A.call('/push/key'); const j = await r.json(); PUB = j.key;
  if (r.status !== 200 || unb(j.key).length !== 65 || unb(j.key)[0] !== 4) return 'clé ' + j.key;
  if (r.headers.get('access-control-allow-origin') !== O || r.headers.get('cache-control') !== 'no-store') return 'en-têtes';
  if ((await (await A.call('/push/key')).json()).key !== j.key) return 'clé refaite au deuxième appel';
  if (JSON.stringify([...A.st.m.keys()]) !== '["vapid"]') return 'stockage ' + [...A.st.m.keys()];
});
await t('origine inconnue refusée (403)', async () => (await A.call('/push/key', null, { origin: 'https://evil.example.com' })).status === 403 ? '' : 'pas 403');
await t('/push/sub en GET refusé (405), sans JSON refusé (415), trop lourd refusé (413), route inconnue (404)', async () => {
  const a = (await A.call('/push/sub')).status, b = (await A.call('/push/sub', 'x', { ct: 'text/plain' })).status, c = (await A.call('/push/sub', 'x'.repeat(30000))).status, d = (await A.call('/push/xyz', {})).status;
  return [a, b, c, d].join() === '405,415,413,404' ? '' : [a, b, c, d].join();
});
await t('abonnement vers un serveur qui n\'est pas un service push : refusé (400), rien gardé', async () => {
  const r = await A.call('/push/sub', body(P1, { s: { endpoint: 'https://evil.example.com/x', keys: P1.sub.keys } }));
  const r2 = await A.call('/push/sub', body(P1, { s: { endpoint: P1.sub.endpoint, keys: { p256dh: 'court', auth: P1.sub.keys.auth } } }));
  return r.status === 400 && r2.status === 400 && ![...A.st.m.keys()].some(k => k.startsWith('s:')) ? '' : r.status + ' ' + r2.status;
});
await t('abonnement accepté : gardé nettoyé (types, champs inconnus écartés), réveil prévu', async () => {
  const r = await A.call('/push/sub', body(P1, { a: { kick: 'oui', goal: false }, tz: 'Pas/Une_Zone', extra: 'x', t: [LIV, { sp: 'curling', lg: 'x', id: '1' }, { sp: 'soccer', lg: '../../x', id: '2' }] }));
  const s = [...(await A.st.list({ prefix: 's:' })).values()][0];
  if (r.status !== 200 || !s) return 'statut ' + r.status;
  if (s.extra || s.tz !== 'UTC' || s.a.goal !== false || s.a.kick !== true || s.t.length !== 1) return JSON.stringify(s);
  return A.st.alarm && A.st.alarm - A.T <= 5000 ? '' : 'réveil ' + A.st.alarm;
});
await t('/push/test : une alerte chiffrée, signée (VAPID), lisible par l\'iPhone ; une seule par minute', async () => {
  const r = await A.call('/push/test', { endpoint: P1.sub.endpoint }); const out = await sent([P1]);
  if (r.status !== 200 || out.length !== 1 || out[0].t !== 'Les alertes marchent') return r.status + ' ' + JSON.stringify(out);
  const r2 = await A.call('/push/test', { endpoint: P1.sub.endpoint });
  const u = await A.call('/push/test', { endpoint: 'https://web.push.apple.com/inconnu' });
  return r2.status === 429 && u.status === 404 ? '' : r2.status + ' ' + u.status;
});
await t('en-têtes d\'un envoi : aes128gcm, TTL, urgence, jeton VAPID pour l\'origine d\'Apple', async () => {
  A.set(A.T + 61e3); await A.call('/push/test', { endpoint: P1.sub.endpoint }); const p = NET.push[0]; NET.push = [];
  const h = p.init.headers; if (h['Content-Encoding'] !== 'aes128gcm' || h.TTL !== '600' || h.Urgency !== 'high') return JSON.stringify(h);
  return vapidOk(h.Authorization, p.url, PUB, A.T);
});
await t('/push/del : l\'abonnement est oublié', async () => { await A.call('/push/del', { endpoint: P1.sub.endpoint }); return (await A.st.list({ prefix: 's:' })).size ? 'toujours là' : ''; });

// ---- un vrai match : Liverpool 2–1 Tottenham, 19 décembre 2026 ----
const M = make();
const phs = [];
const sub = async (n, o) => { const p = Object.assign(await phone(phs.length + 10), { n }); phs.push(p); const r = await M.call('/push/sub', body(p, o)); if (r.status !== 200) throw new Error('abonnement ' + n + ' : ' + r.status); return p; };
await sub('suit Liverpool');
await sub('sans spoiler sur Liverpool', { spo: { t: ['soccer:364'], l: [] } });
await sub('suit le Real Madrid', { t: [{ sp: 'soccer', lg: 'esp.1', id: '86', c: [] }] });
await sub('cloche sur le match', { t: [], b: [{ id: '401879200', sp: 'soccer', lg: 'eng.1', d: KICK }] });
await sub('match coupé', { m: ['401879200'] });
await sub('buts coupés', { a: { kick: true, goal: false, red: true, end: true, night: true } });
await sub('à Tokyo (nuit calme)', { tz: 'Asia/Tokyo' });
const run = async (at, sum) => { M.set(at); if (sum) NET.sum['401879200'] = sum; NET.espn = []; await M.d.alarm(); return sent(phs); };

await t('12 h : calendriers lus (championnat et coupe) ; prochain réveil 20 min avant le coup d\'envoi', async () => {
  const out = await run(Date.parse('2026-12-19T12:00Z'));
  if (out.length) return 'envoi ' + fmt(out);
  if (!NET.espn.some(u => /eng\.1\/teams\/364\/schedule\?fixture=true/.test(u)) || !NET.espn.some(u => /eng\.league_cup\/teams\/364\/schedule/.test(u))) return NET.espn.join(' ');
  if (NET.espn.some(u => /\/teams\/86\//.test(u)) !== true) return 'calendrier du Real Madrid non lu';
  return M.st.alarm === Date.parse('2026-12-19T12:30Z') ? '' : 'réveil ' + new Date(M.st.alarm).toISOString() + ' (le filet des 30 min)';
});
await t('17 h 12 : le match entre dans la fenêtre, premier regard (rien envoyé), réveil dans 20 s', async () => {
  const out = await run(KICK - 18 * 60e3, state('pre'));
  return out.length ? fmt(out) : M.st.alarm - M.T === 20e3 ? '' : 'réveil ' + (M.st.alarm - M.T);
});
await t('17 h 16 : « Coup d’envoi dans 15 min » à qui suit le match, sauf match coupé et nuit calme à Tokyo', async () => {
  const out = await run(KICK - 14 * 60e3, state('pre'));
  const who = out.map(x => x.who).sort().join(', ');
  if (who !== 'buts coupés, cloche sur le match, sans spoiler sur Liverpool, suit Liverpool') return who;
  return out.every(x => x.t === 'Liverpool – Spurs' && x.b === 'Coup d’envoi dans 15 min · Premier League' && x.u === './?m=401879200') ? '' : fmt(out);
});
await t('17 h 16 et 20 s : rien de nouveau, rien d\'envoyé (pas de doublon)', async () => { const out = await run(KICK - 14 * 60e3 + 20e3, state('pre')); return out.length ? fmt(out) : ''; });
await t('17 h 31 : « C’est parti »', async () => { const out = await run(KICK + 60e3, state('in', null, ['0', '0'])); return out.length === 4 && out.every(x => x.b === 'C’est parti · Premier League') ? '' : fmt(out); });
await t('38e : « But ! Liverpool 1 – 0 Spurs », Cody Gakpo, 37e ; ni cartons jaunes, ni rien pour le mode sans spoiler', async () => {
  const out = await run(KICK + 39 * 60e3, state('in', "37'", ['1', '0']));
  const who = out.map(x => x.who).sort().join(', ');
  if (who !== 'cloche sur le match, suit Liverpool') return who + ' — ' + fmt(out);
  return out.every(x => x.t === 'But ! Liverpool 1 – 0 Spurs' && x.b === 'Cody Gakpo, 37e') ? '' : fmt(out);
});
await t('84e : deux buts d\'un coup, dans l\'ordre, avec le score de chacun', async () => {
  const out = (await run(KICK + 100 * 60e3, state('in', "83'", ['2', '1']))).filter(x => x.who === 'suit Liverpool');
  return out.map(x => x.t + ' / ' + x.b).join(' | ') === 'But ! Liverpool 1 – 1 Spurs / James Maddison, 55e | But ! Liverpool 2 – 1 Spurs / Cody Gakpo, 83e' ? '' : fmt(out);
});
await t('fin : score final ; masqué en mode sans spoiler ; Tokyo la reçoit malgré la nuit calme ; le match est clos', async () => {
  const out = await run(KICK + 115 * 60e3, LS);
  const by = Object.fromEntries(out.map(x => [x.who, x.b]));
  if (by['suit Liverpool'] !== 'Liverpool 2 – 1 Spurs · Premier League') return fmt(out);
  if (by['sans spoiler sur Liverpool'] !== 'Liverpool – Spurs est terminé. Score masqué, mode sans spoiler.') return fmt(out);
  if (!by['à Tokyo (nuit calme)'] || by['match coupé'] || by['suit le Real Madrid']) return fmt(out);
  const g = await M.st.get('g:401879200'); return g.done ? '' : 'match pas clos';
});
await t('après la fin : plus de lecture du résumé, réveil espacé (au moins 1 min)', async () => {
  const out = await run(KICK + 116 * 60e3, LS);
  return out.length || NET.espn.some(u => /summary/.test(u)) || M.st.alarm - M.T < 60e3 ? `${out.length} envois, ${NET.espn.length} lectures, réveil ${M.st.alarm - M.T}` : '';
});

// ---- premier regard pendant un match : rien de rétroactif ----
const N = make();
await t('abonné pendant le match : les buts déjà marqués ne partent pas, le suivant oui', async () => {
  const p = Object.assign(await phone(50), { n: 'tard' }); await N.call('/push/sub', body(p));
  N.set(Date.parse('2026-12-19T12:00Z')); await N.d.alarm(); await sent([p]);
  NET.sum['401879200'] = state('in', "55'", ['1', '1']); N.set(KICK + 60 * 60e3); await N.d.alarm();
  const a = await sent([p]); NET.sum['401879200'] = state('in', "83'", ['2', '1']); N.set(KICK + 84 * 60e3); await N.d.alarm(); const b = await sent([p]);
  return a.length === 0 && b.length === 1 && b[0].t === 'But ! Liverpool 2 – 1 Spurs' ? '' : fmt(a) + ' // ' + fmt(b);
});

// ---- cartons rouges : Real Madrid 0–1 Getafe (2 mars 2026) ----
await t('carton rouge : « Carton rouge · Real Madrid », Franco Mastantuono, 90e+5, avec le score', async () => {
  const R = make(), RM = RES['748395'], d = Date.parse(RM.header.competitions[0].date);
  const p = Object.assign(await phone(60), { n: 'Real' }); await R.call('/push/sub', body(p, { t: [], b: [{ id: '748395', sp: 'soccer', lg: 'esp.1', d }] }));
  const live = structuredClone(RM); live.header.competitions[0].status.type = { name: 'STATUS_SECOND_HALF', state: 'in' }; live.keyEvents = live.keyEvents.filter(e => !/Red Card/.test(e.type.text));
  live.header.competitions[0].competitors.forEach(c => { c.score = c.homeAway === 'home' ? '0' : '1'; });
  NET.sum['748395'] = live; R.set(d + 80 * 60e3); await R.d.alarm(); await sent([p]);
  const red = structuredClone(live); red.keyEvents = RM.keyEvents; NET.sum['748395'] = red; R.set(d + 100 * 60e3); await R.d.alarm();
  const out = await sent([p]);
  return fmt(out) === 'Real: Carton rouge · Real Madrid / Franco Mastantuono, 90e+5 · Real Madrid 0 – 1 Getafe | Real: Carton rouge · Getafe / Adrián Liso, 90e+7 · Real Madrid 0 – 1 Getafe' ? '' : fmt(out);
});

// ---- NBA : début et fin seulement, l'équipe de l'extérieur d'abord ; pas de confusion avec la WNBA ----
await t('NBA : « Fin du match, Knicks 100 – 107 Cavaliers · NBA » ; un club WNBA au même numéro ne reçoit rien', async () => {
  const B = make(), NB = RES['401910160'], d = Date.parse(NB.header.competitions[0].date);
  NET.sched['basketball/nba:18'] = { events: [{ id: '401910160', date: NB.header.competitions[0].date, league: { slug: 'nba' } }] };
  const p = Object.assign(await phone(70), { n: 'Knicks' }), w = Object.assign(await phone(71), { n: 'WNBA 18' });
  await B.call('/push/sub', body(p, { t: [{ sp: 'basketball', lg: 'nba', id: '18', c: [] }] })); await B.call('/push/sub', body(w, { t: [{ sp: 'basketball', lg: 'wnba', id: '18', c: [] }] }));
  const live = structuredClone(NB); live.header.competitions[0].status.type = { name: 'STATUS_IN_PROGRESS', state: 'in' };
  NET.sum['401910160'] = live; B.set(d + 30 * 60e3); await B.d.alarm(); await sent([p, w]);
  NET.sum['401910160'] = NB; B.set(d + 150 * 60e3); await B.d.alarm(); const out = await sent([p, w]);
  return fmt(out) === 'Knicks: Fin du match / Knicks 100 – 107 Cavaliers · NBA' ? '' : fmt(out);
});

// ---- abonnement expiré, et la limite de 50 requêtes par réveil ----
await t('service push qui répond 410 : l\'abonnement est oublié', async () => {
  const E = make(); const p = await phone(80); await E.call('/push/sub', body(p)); NET.status[p.sub.endpoint] = 410;
  await E.call('/push/test', { endpoint: p.sub.endpoint }); NET.push = [];
  return (await E.st.list({ prefix: 's:' })).size ? 'toujours là' : '';
});
await t('60 abonnés pour un but : 44 envois ce réveil (50 requêtes moins 5 de marge, moins le résumé), les 16 autres 3 s plus tard', async () => {
  const G = make(); const many = [];
  for (let i = 0; i < 60; i++) { const p = Object.assign(await phone(100 + i), { n: 'n' + i }); many.push(p); await G.call('/push/sub', body(p)); }
  G.set(Date.parse('2026-12-19T15:00Z')); await G.d.alarm(); // calendriers frais : aucune relecture pendant le match
  NET.sum['401879200'] = state('in', null, ['0', '0']); G.set(KICK + 10 * 60e3); await G.d.alarm(); NET.push = [];
  NET.sum['401879200'] = state('in', "37'", ['1', '0']); G.set(KICK + 38 * 60e3); await G.d.alarm();
  const a = NET.push.length, wait = G.st.alarm - G.T; NET.push = [];
  G.set(G.T + 3000); await G.d.alarm(); const b = NET.push.length; NET.push = [];
  return a === 44 && wait === 3000 && b === 16 ? '' : `${a} puis ${b}, réveil ${wait}`;
});

// ---- « Ta semaine est prête », le lundi à 8 h (demande n° 72, partie 7) ----
await t('le lundi à 8 h : « Ta semaine est prête » une fois, sans score ; rien un autre jour, ni coupé, ni sans club', async () => {
  const K = make(); const P = [];
  const add = async (n, o) => { const p = Object.assign(await phone(200 + P.length), { n }); P.push(p); const r = await K.call('/push/sub', body(p, o)); if (r.status !== 200) throw new Error(n + ' ' + r.status); return p; };
  const two = [Object.assign({ n: 'Liverpool' }, LIV), { sp: 'basketball', lg: 'nba', id: '18', c: [], n: 'New York Knicks' }];
  await add('Guadeloupe', { t: two });
  await add('coupée', { t: two, a: { kick: true, goal: true, red: true, end: true, week: false, night: true } });
  await add('sans club', { t: [], b: [{ id: '401879200', sp: 'soccer', lg: 'eng.1', d: KICK }] });
  await add('Tokyo', { t: two, tz: 'Asia/Tokyo' });
  NET.push = [];
  K.set(Date.parse('2026-12-20T12:00Z')); await K.d.alarm(); if (NET.push.length) return 'un dimanche : ' + fmt(await sent(P)); // dimanche 8 h en Guadeloupe
  K.set(Date.parse('2026-12-21T11:40Z')); await K.d.alarm(); if (NET.push.length) return '7 h 40 : ' + fmt(await sent(P));
  if (K.st.alarm !== Date.parse('2026-12-21T12:00:05Z')) return 'réveil ' + new Date(K.st.alarm).toISOString() + ' au lieu de 8 h';
  K.set(K.st.alarm); await K.d.alarm(); for (let i = 0; i < 3 && K.st.alarm - K.T <= 3000; i++) { K.set(K.st.alarm); await K.d.alarm(); }
  const out = await sent(P);
  if (fmt(out) !== 'Guadeloupe: Ta semaine est prête / Liverpool et New York Knicks : les résultats, le classement et les buteurs de la semaine.') return fmt(out);
  K.set(Date.parse('2026-12-21T12:30Z')); await K.d.alarm(); if (NET.push.length) return 'deux fois : ' + fmt(await sent(P));
  await K.call('/push/sub', body(P[0], { t: two })); K.set(Date.parse('2026-12-21T13:00Z')); await K.d.alarm(); if (NET.push.length) return 'refait après un réglage : ' + fmt(await sent(P));
  K.set(Date.parse('2026-12-28T12:10Z')); await K.d.alarm(); const nx = await sent(P);
  return nx.length === 1 && nx[0].who === 'Guadeloupe' ? '' : 'semaine suivante : ' + fmt(nx);
});

// ---- la fin serrée (demande n° 8 de la liste du 27 décembre 2026) ----
/* un vrai résumé en direct : Coventry 1 – 3 Chelsea à la 80e minute (27 décembre 2026), puis le même match à un autre score ou une autre minute */
const FS = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/alertes/fin-serree.json'), 'utf8')), FS_ID = String(FS.header.competitions[0].id);
const FS_T = Date.parse(FS.header.competitions[0].date) + 85 * 60e3;
function live(src, { id, h, a, per, clk, st = 'in' }) {
  const j = structuredClone(src), c = j.header.competitions[0]; c.id = id; j.header.id = id;
  c.status = { displayClock: clk, period: per, type: { name: st === 'in' ? 'STATUS_IN_PROGRESS' : 'STATUS_FINAL', state: st, completed: st === 'post' } };
  c.competitors.find(x => x.homeAway === 'home').score = String(h); c.competitors.find(x => x.homeAway === 'away').score = String(a);
  return j;
}
async function finSerree(cases, extra = []) {
  const K = make(); K.set(FS_T); const P = [];
  const b = cases.map(x => ({ id: x.id, sp: x.sp, lg: x.lg, d: FS_T - 60 * 60e3 }));
  const add = async (n, o) => { const p = Object.assign(await phone(300 + P.length), { n }); P.push(p); const r = await K.call('/push/sub', body(p, Object.assign({ t: [], b }, o))); if (r.status !== 200) throw new Error(n + ' ' + r.status); };
  await add('cloche', {});
  for (const [n, o] of extra) await add(n, o);
  const step = async k => { cases.forEach(x => { NET.sum[x.id] = live(x.src || FS, Object.assign({ id: x.id }, x.s[k])); }); K.set(K.T + 30e3); await K.d.alarm(); return sent(P); };
  const out = []; for (let k = 0; k < cases[0].s.length; k++) out.push(await step(k));
  return out;
}
const NB = RES['401910160'];
await t('fin serrée en football : dès la 80e à un but d\'écart, une seule fois, rien à deux buts ni après coup', async () => {
  const o = await finSerree([{ id: FS_ID, sp: 'soccer', lg: 'eng.1', s: [{ h: 1, a: 3, per: 2, clk: "80'" }, { h: 2, a: 3, per: 2, clk: "84'" }, { h: 3, a: 3, per: 2, clk: "88'" }] }]);
  const fin = o[1].filter(x => /^Fin serrée/.test(x.t));
  if (o[0].length) return 'premier regard : ' + fmt(o[0]);
  if (fin.length !== 1 || fmt(fin) !== 'cloche: Fin serrée · Coventry 2 – 3 Chelsea / 84e minute · Premier League') return '84e : ' + (fmt(o[1]) || 'rien');
  return o[2].some(x => /^Fin serrée/.test(x.t)) ? 'deux fois : ' + fmt(o[2]) : '';
});
await t('fin serrée : rien avant la 80e, rien en mode sans spoiler, rien si l\'alerte est coupée, rien la nuit', async () => {
  const id = '9101', id2 = '9102';
  const o = await finSerree([{ id, sp: 'soccer', lg: 'eng.1', s: [{ h: 0, a: 0, per: 2, clk: "70'" }, { h: 1, a: 1, per: 2, clk: "79'" }, { h: 1, a: 1, per: 2, clk: "90'+2'" }] },
    { id: id2, sp: 'soccer', lg: 'eng.1', s: [{ h: 0, a: 0, per: 1, clk: "20'" }, { h: 0, a: 0, per: 1, clk: "21'" }, { h: 0, a: 1, per: 2, clk: "81'" }] }],
    [['sans spoiler', { spo: { t: [], l: ['soccer/eng.1'] } }], ['coupée', { a: { kick: true, goal: true, red: true, close: false, end: true, night: true } }], ['Tokyo la nuit', { tz: 'Asia/Tokyo' }]]);
  const fin = o.flat().filter(x => /^Fin serrée/.test(x.t));
  if (o[1].some(x => /^Fin serrée/.test(x.t))) return '79e : ' + fmt(o[1]);
  return fmt(fin) === 'cloche: Fin serrée · Coventry 1 – 1 Chelsea / 90e+2 · Premier League | cloche: Fin serrée · Coventry 0 – 1 Chelsea / 81e minute · Premier League' ? '' : fmt(fin);
});
await t('fin serrée : NBA (5 dernières minutes, 5 points), NFL (8 points), NHL (un but), MLB (9e manche, 2 points), prolongation', async () => {
  const base = { src: NB }, z = { h: 0, a: 0, per: 1, clk: '12:00' };
  const C = [
    Object.assign({ id: '9201', sp: 'basketball', lg: 'nba', s: [z, { h: 108, a: 105, per: 4, clk: '5:30' }, { h: 108, a: 105, per: 4, clk: '3:12' }] }, base),
    Object.assign({ id: '9202', sp: 'basketball', lg: 'nba', s: [z, { h: 110, a: 104, per: 4, clk: '2:00' }, { h: 110, a: 104, per: 4, clk: '1:00' }] }, base),
    Object.assign({ id: '9203', sp: 'football', lg: 'nfl', s: [z, { h: 24, a: 17, per: 3, clk: '1:00' }, { h: 24, a: 17, per: 4, clk: '4:51' }] }, base),
    Object.assign({ id: '9204', sp: 'hockey', lg: 'nhl', s: [z, { h: 3, a: 1, per: 3, clk: '4:00' }, { h: 3, a: 3, per: 4, clk: '3:20' }] }, base),
    Object.assign({ id: '9205', sp: 'baseball', lg: 'mlb', s: [z, { h: 4, a: 3, per: 8, clk: '0:00' }, { h: 4, a: 3, per: 9, clk: '0:00' }] }, base)];
  const o = await finSerree(C), fin = o.flat().filter(x => /^Fin serrée/.test(x.t));
  const H = NB.header.competitions[0].competitors, n = w => { const x = H.find(c => c.homeAway === w).team; return x.shortDisplayName || x.name || x.displayName; };
  const want = [`Fin serrée · ${n('away')} 105 – 108 ${n('home')} / 4e quart-temps, 3:12 à jouer · NBA`, `Fin serrée · ${n('away')} 17 – 24 ${n('home')} / 4e quart-temps, 4:51 à jouer`,
    `Fin serrée · ${n('away')} 3 – 3 ${n('home')} / Prolongation`, `Fin serrée · ${n('away')} 3 – 4 ${n('home')} / 9e manche`];
  const got = fin.map(x => `${x.t} / ${x.b}`.replace(/ · (NFL|NHL|MLB|National.*|.*League.*)$/, ''));
  return JSON.stringify(got) === JSON.stringify(want) ? '' : got.join(' | ');
});

// ---- F1, tennis et UFC (n° 4 de la liste du 27 décembre 2026) : vrais tableaux du jour d'ESPN, l'état réglé à la main ----
const SOLO = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/alertes/solo.json'), 'utf8'));
const stOf = st => ({ name: st === 'pre' ? 'STATUS_SCHEDULED' : st === 'in' ? 'STATUS_IN_PROGRESS' : 'STATUS_FINAL', state: st, completed: st === 'post' });
// une copie du tableau où chaque séance, match ou combat a l'état que donne f (son numéro, l'objet) ; sans réponse, l'état d'ESPN
function solo(k, f) { const e = structuredClone(SOLO[k]); const cs = e.competitions || e.groupings[0].competitions;
  cs.forEach(c => { const st = f(c); if (!st) return; c.status.type = stOf(st); if (st !== 'post') c.competitors.forEach(x => { x.winner = false; delete x.linescores; }); if (st === 'pre') c.details = []; }); return e; }
const bodyX = (ph, x, o = {}) => body(ph, Object.assign({ t: [], x }, o));
const runX = async (W0, at) => { W0.set(at); await W0.d.alarm(); };
const RACE = SOLO.f1.competitions.find(c => c.type.abbreviation === 'Race'), QUAL = SOLO.f1.competitions.find(c => c.type.abbreviation === 'Qual');
const RT = Date.parse(RACE.date), QT = Date.parse(QUAL.date);
const DRV = id => RACE.competitors.find(c => c.id === id), LEC = RACE.competitors[4].id; // le 5e de la course

await t('F1 : qualifications et course 15 min avant puis au départ, l\'arrivée avec le podium et la place de ton pilote', async () => {
  const C = make(); const p1 = Object.assign(await phone(40), { n: 'suit un pilote' }), p2 = Object.assign(await phone(41), { n: 'suit la F1' }), p3 = Object.assign(await phone(42), { n: 'suit Liverpool' });
  C.set(QT - 3 * 86400e3);
  await C.call('/push/sub', bodyX(p1, [{ sp: 'racing', lg: 'f1', id: LEC }])); await C.call('/push/sub', bodyX(p2, [{ sp: 'racing', lg: 'f1', id: '' }])); await C.call('/push/sub', body(p3));
  NET.sb['racing/f1'] = solo('f1', () => 'pre'); await runX(C, QT - 3 * 86400e3); await sent([p1, p2, p3]);
  const out = [];
  await runX(C, QT - 14 * 60e3); out.push(...await sent([p1, p2, p3]));
  NET.sb['racing/f1'] = solo('f1', c => c.id === QUAL.id ? 'in' : 'pre'); await runX(C, QT + 60e3); out.push(...await sent([p1, p2, p3]));
  NET.sb['racing/f1'] = solo('f1', c => c.id === QUAL.id ? 'post' : 'pre'); await runX(C, QT + 3600e3); out.push(...await sent([p1, p2, p3])); // la fin des qualifications : rien
  await runX(C, RT - 14 * 60e3); out.push(...await sent([p1, p2, p3]));
  NET.sb['racing/f1'] = solo('f1', c => c.id === QUAL.id ? 'post' : 'in'); await runX(C, RT + 60e3); out.push(...await sent([p1, p2, p3]));
  NET.sb['racing/f1'] = solo('f1', () => 'post'); await runX(C, RT + 100 * 60e3); out.push(...await sent([p1, p2, p3]));
  await runX(C, RT + 101 * 60e3); out.push(...await sent([p1, p2, p3])); // rien deux fois
  const n = DRV(LEC).athlete.shortName.replace(/^\S+\s/, ''), pod = RACE.competitors.slice(0, 3).map((c, i) => `${i + 1}. ${c.athlete.shortName.replace(/^\S+\s/, '')}`).join(' · ');
  const want = ['Qualifications dans 15 min', 'Qualifications dans 15 min', 'Les qualifications commencent', 'Les qualifications commencent', 'Départ de la course dans 15 min', 'Départ de la course dans 15 min',
    'La course est partie', 'La course est partie'].map((b, i) => `${i % 2 ? 'suit la F1' : 'suit un pilote'}: Grand Prix d’Abou Dhabi / ${b}`)
    .concat([`suit un pilote: Grand Prix d’Abou Dhabi · Arrivée / ${pod} · ${n} 5e`, `suit la F1: Grand Prix d’Abou Dhabi · Arrivée / ${pod}`]);
  const got = out.map(x => `${x.who}: ${x.t} / ${x.b}`);
  if (JSON.stringify(got.slice().sort()) !== JSON.stringify(want.slice().sort()) || got.filter(x => /Arrivée/.test(x)).length !== 2 || !/Arrivée/.test(got[got.length - 1])) return got.join(' | ');
  return out.every(x => /^\.\/\?gp=\d+$/.test(x.u)) ? '' : 'lien ' + out[0].u;
});
await t('F1 en mode sans spoiler : l\'arrivée sans le podium ; la nuit, rien avant l\'arrivée', async () => {
  const C = make(); const p1 = Object.assign(await phone(43), { n: 'masque son pilote' }), p2 = Object.assign(await phone(44), { n: 'à Tokyo' });
  C.set(RT - 3 * 86400e3);
  await C.call('/push/sub', bodyX(p1, [{ sp: 'racing', lg: 'f1', id: LEC }], { spo: { t: ['racing/f1:' + LEC], l: [] } }));
  await C.call('/push/sub', bodyX(p2, [{ sp: 'racing', lg: 'f1', id: '' }], { tz: 'Asia/Tokyo' })); // départ à 22 h à Tokyo : pas de nuit calme encore ; 15 min avant, 21 h 45
  NET.sb['racing/f1'] = solo('f1', c => c.id === QUAL.id ? 'post' : 'pre'); await runX(C, RT - 3 * 86400e3); await sent([p1, p2]);
  NET.sb['racing/f1'] = solo('f1', c => c.id === QUAL.id ? 'post' : 'in'); await runX(C, RT + 60e3); await sent([p1, p2]);
  NET.sb['racing/f1'] = solo('f1', () => 'post'); await runX(C, RT + 100 * 60e3); const out = await sent([p1, p2]);
  const got = out.map(x => `${x.who}: ${x.t} / ${x.b}`).sort();
  const pod = RACE.competitors.slice(0, 3).map((c, i) => `${i + 1}. ${c.athlete.shortName.replace(/^\S+\s/, '')}`).join(' · ');
  return JSON.stringify(got) === JSON.stringify([`masque son pilote: Grand Prix d’Abou Dhabi / La course est terminée. Résultat masqué, mode sans spoiler.`, `à Tokyo: Grand Prix d’Abou Dhabi · Arrivée / ${pod}`]) ? '' : got.join(' | ');
});

const TF = SOLO.atp.groupings[0].competitions.find(c => c.round.displayName === 'Final'), TFT = Date.parse(TF.date);
const ALC = TF.competitors.find(c => c.winner).id, ZVE = TF.competitors.find(c => !c.winner).id;
await t('tennis : le début et la fin du match de ton joueur, avec le score vu du vainqueur ; un autre joueur suivi n\'y joue pas', async () => {
  const C = make(); const p1 = Object.assign(await phone(50), { n: 'suit Zverev' }), p2 = Object.assign(await phone(51), { n: 'suit Jodar' }), p3 = Object.assign(await phone(52), { n: 'suit l’ATP' });
  C.set(TFT - 5 * 3600e3);
  await C.call('/push/sub', bodyX(p1, [{ sp: 'tennis', lg: 'atp', id: ZVE }])); await C.call('/push/sub', bodyX(p2, [{ sp: 'tennis', lg: 'atp', id: SOLO.atp.groupings[0].competitions[0].competitors[0].id }]));
  await C.call('/push/sub', bodyX(p3, [{ sp: 'tennis', lg: 'atp', id: '' }]));
  NET.sb['tennis/atp'] = solo('atp', c => c.id === TF.id ? 'pre' : null); await runX(C, TFT - 5 * 3600e3);
  const n0 = NET.espn.length; await runX(C, TFT - 5 * 3600e3 + 60e3); const idle = NET.espn.length - n0; // relu toutes les 30 min loin du match
  const out = [];
  await runX(C, TFT - 10 * 60e3); out.push(...await sent([p1, p2, p3]));
  NET.sb['tennis/atp'] = solo('atp', c => c.id === TF.id ? 'in' : null); await runX(C, TFT + 2 * 60e3); out.push(...await sent([p1, p2, p3]));
  const fast = C.st.alarm - C.T;
  NET.sb['tennis/atp'] = solo('atp', () => null); await runX(C, TFT + 2 * 3600e3); out.push(...await sent([p1, p2, p3]));
  const w = TF.competitors.find(c => c.winner), l = TF.competitors.find(c => !c.winner);
  const sc = w.linescores.map((x, i) => `${x.value}-${l.linescores[i].value}`).join(' ');
  const got = out.map(x => `${x.who}: ${x.t} / ${x.b}`);
  const want = [`suit Zverev: Zverev – Alcaraz / Le match commence · ATP Finals`, `suit Zverev: Alcaraz bat Zverev / ${sc} · ATP Finals`]; // dans l'ordre d'ESPN, comme la page du match
  if (idle !== 0) return 'tableau relu loin du match : ' + idle;
  if (fast > 20e3) return 'réveil pendant le match ' + fast;
  if (JSON.stringify(got) !== JSON.stringify(want)) return got.join(' | ');
  return /^\.\/\?tn=atp\.\d+$/.test(out[0].u) ? '' : 'lien ' + out[0].u;
});
await t('tennis en mode sans spoiler : la fin sans le score', async () => {
  const C = make(); const p1 = Object.assign(await phone(53), { n: 'masque Alcaraz' }); C.set(TFT - 3600e3);
  await C.call('/push/sub', bodyX(p1, [{ sp: 'tennis', lg: 'atp', id: ALC }], { spo: { t: ['tennis/atp:' + ALC], l: [] } }));
  NET.sb['tennis/atp'] = solo('atp', c => c.id === TF.id ? 'in' : null); await runX(C, TFT + 60e3); await runX(C, TFT + 120e3); await sent([p1]);
  NET.sb['tennis/atp'] = solo('atp', () => null); await runX(C, TFT + 2 * 3600e3); const out = await sent([p1]);
  return out.length === 1 && out[0].t === 'Fin du match' && out[0].b === 'Zverev – Alcaraz est terminé. Score masqué, mode sans spoiler.' ? '' : fmt(out);
});

const UB = SOLO.ufc.competitions, UM = UB[UB.length - 1], UT = Date.parse(SOLO.ufc.date);
const UPAD = UB.find(c => c.competitors[0].athlete.shortName === 'C. Padilla'), UTAF = UB.find(c => c.competitors[0].athlete.shortName === 'J. Tafa');
await t('UFC : le début du gala, l\'issue du combat de ton combattant, le combat principal pour qui suit l\'UFC', async () => {
  const C = make(); const p1 = Object.assign(await phone(60), { n: 'suit Pasley' }), p2 = Object.assign(await phone(61), { n: 'suit l’UFC' }), p3 = Object.assign(await phone(62), { n: 'suit un absent' });
  C.set(UT - 2 * 86400e3);
  await C.call('/push/sub', bodyX(p1, [{ sp: 'mma', lg: 'ufc', id: UTAF.competitors[1].id }])); await C.call('/push/sub', bodyX(p2, [{ sp: 'mma', lg: 'ufc', id: '' }])); await C.call('/push/sub', bodyX(p3, [{ sp: 'mma', lg: 'ufc', id: '999999' }]));
  NET.sb['mma/ufc'] = solo('ufc', () => 'pre'); await runX(C, UT - 2 * 86400e3);
  const out = [];
  await runX(C, UT - 14 * 60e3); out.push(...await sent([p1, p2, p3]));
  const i0 = UB.indexOf(UTAF), im = UB.length - 1;
  NET.sb['mma/ufc'] = solo('ufc', c => UB.indexOf(c) === 0 ? 'in' : 'pre'); await runX(C, UT + 60e3); out.push(...await sent([p1, p2, p3]));
  NET.sb['mma/ufc'] = solo('ufc', c => UB.indexOf(c) <= i0 ? null : 'pre'); await runX(C, UT + 2 * 3600e3); out.push(...await sent([p1, p2, p3]));
  NET.sb['mma/ufc'] = solo('ufc', c => UB.indexOf(c) < im ? null : 'in'); await runX(C, UT + 4 * 3600e3); out.push(...await sent([p1, p2, p3]));
  NET.sb['mma/ufc'] = solo('ufc', () => null); await runX(C, UT + 5 * 3600e3); out.push(...await sent([p1, p2, p3]));
  await runX(C, UT + 6 * 3600e3); out.push(...await sent([p1, p2, p3]));
  const got = out.map(x => `${x.who}: ${x.t} / ${x.b}`);
  const want = ['suit Pasley: UFC 335 · Oliveira vs Lopes / Le gala commence dans 15 min', 'suit l’UFC: UFC 335 · Oliveira vs Lopes / Le gala commence dans 15 min',
    'suit Pasley: UFC 335 · Oliveira vs Lopes / Le gala commence', 'suit l’UFC: UFC 335 · Oliveira vs Lopes / Le gala commence',
    'suit Pasley: Tafa bat Pasley / KO/TKO · 1er round, 3:54 · UFC 335 · Oliveira vs Lopes', 'suit l’UFC: Lopes bat Oliveira / KO/TKO · 1er round, 0:58 · UFC 335 · Oliveira vs Lopes'];
  if (JSON.stringify(got.slice().sort()) !== JSON.stringify(want.slice().sort())) return got.join(' | ');
  return /^\.\/\?mmev=\d+$/.test(out[0].u) && /^\.\/\?mmb=\d+$/.test(out[5].u) ? '' : 'liens ' + out[0].u + ' ' + out[5].u;
});
await t('UFC : décision avec les cartons des juges, fin sans façon connue, sans spoiler', async () => {
  const C = make(); const ids = [UB[0].competitors[0].id, UPAD.competitors[1].id];
  const p1 = Object.assign(await phone(63), { n: 'suit deux combattants' }), p2 = Object.assign(await phone(64), { n: 'masque l’UFC' }); C.set(UT - 3600e3);
  await C.call('/push/sub', bodyX(p1, ids.map(id => ({ sp: 'mma', lg: 'ufc', id }))));
  await C.call('/push/sub', bodyX(p2, [{ sp: 'mma', lg: 'ufc', id: '' }], { spo: { t: [], l: ['mma/ufc'] } }));
  NET.sb['mma/ufc'] = solo('ufc', () => 'pre'); await runX(C, UT - 3600e3); NET.sb['mma/ufc'] = solo('ufc', c => UB.indexOf(c) === 0 ? 'in' : 'pre'); await runX(C, UT + 60e3); await sent([p1, p2]);
  NET.sb['mma/ufc'] = solo('ufc', () => null); await runX(C, UT + 6 * 3600e3); const out = await sent([p1, p2]);
  const got = out.map(x => `${x.who}: ${x.t} / ${x.b}`);
  const c0 = UB[0].competitors, w = c0.find(x => x.winner), l = c0.find(x => !x.winner);
  const cards = (w.linescores[0].linescores || []).map((v, i) => `${v.value}-${l.linescores[0].linescores[i].value}`).join(', ');
  const n = c => c.athlete.shortName.replace(/^\S+\s/, '');
  const unan = (w.linescores[0].linescores || []).every((v, i) => v.value > l.linescores[0].linescores[i].value);
  const want = [`suit deux combattants: ${n(w)} bat ${n(l)} / Décision ${unan ? 'unanime' : 'partagée'} · ${cards} · UFC 335 · Oliveira vs Lopes`,
    `suit deux combattants: Hooper – Padilla / Sans décision · UFC 335 · Oliveira vs Lopes`, // ESPN n'y donne ni vainqueur ni façon
    'masque l’UFC: Combat terminé / Oliveira – Lopes est terminé. Résultat masqué, mode sans spoiler.'];
  return JSON.stringify(got.slice().sort()) === JSON.stringify(want.slice().sort()) ? '' : got.join(' | ');
});
await t('abonnement : suivis de la F1, du tennis et de l\'UFC nettoyés (compétition entière, écurie et ses pilotes, rien d\'autre)', async () => {
  const C = make(); const p = await phone(70);
  await C.call('/push/sub', bodyX(p, [{ sp: 'racing', lg: 'f1', id: 't106892', d: ['4665', 'x', '5503'] }, { sp: 'tennis', lg: 'atp', id: '' }, { sp: 'tennis', lg: 'wta', id: '123' }, { sp: 'mma', lg: 'f1', id: '1' }, { sp: 'golf', lg: 'pga', id: '1' }, { sp: 'mma', lg: 'ufc', id: '' }]));
  const s = [...(await C.st.list({ prefix: 's:' })).values()][0];
  return JSON.stringify(s.x) === JSON.stringify([{ sp: 'racing', lg: 'f1', id: 't106892', d: ['4665', '5503'] }, { sp: 'tennis', lg: 'wta', id: '123', d: [] }, { sp: 'mma', lg: 'ufc', id: '', d: [] }]) ? '' : JSON.stringify(s.x);
});

// ---- filet de sécurité (tâche planifiée toutes les 30 min) ----
await t('tâche planifiée : relance un réveil perdu s\'il y a des abonnés', async () => {
  const C = make(); const p = await phone(90); await C.call('/push/sub', body(p)); await C.st.deleteAlarm();
  const w = []; await W.scheduled({}, C.env, { waitUntil: x => w.push(x) }); await Promise.all(w);
  return C.st.alarm ? '' : 'aucun réveil';
});

console.log(fails.length ? `\n${fails.length} test(s) des alertes en échec.` : '\nTous les tests des alertes passent.');
process.exit(fails.length ? 1 : 0);
