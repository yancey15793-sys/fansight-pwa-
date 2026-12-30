/* FanSight · partie 3 : veille quotidienne sur les vrais services (npm run canary).
   Vérifie ce dont l'app dépend, tel qu'elle l'utilise : ESPN en direct (format et autorisation CORS),
   le Worker Cloudflare en production, chaque flux RSS à travers le Worker, et l'app en ligne.
   Chaque vérification ratée est refaite une fois 20 s plus tard, pour ne pas alerter sur un simple hoquet.
   Sortie : un rapport (console, résumé GitHub, veille.md) et le code 1 si quelque chose a changé. */
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { hashes, policy } from './csp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const ORIGIN = 'https://yancey15793-sys.github.io';
const APP = ORIGIN + '/fansight-pwa-/';
const OWN = /const OWN_PROXY = '([^']+)'/.exec(html)[1];
const WORKER = process.env.FS_WORKER || OWN; // FS_WORKER : tester un aperçu de branche du Worker
const WAIT = +(process.env.FS_WAIT || 20000); // délai avant le second essai
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

// ligues et sources lues dans l'app elle-même : la veille suit l'app quand elle change
// (le catalogue seulement : une compétition par ligne, quel que soit son premier champ ; CATALOGUE compte les lignes, pour n'en oublier aucune)
const CAT = html.slice(html.indexOf('\nconst LEAGUES = {'), html.indexOf('\n};', html.indexOf('\nconst LEAGUES = {')));
const CATALOGUE = (CAT.match(/^\s+\w+:\s+\{ /gm) || []).length;
const LEAGUES = [...CAT.matchAll(/^\s+(\w+):\s+\{ [^\n]*?sport: '([\w-]+)', lg: '([\w.-]+)'/gm)].map(m => ({ k: m[1], sport: m[2], lg: m[3] }));
// la F1, le tennis et l'UFC n'ont ni équipes, ni classement de ligue, ni centre de match chez ESPN : leurs propres vérifications (2 bis)
const SOLO = ['racing', 'tennis', 'mma']; const isSolo = L => SOLO.includes(L.sport);
const SOURCES = [...html.slice(html.indexOf('const BASE_SOURCES'), html.indexOf('];', html.indexOf('const BASE_SOURCES'))).matchAll(/\{ id: '([\w-]+)', name: (?:"([^"]+)"|'([^']+)'), label: '([^']+)'[^}]*url: '([^']+)' \}/g)].map(m => ({ id: m[1], name: (m[2] || m[3]) + ' ' + m[4], url: m[5] }));

// scripts du lecteur et leur empreinte (READER_LIBS d'index.html)
const LIBS = [...html.matchAll(/\['(https:\/\/cdn\.jsdelivr\.net\/[^']+)', '(sha384-[^']+)'\]/g)].map(m => ({ url: m[1], sri: m[2] }));

if (LEAGUES.length < 10 || LEAGUES.length !== CATALOGUE || SOURCES.length < 8 || LIBS.length < 2) { console.error(`Lecture d'index.html ratée (${LEAGUES.length} ligues sur ${CATALOGUE}, ${SOURCES.length} sources, ${LIBS.length} scripts du lecteur) : adapter canary.mjs au nouveau format.`); process.exit(1); }

const pad = n => String(n).padStart(2, '0');
const today = (() => { const d = new Date(Date.now() - 4 * 3600e3); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()); })(); // jour en Guadeloupe
const espn = (sport, lg, path) => `https://site.api.espn.com/apis/site/v2/sports/${sport}/${lg}/${path}`;

// dix demandes à la fois au plus : tout le catalogue d'un coup ressemblerait à une attaque
let busy = 0; const queue = [];
const slot = async fn => { if (busy >= 10) await new Promise(r => queue.push(r)); else busy++; try { return await fn(); } finally { const n = queue.shift(); if (n) n(); else busy--; } };
const get = (url, o) => slot(() => get1(url, o));
async function get1(url, { origin = ORIGIN, timeout = 20000 } = {}) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), timeout);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, ...(origin ? { Origin: origin } : {}) }, signal: c.signal, redirect: 'follow' });
    const text = await r.text();
    return { status: r.status, text, acao: r.headers.get('access-control-allow-origin'), type: r.headers.get('content-type') || '' };
  } finally { clearTimeout(t); }
}
const json = r => { try { return JSON.parse(r.text); } catch (e) { throw new Error('réponse illisible (pas du JSON)'); } };
const need = (cond, msg) => { if (!cond) throw new Error(msg); };

const results = [];
async function check(group, name, fn) {
  let err = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try { const note = await fn(); results.push({ group, name, ok: true, note: note || '' }); return; }
    catch (e) { err = e; if (attempt === 0) await new Promise(r => setTimeout(r, WAIT)); }
  }
  results.push({ group, name, ok: false, note: String(err && (err.cause?.code || err.message) || err) });
}

const sampleEvents = {};
// 1. ESPN : tableau des scores de chaque ligue, en direct depuis le navigateur (CORS)
await Promise.all(LEAGUES.map(L => check('ESPN', `Tableau des scores ${L.k.toUpperCase()}`, async () => {
  const r = await get(espn(L.sport, L.lg, `scoreboard?dates=${today}&limit=100`));
  need(r.status === 200, 'statut ' + r.status);
  need(r.acao, 'plus d\'autorisation CORS : l\'app ne peut plus le lire en direct');
  const j = json(r);
  need(Array.isArray(j.events), 'champ events absent');
  need(j.leagues && j.leagues[0] && Array.isArray(j.leagues[0].calendar), 'calendrier de la ligue absent (onglet Matchs des pages de ligue)');
  if (isSolo(L)) return j.events.length + ' événements'; // leur contenu : voir 2 bis
  for (const ev of j.events) {
    const c = ev.competitions && ev.competitions[0];
    need(c && c.competitors && c.competitors.length === 2, 'match sans ses deux équipes');
    need(c.competitors.every(t => t.team && t.team.id && (t.team.shortDisplayName || t.team.displayName) && 'score' in t && t.homeAway), 'équipe sans id, nom, score ou côté');
    need(['pre', 'in', 'post'].includes(ev.status?.type?.state), 'état du match inconnu : ' + ev.status?.type?.state);
  }
  const done = j.events.find(e => e.status.type.state === 'post') || j.events[0];
  if (done) sampleEvents[L.k] = { L, id: done.id };
  return j.events.length + ' matchs';
})));

// 2. ESPN : classements (un par sport), lus par les pages club et ligue
// la première ligue de chaque sport (Premier League, NBA…) : une coupe n'a pas de classement
const TEAM = LEAGUES.filter(L => !isSolo(L));
const bySport = Object.values(Object.fromEntries(TEAM.slice().reverse().map(L => [L.sport, L])));
await Promise.all(bySport.map(L => check('ESPN', `Classement ${L.k.toUpperCase()}`, async () => {
  const r = await get(`https://site.api.espn.com/apis/v2/sports/${L.sport}/${L.lg}/standings`);
  need(r.status === 200, 'statut ' + r.status); need(r.acao, 'plus d\'autorisation CORS');
  const j = json(r);
  const groups = []; (function walk(n) { if (!n) return; if (n.standings && n.standings.entries) groups.push(n); (n.children || []).forEach(walk); })(j);
  need(groups.length, 'aucun groupe de classement (format changé)');
  const e = groups[0].standings.entries[0];
  need(e && e.team && e.team.id && Array.isArray(e.stats) && e.stats.length, 'ligne de classement sans équipe ni statistiques');
  return groups.reduce((n, g) => n + g.standings.entries.length, 0) + ' équipes';
})));

// 2 bis. F1, tennis et UFC : ce que lisent f1Load, tnLoad et mmLoad (saison ou plages de dates, classements, sportifs)
const DAY = 864e5; const d8 = t => { const d = new Date(t); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()); };
const read = async url => { const r = await get(url, { timeout: 30000 }); need(r.status === 200, 'statut ' + r.status); need(r.acao, 'plus d\'autorisation CORS'); return json(r); };
const person = x => x && x.athlete && x.athlete.displayName;
const STATES = ['pre', 'in', 'post'];
// l'app laisse de côté un match ou un combat incomplet : la veille n'alerte que si plus d'un sur dix l'est
const most = (list, ok, msg) => { const n = list.filter(x => !ok(x)).length; need(n <= list.length / 10, `${n} ${msg} sur ${list.length}`); };
const solo = lg => LEAGUES.find(L => isSolo(L) && L.lg === lg);
if (solo('f1')) {
  await check('ESPN', 'Saison et séances F1', async () => {
    const y = +today.slice(0, 4); const evs = (await Promise.all([y, y + 1].map(a => read(espn('racing', 'f1', `scoreboard?dates=${a}`))))).flatMap(j => j.events || []);
    need(evs.length, 'aucun Grand Prix cette saison ni la suivante');
    for (const e of evs) need(e.id && e.date && Array.isArray(e.competitions) && e.competitions.length && e.competitions.every(c => c.type && STATES.includes(c.status?.type?.state)), 'Grand Prix sans séance, sans type ou sans état : ' + e.name);
    const done = evs.flatMap(e => e.competitions).filter(c => c.status.type.completed && (c.competitors || []).length);
    need(done.every(c => c.competitors.every(x => x.id && person(x) && x.order != null)), 'séance terminée sans pilote ou sans ordre d\'arrivée');
    return `${evs.length} Grands Prix, ${done.length} séances classées`;
  });
  await check('ESPN', 'Classements F1 (pilotes et écuries)', async () => {
    const [dr, ct] = ((await read('https://site.api.espn.com/apis/v2/sports/racing/f1/standings')).children || []).map(c => c.standings?.entries || []);
    need(dr && dr.length && dr.every(e => e.athlete?.id && e.athlete.displayName && Array.isArray(e.stats) && e.stats.length), 'classement des pilotes absent ou sans pilote');
    need(ct && ct.length && ct.every(e => e.team?.id && Array.isArray(e.stats) && e.stats.length), 'classement des écuries absent ou sans écurie');
    need(dr[0].stats.some(s => s.name === 'rank' || s.type === 'rank') && dr[0].stats.some(s => ['championshipPts', 'points'].includes(s.name) || ['championshipPts', 'points'].includes(s.type)), 'rang ou points des pilotes absents');
    return `${dr.length} pilotes, ${ct.length} écuries`;
  });
}
await Promise.all(['atp', 'wta'].filter(solo).flatMap(lg => [
  check('ESPN', `Tournois et matchs ${lg.toUpperCase()}`, async () => {
    // deux mois en arrière et un en avant : il y a toujours des matchs joués, même à l'intersaison
    const evs = (await read(espn('tennis', lg, `scoreboard?dates=${d8(Date.now() - 60 * DAY)}-${d8(Date.now() + 30 * DAY)}`))).events || []; need(evs.length, 'aucun tournoi sur trois mois');
    const slug = lg === 'atp' ? 'mens-singles' : 'womens-singles';
    const ms = evs.flatMap(e => (e.groupings || []).filter(g => g.grouping?.slug === slug).flatMap(g => g.competitions || [])); need(ms.length, `aucun match de simple (groupe ${slug})`);
    most(ms, c => c.id && c.competitors?.length === 2 && STATES.includes(c.status?.type?.state) && c.round, 'matchs sans leurs deux joueurs, leur tour ou leur état');
    const done = ms.filter(c => c.status.type.name === 'STATUS_FINAL' && c.competitors.every(person));
    need(done.length && done.some(c => c.competitors.some(x => x.winner) && c.competitors.every(x => (x.linescores || []).length)), 'aucun match terminé avec un vainqueur et ses sets');
    return `${evs.length} tournois, ${ms.length} matchs`;
  }),
  check('ESPN', `Classement ${lg.toUpperCase()}`, async () => {
    const ranks = (await read(espn('tennis', lg, 'rankings'))).rankings?.[0]?.ranks || [];
    need(ranks.length >= 50, `${ranks.length} joueurs au lieu de 50 au moins`); need(ranks.every(x => x.athlete?.id && +x.current > 0), 'ligne sans joueur ou sans rang');
    return ranks.length + ' joueurs';
  })]));
if (solo('ufc')) await check('ESPN', 'Galas et combats UFC', async () => {
  const evs = (await read(espn('mma', 'ufc', `scoreboard?dates=${d8(Date.now() - 90 * DAY)}-${d8(Date.now() + 90 * DAY)}`))).events || []; need(evs.length, 'aucun gala sur six mois');
  const bs = evs.flatMap(e => e.competitions || []); need(bs.length, 'aucun combat');
  most(bs, c => c.id && c.competitors?.length === 2 && c.competitors.every(x => x.id) && STATES.includes(c.status?.type?.state), 'combats sans leurs deux combattants ou leur état');
  const done = bs.filter(c => c.status.type.completed);
  need(done.length && done.some(c => c.competitors.some(x => x.winner) && (c.details || []).some(d => /Winner (Kotko|Submission|Decision)/i.test(d.type?.text || ''))), 'aucun combat terminé avec son vainqueur et son issue');
  return `${evs.length} galas, ${bs.length} combats`;
});

// 2 ter. Rugby : l'app et le Worker lisent les mois entiers du Top 14 (aucun autre calendrier ne répond), en tirent le classement, et ne connaissent que les numéros de club de leur table
const T14 = LEAGUES.find(L => L.k === 't14');
if (T14) await check('ESPN', 'Mois et clubs du Top 14', async () => {
  const ids = n => { const i = html.indexOf(`\nconst ${n} = {`); return new Set([...html.slice(i, html.indexOf('};', i)).matchAll(/(?:^|[\s,{])(\d+):/g)].map(m => m[1])); }; const known = new Set([...ids('RU_T'), ...ids('RU_TWIN')]); need(known.size > 14, 'table des clubs de l\'app illisible');
  const days = ((await read(espn('rugby', T14.lg, 'scoreboard'))).leagues?.[0]?.calendar || []).filter(x => typeof x === 'string'); need(days.length, 'aucun jour de match dans le calendrier');
  const near = days.reduce((a, b) => Math.abs(Date.parse(b) - Date.now()) < Math.abs(Date.parse(a) - Date.now()) ? b : a); // le jour de match le plus proche : la trêve d'été n'est pas une panne
  const evs = (await read(espn('rugby', T14.lg, `scoreboard?dates=${d8(near).slice(0, 6)}&limit=300`))).events || []; need(evs.length > 1, 'le mois entier ne répond plus');
  const cs = evs.map(e => e.competitions?.[0]?.competitors || []); need(cs.every(x => x.length === 2), 'match sans ses deux équipes');
  const odd = [...new Set(cs.flat().filter(x => !known.has(String(x.team?.id))).map(x => `${x.team?.displayName} (${x.team?.id})`))]; need(!odd.length, 'club absent de la table de l\'app : ' + odd.join(', '));
  const done = evs.filter(e => e.status?.type?.state === 'post' && e.competitions[0].competitors.some(x => +x.score)); if (done.length) most(done, e => (e.competitions[0].details || []).length, 'matchs joués sans leurs actions (essais, bonus)');
  return `${evs.length} matchs dans le mois`;
});

// 3. ESPN : centre de match (un match par sport) et actus JSON
// un sport sans match aujourd'hui (trêve, jour creux) prend un match de la journée en cours d'ESPN
await Promise.all(bySport.filter(L => !Object.values(sampleEvents).some(s => s.L.sport === L.sport)).map(async L => {
  for (const B of TEAM.filter(x => x.sport === L.sport)) {
    try { const ev = (JSON.parse((await get(espn(B.sport, B.lg, 'scoreboard'))).text).events || [])[0]; if (ev) { sampleEvents[B.k] = { L: B, id: ev.id }; return; } } catch (e) {}
  }
}));
// la première compétition du catalogue qui a un match : toujours la même d'un jour à l'autre quand c'est possible
await Promise.all(bySport.map(L => TEAM.filter(x => x.sport === L.sport).map(x => sampleEvents[x.k]).find(Boolean)).filter(Boolean).map(s => check('ESPN', `Centre de match ${s.L.k.toUpperCase()}`, async () => {
  const r = await get(espn(s.L.sport, s.L.lg, `summary?event=${s.id}`));
  need(r.status === 200, 'statut ' + r.status); need(r.acao, 'plus d\'autorisation CORS');
  const j = json(r); need(j.header && j.header.competitions, 'en-tête du match absent');
  need(j.boxscore, 'statistiques (boxscore) absentes');
})));
await check('ESPN', 'Actus JSON (NBA)', async () => {
  const r = await get(espn('basketball', 'nba', 'news?limit=25'));
  need(r.status === 200, 'statut ' + r.status); need(r.acao, 'plus d\'autorisation CORS');
  const j = json(r); need(Array.isArray(j.articles) && j.articles.length && j.articles[0].headline, 'aucun article');
  return j.articles.length + ' articles';
});

// 4. Worker Cloudflare en production
await check('Worker', 'Liste des clubs ESPN (Premier League)', async () => {
  const r = await get(WORKER + '/?url=' + encodeURIComponent(espn('soccer', 'eng.1', 'teams?limit=200')));
  need(r.status === 200, 'statut ' + r.status); need(r.acao === ORIGIN, 'autorisation CORS absente');
  const t = json(r).sports?.[0]?.leagues?.[0]?.teams || []; need(t.length >= 20 && t[0].team.color, 'liste incomplète ou sans couleurs');
  return t.length + ' clubs';
});
await check('Worker', 'Refuse un site hors liste', async () => { const r = await get(WORKER + '/?url=' + encodeURIComponent('https://example.com/')); need(r.status === 403, 'statut ' + r.status + ' au lieu de 403'); });
await check('Worker', 'Refuse une autre origine', async () => { const r = await get(WORKER + '/?url=' + encodeURIComponent('https://www.espn.com/'), { origin: 'https://evil.example' }); need(r.status === 403, 'statut ' + r.status + ' au lieu de 403'); });

// 5. Flux RSS, à travers le Worker comme dans l'app
await Promise.all(SOURCES.map(s => check('Actus', s.name, async () => {
  const r = await get(WORKER + '/?url=' + encodeURIComponent(s.url));
  need(r.status === 200, 'statut ' + r.status);
  const n = (r.text.match(/<item[\s>]/g) || r.text.match(/<entry[\s>]/g) || []).length;
  need(/<rss|<feed|<rdf/i.test(r.text.slice(0, 2000)), 'ce n\'est plus un flux RSS ou Atom');
  need(n > 0, 'flux vide');
  return n + ' actus';
})));

// 6. L'app en ligne
await check('App', 'Page en ligne et Worker branché', async () => { const r = await get(APP, { origin: '' }); need(r.status === 200, 'statut ' + r.status); need(r.text.includes(`const OWN_PROXY = '${OWN}'`), 'la version en ligne n\'est pas celle du dépôt'); });
// avec une empreinte fausse, le navigateur refuse les scripts de l'app : elle ne démarrerait pas
await check('App', 'Politique de sécurité en ligne', async () => { const r = await get(APP, { origin: '' }); const p = policy(r.text); need(p && p['script-src'], 'politique absente'); const h = hashes(r.text); need(h.length > 0 && h.every(x => p['script-src'].includes(x)), 'une empreinte ne correspond plus au script : l\'app ne démarre pas'); return h.length + ' scripts reconnus'; });
await Promise.all(['sw.js', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png'].map(f =>
  check('App', f, async () => { const r = await get(APP + f, { origin: '' }); need(r.status === 200, 'statut ' + r.status); })));

// 7. Scripts du lecteur : jsdelivr sert toujours les fichiers dont l'app connaît l'empreinte (sinon le lecteur n'affiche que le résumé)
await Promise.all(LIBS.map(l => check('Lecteur', l.url.split('/npm/')[1], async () => {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 20000);
  try {
    const r = await fetch(l.url, { headers: { 'User-Agent': UA, Origin: ORIGIN }, signal: c.signal });
    need(r.status === 200, 'statut ' + r.status);
    need(r.headers.get('access-control-allow-origin'), 'plus d\'autorisation CORS : le contrôle d\'intégrité refuserait le script');
    const sri = 'sha384-' + createHash('sha384').update(Buffer.from(await r.arrayBuffer())).digest('base64');
    need(sri === l.sri, 'fichier différent de celui qui a été vérifié (empreinte ' + sri + ')');
  } finally { clearTimeout(t); }
})));

/* ---- rapport ---- */
const order = ['ESPN', 'Worker', 'Actus', 'Lecteur', 'App'];
results.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.name.localeCompare(b.name, 'fr'));
const bad = results.filter(r => !r.ok);
for (const r of results) console.log(`${r.ok ? 'OK    ' : 'ÉCHEC '}${r.group} · ${r.name}${r.note ? ' : ' + r.note : ''}`);
const md = [`## Veille FanSight du ${new Date().toISOString().slice(0, 10)}`, '',
  bad.length ? `**${bad.length} vérification(s) en échec** sur ${results.length}.` : `Tout répond normalement (${results.length} vérifications).`, '',
  ...(bad.length ? ['### Ce qui a changé', '', '| Service | Vérification | Détail |', '|---|---|---|', ...bad.map(r => `| ${r.group} | ${r.name} | ${r.note.replace(/\|/g, '/')} |`), ''] : []),
  '<details><summary>Toutes les vérifications</summary>', '', '| | Service | Vérification | Détail |', '|---|---|---|---|',
  ...results.map(r => `| ${r.ok ? 'OK' : 'Échec'} | ${r.group} | ${r.name} | ${r.note.replace(/\|/g, '/')} |`), '', '</details>', ''].join('\n');
writeFileSync(join(ROOT, 'tests', 'veille.md'), md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
console.log(bad.length ? `\n${bad.length} vérification(s) en échec.` : '\nTout répond normalement.');
process.exit(bad.length ? 1 : 0);
