/* FanSight · tests des alertes du Worker (Durable Object Alerts), sans réseau.
   Le Durable Object tourne ici avec un faux stockage (le même jeu de méthodes que celui de Cloudflare) et une horloge
   réglée à la main ; fetch est remplacé : ESPN répond avec de vrais résumés enregistrés (fixtures/alertes/resumes.json,
   le 23 décembre 2026), et chaque envoi aux services push est gardé, puis déchiffré comme le ferait l'iPhone. */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';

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
const NET = { sched: {}, sum: {}, sb: {}, ru: {}, push: [], status: {}, espn: [] };
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith(ESPN)) {
    NET.espn.push(u);
    const m = u.match(/sports\/(.+?)\/teams\/(\d+)\/schedule/); if (m) return Response.json(NET.sched[`${m[1]}:${m[2]}`] || { events: [] });
    const s = u.match(/sports\/(.+?)\/summary\?event=(\d+)/); if (s && NET.sum[s[2]]) return Response.json(NET.sum[s[2]]);
    const ru = u.split('/sports/rugby/')[1]; if (ru && NET.ru[ru]) return Response.json(NET.ru[ru]); // rugby : le tableau des scores d'une compétition, mois par mois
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

// ---- les joueurs suivis (n° 4 de la liste du 29 décembre 2026) : vrais matchs, l'état réglé à la main (fixtures/alertes/joueurs.json) ----
const JO = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/alertes/joueurs.json'), 'utf8'));
const JP = { sp: 'soccer', lg: 'esp.1' }; // Rayo 3 – 2 Málaga, 20 décembre 2026 : Niño (3e et 82e), Herrero contre son camp (23e), Pedrosa (50e), de Frutos (52e, passe de Palazón)
/* le match k où en est-on : pre, in après n événements marquants, post. Le score suit les événements d'ESPN (équipe créditée) */
function jo(k, st, n = Infinity) {
  const j = structuredClone(JO[k]), c = j.header.competitions[0], ks = j.keyEvents ? 'keyEvents' : j.plays ? 'plays' : ''; c.status.type = stOf(st);
  if (st !== 'post') { delete j.boxscore; const l = ks && st === 'in' ? j[ks].slice(0, n) : []; if (ks) j[ks] = l; c.competitors.forEach(x => { x.score = String(l.filter(e => e.scoringPlay && e.team.id === x.team.id).length); }); }
  return j;
}
const joD = k => Date.parse(JO[k].header.competitions[0].date), joId = k => String(JO[k].header.competitions[0].id);
const envois = async P => (await sent(P)).sort((a, b) => P.findIndex(p => p.n === a.who) - P.findIndex(p => p.n === b.who)); // dans l'ordre des abonnés
/* des abonnés, puis le match k pas à pas : [état, n] ; rend les envois de chaque pas (le premier regard, avant le match, n'envoie rien) */
async function suivre(k, sp, lg, who, steps, { sched = [], at = null, tz = 'UTC' } = {}) {
  const C = make(), P = []; const d = joD(k), id = joId(k);
  for (const s of sched) NET.sched[s] = { events: [{ id, date: JO[k].header.competitions[0].date, league: { slug: lg } }] };
  for (const [n, o] of who) { const p = Object.assign(await phone(500 + P.length), { n }); P.push(p); const r = await C.call('/push/sub', body(p, Object.assign({ t: [], tz }, o))); if (r.status !== 200) throw new Error(n + ' ' + r.status); }
  const out = []; let T = at || d; NET.sum[id] = jo(k, 'pre'); C.set(T - 10 * 60e3); await C.d.alarm(); out.push(await envois(P)); const net = [...NET.espn];
  for (const [st, n] of steps) { T += 5 * 60e3; NET.sum[id] = typeof st === 'function' ? st() : jo(k, st, n); C.set(T); await C.d.alarm(); out.push(await envois(P)); }
  for (const s of sched) delete NET.sched[s];
  return Object.assign(out, { net, C, P });
}
const NINO = JO.foot.keyEvents[0].participants[0].athlete.id, MUNOZ = JO.foot.keyEvents[0].participants[1].athlete.id, FRUTOS = JO.foot.keyEvents.at(-2).participants[0].athlete.id, PALAZON = JO.foot.keyEvents.at(-2).participants[1].athlete.id, HERRERO = JO.foot.keyEvents[1].participants[0].athlete.id;
const jp = (id, tm, o = {}) => Object.assign({ sp: 'soccer', lg: 'esp.1', id, tm }, o);
await t('joueur suivi en football : son but avec le passeur, son doublé, la passe décisive ; ni coup d\'envoi, ni but des autres, ni but contre son camp, ni fin', async () => {
  NET.espn = [];
  const o = await suivre('foot', 'soccer', 'esp.1', [['Niño', { p: [jp(NINO, '99')] }], ['Muñoz', { p: [jp(MUNOZ, '99')] }], ['Herrero', { p: [jp(HERRERO, '99')] }], ['Palazón', { p: [jp(PALAZON, '101')] }]],
    [['in', 1], ['in', 2], ['in', 4], ['in', 5], ['post']], { sched: ['soccer/all:99', 'soccer/all:101'] });
  if (!o.net.some(u => /soccer\/all\/teams\/99\/schedule\?fixture=true/.test(u)) || o.net.some(u => /esp\.1\/teams/.test(u))) return 'calendriers lus : ' + o.net.join(' ');
  if (o[0].length) return 'avant le match : ' + fmt(o[0]);
  if (fmt(o[1]) !== 'Niño: But ! Adrián Niño / Rayo 0 – 1 Málaga, 3e · passe : Joaquín Muñoz | Muñoz: Passe décisive ! Joaquín Muñoz / Rayo 0 – 1 Málaga, 3e · but : Adrián Niño') return fmt(o[1]);
  if (o[2].length) return 'contre son camp : ' + fmt(o[2]);
  if (fmt(o[3]) !== 'Palazón: Passe décisive ! Isi Palazón / Rayo 3 – 1 Málaga, 52e · but : Jorge de Frutos') return '52e : ' + fmt(o[3]);
  if (fmt(o[4]) !== 'Niño: Doublé ! Adrián Niño / Rayo 3 – 2 Málaga, 82e') return '82e : ' + fmt(o[4]);
  return o[5].length ? 'fin : ' + fmt(o[5]) : '';
});
await t('club et joueurs suivis : une seule notification par but, celle du joueur ; le club garde ses autres alertes', async () => {
  const MAL = { sp: 'soccer', lg: 'esp.1', id: '99', c: [] };
  const o = await suivre('foot', 'soccer', 'esp.1', [['tout', { t: [MAL], p: [jp(NINO, '99'), jp(MUNOZ, '99')] }], ['buts coupés', { t: [MAL], a: { goal: false }, p: [jp(NINO, '99')] }], ['joueurs coupés', { t: [MAL], a: { ply: false }, p: [jp(NINO, '99')] }]],
    [['in', 1], ['in', 2], ['in', 3], ['post']], { sched: ['soccer/esp.1:99'] });
  if (o[1].filter(x => /C’est parti/.test(x.b)).length !== 3) return 'début : ' + fmt(o[1]);
  const g = o[1].filter(x => !/C’est parti/.test(x.b));
  if (fmt(g) !== 'tout: But ! Adrián Niño / Rayo 0 – 1 Málaga, 3e · passe : Joaquín Muñoz | buts coupés: But ! Adrián Niño / Rayo 0 – 1 Málaga, 3e · passe : Joaquín Muñoz | joueurs coupés: But ! Rayo 0 – 1 Málaga / Adrián Niño, 3e') return '3e : ' + fmt(g);
  if (fmt(o[3]) !== 'tout: But ! Rayo 2 – 1 Málaga / Adrià Pedrosa, 50e | joueurs coupés: But ! Rayo 2 – 1 Málaga / Adrià Pedrosa, 50e') return '50e : ' + fmt(o[3]);
  return o[4].filter(x => x.t === 'Fin du match').length === 3 ? '' : 'fin : ' + fmt(o[4]);
});
await t('un but contre son camp compte pour l\'équipe qui en profite : l\'alerte du club garde le score', async () => {
  const o = await suivre('foot', 'soccer', 'esp.1', [['Rayo', { b: [{ id: joId('foot'), sp: 'soccer', lg: 'esp.1', d: joD('foot') }] }]], [['in', 1], ['in', 2]]);
  return fmt(o[2]) === 'Rayo: But ! Rayo 1 – 1 Málaga / Alfonso Herrero (contre son camp), 23e' ? '' : fmt(o[2]);
});
await t('la passe décisive ajoutée après coup par ESPN : dite au passeur, pas répétée au buteur', async () => {
  const sans = () => { const j = jo('foot', 'in', 1); j.keyEvents[0].participants.length = 1; return j; };
  const o = await suivre('foot', 'soccer', 'esp.1', [['Niño', { p: [jp(NINO, '99')] }], ['Muñoz', { p: [jp(MUNOZ, '99')] }]], [[sans], ['in', 1]], { sched: ['soccer/all:99'] });
  return fmt(o[1]) === 'Niño: But ! Adrián Niño / Rayo 0 – 1 Málaga, 3e' && fmt(o[2]) === 'Muñoz: Passe décisive ! Joaquín Muñoz / Rayo 0 – 1 Málaga, 3e · but : Adrián Niño' ? '' : fmt(o[1]) + ' // ' + fmt(o[2]);
});
await t('joueur suivi : rien en mode sans spoiler (lui, son club, sa ligue), la nuit, match coupé, ni sur un match déjà commencé', async () => {
  const o = await suivre('foot', 'soccer', 'esp.1', [['lui', { p: [jp(NINO, '99', { h: 1 })] }], ['son club', { p: [jp(NINO, '99')], spo: { t: ['soccer:99'], l: [] } }], ['sa ligue', { p: [jp(NINO, '99')], spo: { t: [], l: ['soccer/esp.1'] } }],
    ['nuit', { p: [jp(NINO, '99')], tz: 'Pacific/Auckland' }], ['match coupé', { p: [jp(NINO, '99')], m: [joId('foot')] }], ['témoin', { p: [jp(NINO, '99')] }]], [['in', 1], ['post']], { sched: ['soccer/all:99'] });
  const who = o.flat().map(x => x.who); if (who.some(w => w !== 'témoin') || who.length !== 2) return fmt(o.flat());
  const C = make(), p = Object.assign(await phone(599), { n: 'tard' }); NET.sched['soccer/all:99'] = { events: [{ id: joId('foot'), date: JO.foot.header.competitions[0].date }] };
  await C.call('/push/sub', body(p, { t: [], tz: 'UTC', p: [jp(NINO, '99')] })); NET.sum[joId('foot')] = jo('foot', 'in', 1); C.set(joD('foot') + 10 * 60e3); await C.d.alarm(); const a = await sent([p]);
  NET.sum[joId('foot')] = jo('foot', 'in', 5); C.set(joD('foot') + 84 * 60e3); await C.d.alarm(); const b = await sent([p]); delete NET.sched['soccer/all:99'];
  return !a.length && b.length === 1 && b[0].t === 'Doublé ! Adrián Niño' ? '' : fmt(a) + ' // ' + fmt(b);
});
await t('« Je le regarde plus tard » : ni but, ni joueur, ni score à la fin ; les autres matchs et les autres abonnés ne changent pas', async () => {
  const MAL = [{ sp: 'soccer', lg: 'esp.1', id: '99', c: [] }], id = joId('foot');
  const o = await suivre('foot', 'soccer', 'esp.1', [['plus tard', { t: MAL, w: [id] }], ['joueur plus tard', { t: MAL, p: [jp(NINO, '99')], w: [id] }], ['un autre match', { t: MAL, w: ['123', 'x', null] }]], [['in', 1], ['post']], { sched: ['soccer/all:99', 'soccer/esp.1:99'] });
  const f = o.flat(), de = n => f.filter(x => x.who === n), but = de('un autre match').filter(x => /^But/.test(x.t)).length;
  if (!but || !de('un autre match').some(x => x.t === 'Fin du match' && /\d – \d/.test(x.b))) return 'témoin ' + fmt(f);
  const p = de('plus tard'), j = de('joueur plus tard'); if (p.concat(j).some(x => /But|Doublé|Passe|Carton|serrée/.test(x.t) || /\d – \d/.test(x.b))) return fmt(f);
  const fin = l => l.filter(x => x.t === 'Fin du match').map(x => x.b).join(' + '); return fin(p) === 'Rayo – Málaga est terminé. Score masqué : tu le regardes plus tard.' && fin(j) === fin(p) ? '' : fmt(p.concat(j));
});
await t('un match trouvé par un joueur seulement (amical, coupe hors catalogue) ne change rien pour les clubs des autres abonnés', async () => {
  const o = await suivre('foot', 'soccer', 'esp.1', [['suit Málaga', { t: [{ sp: 'soccer', lg: 'esp.1', id: '99', c: [] }] }], ['suit Niño', { p: [jp(NINO, '99')] }]], [['in', 1], ['post']], { sched: ['soccer/all:99'] });
  return fmt(o.flat()) === 'suit Niño: But ! Adrián Niño / Rayo 0 – 1 Málaga, 3e · passe : Joaquín Muñoz | suit Niño: Doublé ! Adrián Niño / Rayo 3 – 2 Málaga, 82e' ? '' : fmt(o.flat());
});
await t('un match commencé reste surveillé quand ESPN le sort du calendrier', async () => {
  const C = make(), p = Object.assign(await phone(598), { n: 'Niño' }), d = joD('foot'); await C.call('/push/sub', body(p, { t: [], tz: 'UTC', p: [jp(NINO, '99')] }));
  NET.sched['soccer/all:99'] = { events: [{ id: joId('foot'), date: JO.foot.header.competitions[0].date, league: { slug: 'esp.1' } }] }; NET.sum[joId('foot')] = jo('foot', 'pre'); C.set(d - 5 * 3600e3); await C.d.alarm(); C.set(d - 10 * 60e3); await C.d.alarm(); await sent([p]);
  delete NET.sched['soccer/all:99']; NET.sum[joId('foot')] = jo('foot', 'in', 1); C.set(d + 65 * 60e3); NET.espn = []; await C.d.alarm(); const o = await sent([p]);
  return NET.espn.some(u => /all\/teams\/99/.test(u)) && o.length === 1 && o[0].t === 'But ! Adrián Niño' ? '' : NET.espn.join(' ') + ' ' + fmt(o);
});
const ny = (id, o = {}) => Object.assign({ sp: 'basketball', lg: 'nba', id, tm: '18' }, o), BRU = '3934672', TOW = '3136195', DRU = '6585', NYK = { sp: 'basketball', lg: 'nba', id: '18', c: [] };
await t('NBA : les chiffres du joueur à la fin ; ajoutés à la fin du match pour qui suit le club ; rien pour un joueur resté sur le banc', async () => {
  const o = await suivre('nba', 'basketball', 'nba', [['Brunson', { p: [ny(BRU)] }], ['Brunson et Towns', { p: [ny(BRU), ny(TOW)] }], ['Knicks et Brunson', { t: [NYK], p: [ny(BRU), ny(DRU)] }], ['fin coupée', { t: [NYK], a: { end: false }, p: [ny(BRU)] }], ['Drummond', { p: [ny(DRU)] }],
    ['WNBA', { p: [Object.assign(ny(BRU), { lg: 'wnba' })] }], ['masqué', { p: [ny(BRU, { h: 1 })] }], ['Knicks masqués', { t: [NYK], p: [ny(BRU)], spo: { t: ['basketball/nba:18'], l: [] } }], ['nuit', { p: [ny(BRU)], tz: 'Europe/Paris' }]], [['in'], ['post']], { sched: ['basketball/nba:18'] });
  if (o[1].some(x => x.b !== 'C’est parti · NBA')) return 'début : ' + fmt(o[1]);
  const by = Object.fromEntries(o[2].map(x => [x.who, x.t + ' / ' + x.b])), S = 'Nets 106 – 115 Knicks · NBA', B = '27 points, 3 rebonds, 7 passes déc.', T = '24 points, 13 rebonds, 4 passes déc.';
  const want = { 'Brunson': `Jalen Brunson / ${B}\n${S}`, 'Brunson et Towns': `Jalen Brunson et Karl-Anthony Towns / Jalen Brunson : ${B}\nKarl-Anthony Towns : ${T}\n${S}`, 'Knicks et Brunson': `Fin du match / ${S}\nJalen Brunson : ${B}`, 'fin coupée': `Jalen Brunson / ${B}\n${S}`,
    'masqué': 'Fin du match / Nets – Knicks est terminé (Jalen Brunson). Chiffres et score masqués, mode sans spoiler.', 'Knicks masqués': 'Fin du match / Nets – Knicks est terminé. Score masqué, mode sans spoiler.', 'nuit': `Jalen Brunson / ${B}\n${S}` };
  for (const k of new Set([...Object.keys(want), ...Object.keys(by)])) if (by[k] !== want[k]) return `${k} : ${by[k]}`;
  return '';
});
await t('NBA : un match regardé pour un joueur seulement est lu une fois par minute ; pour un club, toutes les 20 s', async () => {
  const count = async who => { const o = await suivre('nba', 'basketball', 'nba', who, [['in']], { sched: ['basketball/nba:18'] }); NET.sched['basketball/nba:18'] = { events: [{ id: joId('nba'), date: JO.nba.header.competitions[0].date }] };
    NET.espn = []; for (let i = 0; i < 9; i++) { o.C.set(o.C.T + 20e3); await o.C.d.alarm(); if (o.C.st.alarm - o.C.T !== 20e3) return 'réveil ' + (o.C.st.alarm - o.C.T); } delete NET.sched['basketball/nba:18']; return NET.espn.filter(u => /summary/.test(u)).length; };
  const a = await count([['Brunson', { p: [ny(BRU)] }]]), b = await count([['Knicks', { t: [NYK] }]]);
  return a === 3 && b === 9 ? '' : `joueur ${a}, club ${b}`;
});
const nh = (n, tm) => ({ sp: 'hockey', lg: 'nhl', id: JO.nhl.boxscore.players.flatMap(x => x.statistics).flatMap(x => x.athletes).find(a => a.athlete.displayName === n).athlete.id, tm });
await t('NHL : le but et les passes en direct, la prolongation, les chiffres à la fin, le gardien ; pas de but pour qui suit le club', async () => {
  const W30 = { sp: 'hockey', lg: 'nhl', id: '30', c: [] };
  const o = await suivre('nhl', 'hockey', 'nhl', [['Boldy', { p: [nh('Matt Boldy', '30')] }], ['Eichel', { p: [nh('Jack Eichel', '37')] }], ['Hart', { p: [nh('Carter Hart', '37')] }], ['Barbashev', { p: [nh('Ivan Barbashev', '37')] }], ['Wild', { t: [W30] }]], [['in', 3], ['in', 4], ['in', 7], ['post']], { sched: ['hockey/nhl:30', 'hockey/nhl:37'] });
  const no = l => l.filter(x => x.who !== 'Wild' || /^But/.test(x.t));
  if (fmt(no(o[1])) !== 'Eichel: Passe décisive ! Jack Eichel / Golden Knights 1 – 2 Wild, 2e période · but : Mark Stone') return fmt(o[1]);
  if (fmt(no(o[2])) !== 'Boldy: Passe décisive ! Matt Boldy / Golden Knights 1 – 3 Wild, 2e période · but : Maxim Shabanov') return fmt(o[2]);
  if (fmt(no(o[3])) !== 'Boldy: But ! Matt Boldy / Golden Knights 3 – 4 Wild, en prolongation · passe : Quinn Hughes et Kirill Kaprizov') return fmt(o[3]);
  const by = Object.fromEntries(o[4].map(x => [x.who, x.b.split('\n')[0]]));
  return /^1 but, 1 passe déc\., \d tirs?$/.test(by.Boldy) && /^1 passe déc\., 1 tir$/.test(by.Eichel) && by.Hart === '24 arrêts sur 28 tirs' && by.Barbashev === 'Ni but ni passe en 15 min' && by.Wild === 'Golden Knights 3 – 4 Wild · National Hockey League' ? '' : JSON.stringify(by);
});
await t('NHL : la séance de tirs au but n\'est pas un but (Crosby, 12 décembre 2026)', async () => {
  const id = JO.so.boxscore.players[0].statistics[0].athletes[0].athlete.id;
  const o = await suivre('so', 'hockey', 'nhl', [['Crosby', { p: [{ sp: 'hockey', lg: 'nhl', id, tm: '16' }] }]], [['in', 1], ['post']], { sched: ['hockey/nhl:16'] });
  return o[1].length === 1 && o[1][0].t === 'But ! Sidney Crosby' && o[2].length === 1 && o[2][0].t === 'Sidney Crosby' && /^1 but, 4 tirs/.test(o[2][0].b) ? '' : fmt(o[1]) + ' // ' + fmt(o[2]);
});
await t('NFL et MLB : passeur, receveur, défenseur, botteur, frappeur et lanceur, avec les mots de l\'app', async () => {
  const got = [];
  for (const [k, sp, lg] of [['nfl', 'football', 'nfl'], ['mlb', 'baseball', 'mlb']]) {
    const A = new Map(JO[k].boxscore.players.flatMap(T => T.statistics.flatMap(s => s.athletes.map(a => [a.athlete.displayName, [a.athlete.id, T.team.id]]))));
    const o = await suivre(k, sp, lg, [...A].map(([n, [id, tm]]) => [n, { p: [{ sp, lg, id, tm }] }]), [['in'], ['post']], { sched: [...new Set([...A.values()].map(x => `${sp}/${lg}:${x[1]}`))] });
    got.push(...o[2].map(x => `${x.t} : ${x.b.split('\n')[0]}`));
  }
  const want = ['Baker Mayfield : 23 sur 30 à la passe, 212 yards, 1 touchdown', 'Emeka Egbuka : 8 réceptions, 89 yards reçus, 1 touchdown', 'Alex Anzalone : 6 plaquages, 1 sack', 'Chase McLaughlin : 4 sur 4 au pied, 14 points',
    'Bo Bichette : 1 coup sûr sur 4 présences, 1 circuit, 1 point produit', 'Juan Soto : 1 coup sûr sur 4 présences', 'Cristopher Sanchez : 6,1 manches, 6 retraits sur prises, 2 points mérités'];
  return JSON.stringify(got.slice().sort()) === JSON.stringify(want.slice().sort()) ? '' : got.join(' | ');
});
await t('abonnement : joueurs suivis nettoyés (sport, ligue, numéros), 30 au plus', async () => {
  const C = make(), p = await phone(71);
  await C.call('/push/sub', body(p, { p: [ny(BRU), ny(TOW, { h: 1, x: 'non' }), ny('abc'), ny(BRU, { tm: '' }), ny(BRU, { sp: 'golf' }), ny(BRU, { lg: '../x' }), null, ...Array.from({ length: 40 }, (_, i) => ny(String(100 + i)))] }));
  const s = [...(await C.st.list({ prefix: 's:' })).values()][0].p;
  return s.length === 30 && JSON.stringify(s.slice(0, 3)) === JSON.stringify([ny(BRU), ny(TOW, { h: 1 }), ny('100')]) ? '' : s.length + ' ' + JSON.stringify(s.slice(0, 3));
});

await t('carton rouge d\'un joueur suivi : à son nom, avec le score ; celui d\'un autre joueur ne part pas', async () => {
  const R = make(), RM = structuredClone(RES['748395']), d = Date.parse(RM.header.competitions[0].date), red = RM.keyEvents.filter(e => /Red Card/.test(e.type.text)); red[0].participants[0].athlete.id = '777';
  const p = Object.assign(await phone(72), { n: 'joueur' }); await R.call('/push/sub', body(p, { t: [], tz: 'UTC', p: [jp('777', '86')] }));
  NET.sched['soccer/all:86'] = { events: [{ id: '748395', date: RM.header.competitions[0].date, league: { slug: 'esp.1' } }] };
  const live = structuredClone(RM); live.header.competitions[0].status.type = stOf('in'); live.keyEvents = live.keyEvents.filter(e => !/Red Card/.test(e.type.text)); live.header.competitions[0].competitors.forEach(c => { c.score = c.homeAway === 'home' ? '0' : '1'; });
  NET.sum['748395'] = live; R.set(d + 80 * 60e3); await R.d.alarm(); await sent([p]);
  const l2 = structuredClone(live); l2.keyEvents = RM.keyEvents; NET.sum['748395'] = l2; R.set(d + 100 * 60e3); await R.d.alarm(); const out = await sent([p]); delete NET.sched['soccer/all:86'];
  return fmt(out) === 'joueur: Carton rouge · Franco Mastantuono / Real Madrid 0 – 1 Getafe, 90e+5' ? '' : fmt(out);
});
await t('NCAA : le tiret de sa ligue (mens-college-basketball) est accepté, pour un club, une cloche, un joueur et le mode sans spoiler', async () => {
  const C = make(), p = await phone(73), lg = 'mens-college-basketball', k = 'basketball/' + lg;
  await C.call('/push/sub', body(p, { t: [{ sp: 'basketball', lg, id: '150', c: [] }], b: [{ id: '9', sp: 'basketball', lg, d: 1 }], p: [ny('5', { lg, tm: '150' })], spo: { t: [k + ':150'], l: [k] }, L: { [k]: 'NCAA' } }));
  const s = [...(await C.st.list({ prefix: 's:' })).values()][0]; return s.t.length === 1 && s.b.length === 1 && s.p.length === 1 && s.spo.t.length === 1 && s.spo.l.length === 1 && s.L[k] === 'NCAA' ? '' : JSON.stringify(s);
});

// ---- le rugby (n° 11 de la liste du 29 décembre 2026) : vrais relevés d'ESPN du 29 décembre 2026, réduits aux champs lus ----
const RUGBY = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/rugby/espn.json'), 'utf8')); NET.ru = RUGBY.sb;
const TLS = { sp: 'rugby', lg: '270559', id: '25922', c: ['271937'] }, TLN = { sp: 'rugby', lg: '270559', id: '25986', c: ['271937'] }, FRA = { sp: 'rugby', lg: '180659', id: '9', c: ['164205'] };
// le résumé d'un match arrêté après n actions : le score vient des actions, plus d'éventuels points qu'ESPN ne détaille pas (essai de pénalité)
function ruJ(id, st, n = 0, { per = 2, clk = "60'", plus = [0, 0], add = [] } = {}) {
  const j = structuredClone(RUGBY.sum[id]), c = j.header.competitions[0], P = { 1: 5, 2: 2, 3: 3, 4: 3 };
  if (st === 'post') { c.status.period = 2; return j; }
  c.status = { period: st === 'pre' ? 0 : per, displayClock: clk, type: stOf(st) }; c.details = st === 'pre' ? [] : c.details.slice(0, n).concat(add);
  c.competitors.forEach(x => { x.winner = false; x.score = st === 'pre' ? '0' : String(c.details.filter(d => d.team.id === x.team.id).reduce((s, d) => s + (P[d.type.id] || 0), 0) + plus[x.homeAway === 'home' ? 0 : 1]); }); return j;
}
async function ruSuit(id, who, steps) {
  const C = make(), P = [], d = Date.parse(RUGBY.sum[id].header.competitions[0].date); NET.espn = [];
  for (const [n, o] of who) { const p = Object.assign(await phone(700 + P.length), { n }); P.push(p); const r = await C.call('/push/sub', body(p, Object.assign({ t: [], tz: 'UTC', L: { 'rugby/270559': 'Top 14', 'rugby/180659': 'Tournoi des Six Nations' } }, o))); if (r.status !== 200) throw new Error(n + ' ' + r.status); }
  let T = d - 19 * 60e3; const out = []; for (const [mn, j] of steps) { T = d + mn * 60e3; NET.sum[id] = j; C.set(T); await C.d.alarm(); out.push(await envois(P)); } delete NET.sum[id];
  return Object.assign(out, { C, net: [...NET.espn] });
}
await t('rugby : coup d\'envoi, essais avec le score (la transformation suit sans nouvelle alerte), rien pour une pénalité, carton rouge, fin ; un relevé par compétition pour tous', async () => {
  const red = { type: { id: '6' }, clock: { displayValue: "50'" }, team: { id: '25986' }, participants: [{ athlete: { id: '1', displayName: 'Kyle Sinckler' } }] };
  const o = await ruSuit('604451', [['Toulouse', { t: [TLS] }], ['Toulon masqué', { t: [TLN], spo: { t: ['rugby:25986'], l: [] } }], ['Pau', { t: [{ sp: 'rugby', lg: '270559', id: '270567', c: ['271937'] }] }]],
    [[-18, ruJ('604451', 'pre')], [-12, ruJ('604451', 'pre')], [2, ruJ('604451', 'in', 0, { per: 1, clk: "2'" })], [28, ruJ('604451', 'in', 1, { per: 1, clk: "28'" })], [31, ruJ('604451', 'in', 2, { per: 1, clk: "30'" })], [33, ruJ('604451', 'in', 3, { per: 1, clk: "32'" })], [66, ruJ('604451', 'in', 4, { clk: "50'", add: [red] })], [120, ruJ('604451', 'post')]]);
  const got = o.map(fmt);
  if (got[0]) return 'premier regard : ' + got[0];
  if (!/^Toulouse: Toulouse – Toulon .*Toulon masqué: Toulouse – Toulon /.test(got[1]) || /Pau/.test(got.join())) return '15 min : ' + got[1];
  if (!/Toulouse – Toulon/.test(got[2]) || !/Toulon masqué/.test(got[2])) return 'coup d\'envoi : ' + got[2];
  if (got[3]) return 'pénalité : ' + got[3];
  if (got[4] !== 'Toulouse: Essai ! Toulouse 8 – 0 Toulon / Celian Pouzelgues, 30e') return 'essai : ' + got[4];
  if (got[5]) return 'transformation : ' + got[5];
  if (!/^Toulouse: Carton rouge/.test(got[6]) || !/Kyle Sinckler, 50e/.test(got[6]) || /masqué/.test(got[6])) return 'rouge : ' + got[6];
  if (!/Toulouse 31 – 6 Toulon/.test(got[7]) || !/Toulon masqué: [^|]*(masqué|sans spoiler)/i.test(got[7]) || /masqué: [^|]*31/.test(got[7])) return 'fin : ' + got[7];
  const n = o.net.filter(u => /scoreboard/.test(u)); if (n.length !== new Set(n).size || n.length > 8 || o.net.some(u => /teams\/\d+\/schedule/.test(u))) return 'relevés : ' + n.length + ' ' + n.join(' ');
  return '';
});
await t('rugby : un essai de pénalité manque chez ESPN, l\'essai suivant part sans score ; fin serrée dès la 70e à 7 points ou moins', async () => {
  // le Tournoi 2026 est passé : le match est ajouté par sa cloche
  const id = '602516', d = Date.parse(RUGBY.sum[id].header.competitions[0].date), b = [{ id, sp: 'rugby', lg: '180659', d }];
  const o = await ruSuit(id, [['cloche', { b }]], [[-10, ruJ(id, 'pre')], [2, ruJ(id, 'in', 0, { per: 1, clk: "2'" })], [75, ruJ(id, 'in', 20, { clk: "57'", plus: [7, 0] })], [94, ruJ(id, 'in', 23, { clk: "76'", plus: [7, 0] })], [96, ruJ(id, 'in', 24, { clk: "77'", plus: [7, 0] })]]);
  const g = o.map(fmt); if (!/France – Angleterre/.test(g[1])) return 'début : ' + g[1];
  if (!/cloche: Essai ! France – Angleterre \/ /.test(g[2]) || /Essai ! France \d/.test(g[2])) return 'sans score : ' + g[2];
  if (!/Fin serrée/i.test(g[3])) return 'fin serrée : ' + g[3];
  return /Essai ! France – Angleterre \/ Tommy Freeman, 77e/.test(g[4]) ? '' : '77e : ' + g[4];
});
await t('rugby : un match dont l\'heure n\'est pas fixée n\'est ni surveillé ni annoncé, et les doublons d\'ESPN sont écartés', async () => {
  const sb = structuredClone(RUGBY.sb), k = '270559/scoreboard?dates=202612&limit=300'; const e = sb[k].events.find(x => x.id === '604451'); e.competitions[0].timeValid = false; NET.ru = sb;
  const o = await ruSuit('604451', [['Toulouse', { t: [TLS] }]], [[-18, ruJ('604451', 'pre')], [-12, ruJ('604451', 'pre')]]); NET.ru = RUGBY.sb;
  if (o.net.some(u => /summary/.test(u)) || fmt(o[1])) return 'heure à fixer : ' + fmt(o[1]);
  const tw = structuredClone(RUGBY.sb), y = structuredClone(tw[k].events.find(x => x.id === '604451')); y.id = '999001'; y.competitions[0].competitors[0].team.id = '289546'; tw[k].events.push(y); NET.ru = tw;
  const q = await ruSuit('604451', [['Toulouse', { t: [TLS] }]], [[-18, ruJ('604451', 'pre')]]); NET.ru = RUGBY.sb;
  return q.net.filter(u => /summary/.test(u)).length === 1 ? '' : 'doublon : ' + q.net.join(' ');
});

// ---- le service worker montre le message en entier et garde le lien de chaque sorte d'alerte ----
await t('sw.js : la notification garde le lien d\'un match, d\'un Grand Prix, du tennis et de l\'UFC ; un autre lien ouvre l\'app', async () => {
  const on = {}, shown = [], self = { addEventListener: (k, f) => { on[k] = f; }, registration: { showNotification: (t, o) => { shown.push({ t, u: o.data.u, b: o.body }); } } };
  runInNewContext(readFileSync(join(ROOT, 'sw.js'), 'utf8'), { self, caches: {}, setTimeout, URL, location: { origin: O } });
  const push = m => on.push({ data: { json: () => m }, waitUntil() { } });
  const ok = ['./?m=401879200', './?gp=600052105', './?tn=atp.179534', './?mmev=600058853', './?mmb=401880101', './']; ok.forEach(u => push({ t: 'x', b: 'y', u })); push({ t: 'x', b: 'y', u: 'https://evil.example.com' }); push({ t: 'x', b: 'y', u: './?z=1' });
  return shown.map(x => x.u).join(' ') === [...ok, './', './'].join(' ') ? '' : shown.map(x => x.u).join(' ');
});

// ---- la copie vers un autre appareil par un code court (n° 10 de la liste du 29 décembre 2026 au soir) ----
const XID = 'AbCdEfGhIjKlMnOpQrStUv', XID2 = 'zzzzzzzzzzzzzzzzzzzzz_', XD = 'x'.repeat(200);
await t('copie : dépôt, lecture pendant dix minutes, puis refus et effacement', async () => {
  const C = make(), r = await C.call('/xfer/put', { id: XID, d: XD }), j = await r.json(); if (r.status !== 200 || !j.ok || j.s !== 600 || r.headers.get('Cache-Control') !== 'no-store') return 'dépôt : ' + r.status + ' ' + JSON.stringify(j);
  if ((await C.call('/xfer/put', { id: XID, d: 'y'.repeat(200) })).status !== 409) return 'un numéro pris est remplacé';
  C.set(C.T + 599e3); const g = await C.call('/xfer/get', { id: XID }), o = await g.json(); if (g.status !== 200 || o.d !== XD || g.headers.get('Access-Control-Allow-Origin') !== O) return 'lecture : ' + g.status;
  C.set(C.T + 1000); if ((await C.call('/xfer/get', { id: XID })).status !== 404) return 'lu après dix minutes'; return [...C.st.m.keys()].some(k => k.startsWith('tr:')) ? 'texte gardé : ' + [...C.st.m.keys()] : '';
});
await t('copie : annulée, elle disparaît ; le réveil des 30 minutes efface les textes expirés', async () => {
  const C = make(); await C.call('/xfer/put', { id: XID, d: XD }); await C.call('/xfer/put', { id: XID2, d: XD }); await C.call('/xfer/del', { id: XID }); if ((await C.call('/xfer/get', { id: XID })).status !== 404) return 'encore lue';
  if ((await C.call('/xfer/get', { id: XID2 })).status !== 200) return 'l’autre dépôt a disparu'; C.set(C.T + 601e3); const w = []; await W.scheduled({}, C.env, { waitUntil: x => w.push(x) }); await Promise.all(w); return [...C.st.m.keys()].some(k => k.startsWith('tr:')) ? 'texte gardé' : '';
});
await t('copie : entrées refusées (origine, méthode, type, numéro, texte, poids)', async () => {
  const C = make(), st = async (p, b, o) => (await C.call(p, b, o)).status, got = [await st('/xfer/put', { id: XID, d: XD }, { origin: 'https://evil.example.com' }), await st('/xfer/put', { id: XID, d: XD }, { origin: 'http://localhost:8790' }), await st('/xfer/get'), await st('/xfer/put', { id: XID, d: XD }, { ct: 'text/plain' }),
    await st('/xfer/put', { id: 'court', d: XD }), await st('/xfer/put', { id: XID, d: '<script>' + XD }), await st('/xfer/put', { id: XID }), await st('/xfer/put', { id: XID, d: 'x'.repeat(90101) }), await st('/xfer/autre', { id: XID }), await st('/xfer/get', '{')];
  return got.join() === '403,403,405,415,400,400,400,413,404,400' && !C.st.m.size ? '' : got.join() + ' ' + [...C.st.m.keys()];
});
await t('copie : soixante dépôts au plus, quarante numéros inconnus en dix minutes', async () => {
  const C = make(), id = i => 'a'.repeat(19) + String(i).padStart(3, '0'); for (let i = 0; i < 60; i++) if ((await C.call('/xfer/put', { id: id(i), d: XD })).status !== 200) return 'dépôt ' + i;
  if ((await C.call('/xfer/put', { id: id(60), d: XD })).status !== 507) return 'soixante et un'; for (let i = 0; i < 40; i++) if ((await C.call('/xfer/get', { id: id(100 + i) })).status !== 404) return 'essai ' + i;
  if ((await C.call('/xfer/get', { id: id(1) })).status !== 429) return 'quarante et un essais'; C.set(C.T + 601e3); return (await C.call('/xfer/get', { id: id(1) })).status === 404 ? '' : 'toujours bloqué';
});

// ---- filet de sécurité (tâche planifiée toutes les 30 min) ----
await t('tâche planifiée : relance un réveil perdu s\'il y a des abonnés', async () => {
  const C = make(); const p = await phone(90); await C.call('/push/sub', body(p)); await C.st.deleteAlarm();
  const w = []; await W.scheduled({}, C.env, { waitUntil: x => w.push(x) }); await Promise.all(w);
  return C.st.alarm ? '' : 'aucun réveil';
});

console.log(fails.length ? `\n${fails.length} test(s) des alertes en échec.` : '\nTous les tests des alertes passent.');
process.exit(fails.length ? 1 : 0);
