/* Le rugby figé (n° 11 de la liste du 29 décembre 2026) : la saison relevée chez ESPN le 29 décembre 2026, réduite aux champs que l'app lit
   (fixtures/rugby/app.json), remise ici dans la forme d'ESPN. L'horloge des tests de rugby est réglée à ce jour-là, 14 h en Guadeloupe. */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boot, homeReady } from './fixtures.js';
export const RU = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../fixtures/rugby/app.json'), 'utf8'));
const CORS = { 'access-control-allow-origin': '*' };
const team = ([id, displayName, abbreviation, color]) => ({ id, displayName, name: displayName, shortDisplayName: displayName, abbreviation, color });
export function ruEvent([id, date, tba, name, state, period, h, a, hs, as, [fullName, city, st], ds]) {
  const status = { clock: 0, displayClock: "1'", period, type: { name, state, completed: state === 'post' } }, w = +hs > +as ? 0 : +hs < +as ? 1 : -1;
  return { id, date, name: `${h[1]} vs ${a[1]}`, status, competitions: [{ id, date, timeValid: !tba, status, venue: { fullName, address: { city, state: st } },
    competitors: [[h, hs, 'home'], [a, as, 'away']].map(([t, score, homeAway], i) => ({ id: t[0], homeAway, winner: state === 'post' && w === i, score, team: team(t) })),
    details: ds.map(([k, t, s, who]) => ({ type: { id: k }, clock: { displayValue: t }, team: { id: s ? a[0] : h[0] }, athletesInvolved: who ? [{ id: '1', shortName: who, displayName: who }] : [] })) }] };
}
const all = lg => { const m = new Map(); Object.entries(RU.sb).filter(([k]) => k.split(':')[0] === lg).forEach(([, v]) => v.ev.forEach(e => m.set(e[0], e))); return [...m.values()]; };
// le résumé d'un match à venir : ESPN ne donne que l'en-tête
const vide = (lg, id) => { const e = all(lg).find(x => x[0] === id); if (!e) return null; const c = ruEvent(e).competitions[0]; return { header: { id, timeValid: c.timeValid, competitions: [{ ...c, details: undefined }] }, boxscore: { teams: [] }, gameInfo: { venue: c.venue }, rosters: [], lastFiveGames: [], headToHeadGames: [] }; };
/* les réponses d'ESPN ; o.edit(e) : change un match avant de le servir (il reçoit le match dans la forme d'ESPN) ; o.fail(url) : panne ; rend la liste des adresses demandées */
export async function ruRoutes(page, o = {}) {
  const seen = [];
  await page.route(/site\.api\.espn\.com\/apis\/(site\/)?v2\/sports\/rugby\//, r => {
    const u = r.request().url(); seen.push(u); const j = (json, status = 200) => r.fulfill({ status, headers: CORS, json });
    if (o.fail && o.fail(u)) return j({}, 500);
    const m = /rugby\/(\d+)\/([a-z]+)/.exec(u), q = new URL(u).searchParams, lg = m[1]; if (/\/teams\/\d+\/schedule/.test(u)) return j({}, 500); // comme ESPN
    if (m[2] === 'summary') { const id = q.get('event'), s = RU.sum[id] || vide(lg, id); return s ? j(o.sum ? o.sum(structuredClone(s)) : s) : j({}, 404); }
    if (m[2] === 'standings') { const s = RU.std[lg + (q.get('season') ? ':' + q.get('season') : '')]; return s ? j(s) : j({}, 404); }
    if (m[2] !== 'scoreboard') return j({ articles: [], sports: [{ leagues: [{ teams: [] }] }] });
    const d = q.get('dates'), S = RU.sb[lg]; if (/-/.test(d || '')) return j({}, 400); // comme ESPN
    const day = e => new Date(Date.parse(e[1]) - 4 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''); // les journées d'ESPN suivent l'heure de New York
    const es = !d ? S.ev : d.length === 6 ? (RU.sb[lg + ':' + d] || { ev: [] }).ev : all(lg).filter(e => day(e) === d);
    return j({ leagues: [{ season: { year: S.y }, calendar: S.cal }], events: es.map(e => { const x = ruEvent(e); return (o.edit && o.edit(x)) || x; }) });
  });
  return seen;
}
export async function ruBoot(page, x = {}, o = {}) {
  await page.clock.setFixedTime(new Date(o.at || RU.at)); const seen = await ruRoutes(page, o);
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['L:t14', 'L:tsn', 'L:pl'], comp: 'all', ...x }, ls: o.ls || {} }); await homeReady(page); return seen;
}
// suit une équipe de rugby comme le fait l'app
export const ruFollow = (page, l) => page.evaluate(l => { l.forEach(([lk, id]) => { const r = teamEntry(lk, ruTm({ id })); if (!TEAMS[r.key]) addXTeam(r.key, r.e); if (!S.clubs.includes(r.key)) S.clubs.push(r.key); if (!S.fav.includes('C:' + r.key)) S.fav.unshift('C:' + r.key); }); save(); renderHome(); }, l);
