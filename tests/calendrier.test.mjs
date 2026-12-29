/* FanSight · tests du calendrier des suivis (Worker, Durable Object Alerts, demande n° 72, partie 2), sans réseau.
   Le Durable Object tourne avec un faux stockage et une horloge réglée au 25 décembre 2026 à 22 h 30 UTC ; ESPN répond
   avec de vrais calendriers enregistrés ce jour-là et réduits aux champs lus (fixtures/calendrier/espn.json) : Liverpool
   dans toutes ses compétitions, Denver, la F1 2026 et 2027, les galas de l'UFC. */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const f = join(mkdtempSync(join(tmpdir(), 'fs-cal-')), 'worker.mjs');
writeFileSync(f, readFileSync(join(ROOT, 'worker.js'), 'utf8'));
const mod = await import(pathToFileURL(f).href);
const W = mod.default, Alerts = mod.Alerts;
const REC = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/calendrier/espn.json'), 'utf8'));
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
const O = 'https://yancey15793-sys.github.io', HOST = 'https://fansight-pwa.yancey15793.workers.dev';
const fails = [];
async function t(name, fn) { let msg = ''; try { msg = (await fn()) || ''; } catch (e) { msg = 'exception : ' + (e && e.stack || e); } console.log((msg ? 'ÉCHEC ' : 'OK    ') + name + (msg ? ' — ' + msg : '')); if (msg) fails.push(name); }

function store() {
  const m = new Map(); const cp = v => v === undefined ? undefined : structuredClone(v);
  return { m, async get(k) { return cp(m.get(k)); }, async put(k, v) { m.set(k, cp(v)); }, async delete(k) { return m.delete(k); },
    async list({ prefix = '', limit = Infinity } = {}) { const o = new Map(); for (const [k, v] of [...m.entries()].sort()) { if (k.startsWith(prefix)) o.set(k, cp(v)); if (o.size >= limit) break; } return o; },
    async getAlarm() { return null; }, async setAlarm() { }, async deleteAlarm() { } };
}
const NET = { espn: [], patch: null };
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.startsWith(ESPN)) {
    NET.espn.push(u); const k = u.slice(ESPN.length);
    let j = REC[k] ? structuredClone(REC[k]) : { events: [] }; if (NET.patch) j = NET.patch(k, j) || j;
    return Response.json(j);
  }
  throw new Error('réseau interdit : ' + u);
};
function make() {
  const st = store(); const d = new Alerts({ storage: st }, {}); let T = Date.parse('2026-12-25T22:30Z'); d.now = () => T;
  const env = { ALERTS: { idFromName: () => 'main', get: () => ({ fetch: (u, i) => d.fetch(new Request(u, i)) }) } };
  const req = (path, { method = 'GET', origin, body } = {}) => W.fetch(new Request(HOST + path, { method, headers: Object.assign(origin ? { Origin: origin } : {}, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined }), env, {});
  const set = (id, c) => req('/cal/set', { method: 'POST', origin: O, body: { id, c } });
  const ics = async id => { const r = await req('/cal/' + id + '.ics'); return { r, txt: await r.text() }; };
  return { st, d, env, req, set, ics, clock: x => { T = x; } };
}
const ID = 'AbCdEfGhIjKlMnOpQrStUv', ID2 = 'zzzzzzzzzzzzzzzzzzzzz_';
// les événements d'un texte iCalendar : lignes dépliées, champs par nom
function parse(txt) {
  const lines = txt.split('\r\n').reduce((a, l) => { if (/^[ \t]/.test(l)) a[a.length - 1] += l.slice(1); else a.push(l); return a; }, []);
  const out = []; let cur = null;
  for (const l of lines) { if (l === 'BEGIN:VEVENT') cur = {}; else if (l === 'END:VEVENT') { out.push(cur); cur = null; } else if (cur) { const i = l.indexOf(':'); cur[l.slice(0, i)] = l.slice(i + 1); } }
  return out;
}

await t('abonnement : la liste rangée avec l\'Origin de l\'app, le calendrier lu sans Origin', async () => {
  const x = make();
  const s = await x.set(ID, 's364~nba.7~f1~mm3155420'); if (s.status !== 200) return 'set ' + s.status;
  if (s.headers.get('Access-Control-Allow-Origin') !== O) return 'CORS de l\'écriture';
  const { r, txt } = await x.ics(ID);
  if (r.status !== 200) return 'lecture ' + r.status;
  if (!/^text\/calendar/.test(r.headers.get('Content-Type'))) return 'type ' + r.headers.get('Content-Type');
  if (!txt.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') || !txt.endsWith('END:VCALENDAR\r\n')) return 'enveloppe';
  if (!/X-WR-CALNAME:FanSight\r\n/.test(txt) || !/REFRESH-INTERVAL;VALUE=DURATION:PT6H/.test(txt)) return 'nom ou relecture';
  const ev = parse(txt); if (ev.length < 100) return ev.length + ' événements';
  if (new Set(ev.map(e => e.UID)).size !== ev.length) return 'UID en double';
});

await t('football : toutes les compétitions, le club qui reçoit d\'abord, lieu, compétition et diffuseur en français, lien vers le match', async () => {
  const x = make(); await x.set(ID, 's364'); const ev = parse((await x.ics(ID)).txt);
  const hull = ev.find(e => e.SUMMARY === 'Hull City – Liverpool'); if (!hull) return 'Hull City – Liverpool absent';
  if (hull.DTSTART !== '20261226T173000Z' || hull.DTEND !== '20261226T193000Z') return hull.DTSTART + ' ' + hull.DTEND;
  if (hull.LOCATION !== 'The MKM Stadium\\, Hull') return 'lieu ' + hull.LOCATION;
  if (hull.DESCRIPTION !== 'Premier League\\nDiffuseur habituel en France : Canal+.') return 'description ' + hull.DESCRIPTION;
  if (hull.CATEGORIES !== 'Premier League') return 'catégorie ' + hull.CATEGORIES;
  if (hull.URL !== 'https://yancey15793-sys.github.io/fansight-pwa-/?m=401878733&d=20261226') return 'lien ' + hull.URL;
  if (hull.UID !== 'espn-401878733@fansight') return 'UID ' + hull.UID;
  const cats = new Set(ev.map(e => e.CATEGORIES));
  for (const c of ['Premier League', 'Ligue des champions', 'Coupe de la Ligue anglaise']) if (!cats.has(c)) return c + ' absente : ' + [...cats].join(', ');
  // un match joué reste, sans son score (rien dans le titre ni ailleurs)
  const leeds = ev.find(e => /Leeds/.test(e.SUMMARY)); if (!leeds || leeds.SUMMARY !== 'Liverpool – Leeds United') return 'match joué ' + (leeds && leeds.SUMMARY);
  if (ev.some(e => /\b\d+\s*[-–]\s*\d+\b/.test(e.SUMMARY + (e.DESCRIPTION || '')))) return 'un score dans le calendrier';
  // la fenêtre : 14 jours avant, rien de plus ancien
  if (ev.some(e => e.DTSTART < '20261211')) return 'match trop ancien';
});

await t('NBA : l\'équipe de l\'extérieur d\'abord, 2 h 30, saison et playoffs demandés', async () => {
  const x = make(); await x.set(ID, 'nba.7'); const ev = parse((await x.ics(ID)).txt);
  const g = ev.find(e => e.UID === 'espn-401909101@fansight'); if (!g) return 'Nuggets – Warriors absent';
  if (g.SUMMARY !== 'Nuggets – Warriors') return g.SUMMARY;
  if (g.DTSTART !== '20261226T033000Z' || g.DTEND !== '20261226T060000Z') return g.DTSTART + ' ' + g.DTEND;
  if (!/^NBA\\nDiffuseur habituel en France : beIN Sports et NBA League Pass\.$/.test(g.DESCRIPTION)) return g.DESCRIPTION;
  if (!NET.espn.some(u => u.endsWith('basketball/nba/teams/7/schedule?seasontype=3'))) return 'playoffs pas demandés';
});

await t('F1 : qualifications, sprint et course, nom du Grand Prix en français sans sponsor, essais écartés', async () => {
  const x = make(); await x.set(ID, 'f1'); const ev = parse((await x.ics(ID)).txt);
  const q = ev.find(e => e.SUMMARY === 'Grand Prix de Bahreïn · Qualifications'); if (!q) return 'qualifications de Bahreïn absentes';
  if (q.DTSTART !== '20270313T160000Z' || q.DTEND !== '20270313T170000Z') return q.DTSTART + ' ' + q.DTEND;
  if (q.LOCATION !== 'Bahrain International Circuit\\, Sakhir') return q.LOCATION;
  if (!ev.some(e => e.SUMMARY === 'Grand Prix de Bahreïn · Course' && e.DTEND.slice(9, 11) - e.DTSTART.slice(9, 11) === 2)) return 'course de 2 h';
  if (!ev.some(e => /· Sprint$/.test(e.SUMMARY)) || !ev.some(e => /· Qualifications du sprint$/.test(e.SUMMARY))) return 'sprint';
  if (ev.some(e => /Essais|EL1|FP1|Gulf Air/.test(e.SUMMARY))) return 'essais ou sponsor';
  if (ev.some(e => e.CATEGORIES !== 'Formule 1')) return 'catégorie';
});

await t('UFC : seulement les galas du combattant suivi, l\'affiche, le combat principal, ou tous les galas avec « ufc »', async () => {
  const x = make(); await x.set(ID, 'mm3155420'); let ev = parse((await x.ics(ID)).txt);
  if (ev.length !== 1) return ev.length + ' galas';
  const g = ev[0]; if (g.SUMMARY !== 'UFC Fight Night · Rodriguez vs Garcia') return g.SUMMARY;
  if (g.DTSTART !== '20270116T220000Z' || g.DTEND !== '20270117T020000Z') return g.DTSTART + ' ' + g.DTEND;
  if (!/^Combat principal : Steve Garcia contre Yair Rodriguez\.\\nTon combattant est au combat principal\.\\nDiffuseur habituel en France : RMC Sport\.$/.test(g.DESCRIPTION)) return g.DESCRIPTION;
  await x.set(ID, 'ufc'); ev = parse((await x.ics(ID)).txt);
  if (ev.length < 5) return 'tous les galas : ' + ev.length;
});

await t('lignes de 75 octets au plus, CRLF, échappement des virgules et points-virgules', async () => {
  const x = make(); await x.set(ID, 's364~nba.7~f1~ufc'); const { txt } = await x.ics(ID);
  const enc = new TextEncoder(), lines = txt.split('\r\n');
  const long = lines.find(l => enc.encode(l).length > 75); if (long) return 'trop longue : ' + long;
  if (/[^\r]\n/.test(txt)) return 'fin de ligne sans CR';
  if (!/LOCATION:Anfield\\, Liverpool/.test(txt)) return 'virgule non échappée';
});

await t('reporté, annulé, sans heure : « Reporté · », STATUS:CANCELLED, journée entière avec « Horaire à confirmer »', async () => {
  const x = make();
  NET.patch = (k, j) => { if (k === 'soccer/all/teams/364/schedule?fixture=true') j.events.forEach(e => { const c = e.competitions[0];
    if (e.id === '401878733') c.status.type.name = 'STATUS_POSTPONED'; if (e.name === 'Aston Villa at Liverpool' || /Coventry/.test(e.name)) c.timeValid = false;
    if (/Sunderland/.test(e.name)) c.status.type.name = 'STATUS_CANCELED'; }); return j; };
  try {
    await x.set(ID, 's364'); const ev = parse((await x.ics(ID)).txt);
    if (!ev.some(e => e.SUMMARY === 'Reporté · Hull City – Liverpool')) return 'reporté';
    const can = ev.find(e => /Sunderland/.test(e.SUMMARY)); if (!can || can.STATUS !== 'CANCELLED' || !/^Annulé · /.test(can.SUMMARY)) return 'annulé ' + JSON.stringify(can);
    const all = ev.find(e => /Coventry/.test(e.SUMMARY)); if (!all || !all['DTSTART;VALUE=DATE'] || !/Horaire à confirmer\./.test(all.DESCRIPTION)) return 'sans heure ' + JSON.stringify(all);
  } finally { NET.patch = null; }
});

await t('les calendriers d\'ESPN gardés 6 h : une deuxième lecture ne redemande rien, la liste changée se lit tout de suite', async () => {
  const x = make(); await x.set(ID, 's364~f1'); await x.ics(ID); const n = NET.espn.length;
  await x.ics(ID); if (NET.espn.length !== n) return 'redemandé avant 6 h';
  await x.set(ID, 'f1'); const ev = parse((await x.ics(ID)).txt);
  if (ev.some(e => /Liverpool/.test(e.SUMMARY))) return 'Liverpool encore là après le changement de liste';
  if (NET.espn.length !== n) return 'F1 redemandée';
  x.clock(Date.parse('2026-12-26T05:00Z')); await x.ics(ID); if (NET.espn.length === n) return 'pas relu après 6 h';
});

await t('budget : 20 suivis au plus, 40 lectures d\'ESPN au plus par demande, rien de redemandé ensuite', async () => {
  const x = make(); const c = Array.from({ length: 20 }, (_, i) => 'nba.' + (i + 1)).join('~');
  await x.set(ID, c); const n = NET.espn.length; await x.ics(ID);
  if (NET.espn.length - n > 40) return (NET.espn.length - n) + ' lectures';
  const m = NET.espn.length; await x.ics(ID); if (NET.espn.length - m !== 0) return 'redemandé : ' + (NET.espn.length - m);
});

await t('couper l\'adresse : le calendrier se vide, l\'adresse reste connue ; une autre liste la rallume', async () => {
  const x = make(); await x.set(ID, 's364');
  const d = await x.req('/cal/del', { method: 'POST', origin: O, body: { id: ID } }); if (d.status !== 200) return 'del ' + d.status;
  const { r, txt } = await x.ics(ID); if (r.status !== 200 || /BEGIN:VEVENT/.test(txt) || !/X-WR-CALNAME:FanSight/.test(txt)) return 'calendrier pas vide';
  await x.set(ID, 'f1'); if (!parse((await x.ics(ID)).txt).length) return 'pas rallumé';
});

await t('refus : adresse inconnue ou mal formée, écriture sans Origin, liste invalide, méthode, trop d\'adresses', async () => {
  const x = make();
  if ((await x.ics(ID2)).r.status !== 404) return 'inconnue';
  if ((await x.req('/cal/abc.ics')).status !== 404) return 'mal formée';
  if ((await x.req('/cal/' + ID + '.ics', { method: 'POST' })).status !== 405) return 'méthode';
  if ((await x.req('/cal/set', { method: 'POST', body: { id: ID, c: 's364' } })).status !== 403) return 'sans Origin';
  if ((await x.req('/cal/set', { method: 'POST', origin: 'https://exemple.org', body: { id: ID, c: 's364' } })).status !== 403) return 'autre Origin';
  for (const c of ['', 's364~', 'x12', 'nba.abc', 'tennis.1', Array.from({ length: 21 }, (_, i) => 's' + i).join('~')]) if ((await x.set(ID, c)).status !== 400) return 'liste acceptée : ' + c;
  if ((await x.set('court', 's364')).status !== 400) return 'code trop court';
  if ((await x.req('/cal/set', { method: 'GET', origin: O })).status !== 405) return 'GET sur set';
  for (let i = 0; i < 1000; i++) await x.st.put('cl:' + String(i).padStart(22, 'a'), { c: 's1', at: 0 });
  if ((await x.set(ID, 's364')).status !== 507) return 'au-delà de 1 000 adresses';
  if ((await x.set('a'.repeat(19) + '999', 's364')).status !== 200) return 'une adresse connue doit pouvoir changer';
});

// ---- le rugby (n° 11 de la liste du 29 décembre 2026) ----
const RUGBY = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/rugby/espn.json'), 'utf8')).sb;
await t('rugby : un club en Top 14 et en Champions Cup, le club qui reçoit d\'abord, noms de l\'app, heure à fixer sur la journée entière', async () => {
  Object.entries(RUGBY).forEach(([k, v]) => { REC['rugby/' + k] = v; }); NET.espn = [];
  const x = make(); await x.set(ID, 'rc25922'); const ev = parse((await x.ics(ID)).txt);
  if (!ev.length || ev.some(e => !/Toulouse/.test(e.SUMMARY))) return ev.length + ' ' + ev.map(e => e.SUMMARY).join(' | ');
  const n = ev.find(e => e.SUMMARY === 'Bayonne – Toulouse'); if (!n) return ev.map(e => e.SUMMARY).join(' | ');
  if (n.DTSTART !== '20270102T200000Z' || n.DTEND !== '20270102T220000Z' || !/Top 14/.test(n.DESCRIPTION) || !/Canal\+/.test(n.DESCRIPTION)) return JSON.stringify(n);
  if (!ev.some(e => /Champions Cup/.test(e.DESCRIPTION) && /beIN Sports/.test(e.DESCRIPTION))) return 'Champions Cup absente';
  if (!ev.some(e => e['DTSTART;VALUE=DATE'] && /Horaire à confirmer/.test(e.DESCRIPTION))) return 'aucun horaire à confirmer : ' + ev.map(e => Object.keys(e).join()).pop();
  const r = NET.espn.filter(u => /rugby/.test(u)); if (r.some(u => /schedule/.test(u)) || r.length !== new Set(r).size) return r.join(' ');
  const c = NET.espn.length; await x.ics(ID); return NET.espn.length === c ? '' : 'relu alors que tout est frais';
});
await t('rugby : une sélection (Coupe du monde 2027), un numéro en double ramené au bon club', async () => {
  const x = make(); await x.set(ID, 'rn9~rc289546'); const ev = parse((await x.ics(ID)).txt); const f = ev.filter(e => /France/.test(e.SUMMARY));
  if (f.length !== 3 || !f.some(e => e.SUMMARY === 'France – États-Unis') || !f.every(e => /Coupe du monde de rugby/.test(e.DESCRIPTION))) return f.map(e => e.SUMMARY + ' ' + e.DESCRIPTION).join(' | ');
  return ev.some(e => e.SUMMARY === 'Bayonne – Toulouse') ? '' : 'Toulouse absent';
});

if (fails.length) { console.log(`\n${fails.length} test(s) en échec.`); process.exit(1); }
console.log('\nTous les tests du calendrier passent.');
