import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// N° 5 de la liste du 29 décembre 2026 au soir : « Les retrouvailles » (fonctions `rt…`, `amRetro`), dans l'avant-match : les joueurs
// qui retrouvent un ancien club. Heure figée : 17 décembre 2026, 18:18 en Guadeloupe. Effectifs, parcours et statistiques sont servis
// par ce fichier, dans la forme exacte d'ESPN (relevée le 29 décembre 2026).
const NBA = '401910135'; // Wizards (27) - Knicks (18), demain
const BUN = '401884700'; // Bayern (132) - Brême (134 ou autre, lu dans l'app), demain
// depuis la page rangée (30 décembre 2026) : une ligne de « À savoir », avec le nombre et les noms ; le détail au toucher
const box = page => page.locator('#match .mdkn .mdl', { has: page.locator('.srh[data-k$=":rt"]') });
const see = async page => { const h = box(page).locator('.srh').first(); await expect(h).toBeVisible({ timeout: 15000 }); if (await h.getAttribute('aria-expanded') === 'false') await h.click(); await expect(h).toHaveAttribute('aria-expanded', 'true'); };
const ath = (id, name, pos) => ({ id: String(id), displayName: name, position: { abbreviation: pos }, headshot: { href: `https://a.espncdn.com/i/headshots/nba/players/full/${id}.png` } });
// parcours : { club: 'saisons' }, comme ESPN les écrit
const bio = h => ({ teamHistory: Object.entries(h).map(([id, seasons]) => ({ id, displayName: 'Club ' + id, seasons })) });
const nbaStats = rows => ({ categories: [
  { name: 'averages', labels: ['GP', 'GS', 'MIN', 'PTS'], statistics: rows.map(([y, t, gp, pts]) => ({ season: { year: y }, teamId: t, stats: [String(gp), '0', '20.0', String(pts)] })) },
  { name: 'totals', labels: ['FG', 'PTS'], statistics: rows.map(([y, t]) => ({ season: { year: y }, teamId: t, stats: ['1-2', '999'] })) }] });
async function serve(page, { rosters, bios, stats = {}, summary = {}, sched }) {
  const n = { roster: 0, bio: 0, stats: 0 };
  await page.route(/\/summary\?/, r => r.fulfill({ json: { header: { season: { type: 2 } }, ...summary } }));
  await page.route(/\/teams\/\d+\/roster/, r => { n.roster++; const id = /teams\/(\d+)/.exec(r.request().url())[1]; return rosters[id] ? r.fulfill({ json: rosters[id] }) : r.fulfill({ status: 500, json: {} }); });
  await page.route(/\/athletes\/\d+\/bio/, r => { n.bio++; const id = /athletes\/(\d+)/.exec(r.request().url())[1]; return bios[id] ? r.fulfill({ json: bios[id] }) : r.fulfill({ status: 404, json: { code: 404 } }); });
  await page.route(/\/athletes\/\d+\/stats/, r => { n.stats++; const id = /athletes\/(\d+)/.exec(r.request().url())[1]; return stats[id] ? r.fulfill({ json: stats[id] }) : r.fulfill({ status: 404, json: { code: 404 } }); });
  if (sched) await page.route(/\/teams\/\d+\/schedule/, r => r.fulfill({ json: { events: /fixture=true|seasontype=3/.test(r.request().url()) ? [] : sched } }));
  return n;
}
const start = async (page, store = {}, ls) => { await boot(page, { store: { onboarded: true, spo0: 1, spoiler: {}, fav: FAVS, ...store }, ls }); await homeReady(page); };
const open = (page, id) => page.evaluate(id => openMatch(id), id);
const says = page => box(page).locator('.amin').evaluateAll(l => l.map(r => [...r.querySelectorAll('b,small')].map(x => x.textContent.replace(/[\u00a0]/g, ' ').replace(/\u2011/g, '-'))));
// un match joué entre deux clubs, comme dans le calendrier d'un club chez ESPN
const played = (id, date, h, a, hs, as) => ({ id, date, status: { type: { state: 'post', completed: true, name: 'STATUS_FINAL' } }, competitions: [{ id, date, status: { type: { state: 'post', completed: true, name: 'STATUS_FINAL' } }, competitors: [[h, 'home', hs], [a, 'away', as]].map(([t, homeAway, score]) => ({ id: t, homeAway, team: { id: t, displayName: 'Club ' + t, abbreviation: 'C' + t }, score: { value: score, displayValue: String(score) } })) }] });

const KNICKS = { rosters: {
  18: { athletes: [ath(1001, 'Alex Durand', 'G'), ath(1002, 'Marc Petit', 'C'), ath(1003, 'Sam Nouveau', 'F')] },
  27: { athletes: [ath(2001, 'Hugo Martin', 'F'), ath(2002, 'Léo Bernard', 'G')] } }, bios: {
  1001: bio({ 18: '2025*-CURRENT', 27: '2019*-2025*', 5: '2014-2019*' }), 1002: bio({ 18: '2024-CURRENT', 5: '2020-2024' }), 1003: bio({ 18: '2026-CURRENT', 27: '2024-2026' }),
  2001: bio({ 27: '2023-CURRENT', 18: '2022*-2023' }), 2002: bio({ 27: '2020-CURRENT' }) }, stats: {
  1001: nbaStats([[2020, '27', 40, 10], [2021, '27', 60, 20], [2020, '5', 30, 30], [2020, null, 70, 15]]), 1003: nbaStats([[2025, '27', 70, 1.2], [2026, '27', 1, 1.2]]), 2001: nbaStats([[2023, '18', 1, 6.4]]) } };

test('NBA : les joueurs des deux équipes, leurs saisons, leurs matchs et leurs points ; rien d’autre', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const inj = { injuries: [{ team: { id: '27' }, injuries: [{ status: 'Out', athlete: ath(2001, 'Hugo Martin', 'F'), details: { type: 'Knee', fantasyStatus: { abbreviation: 'OUT' } } }] }] };
  const n = await serve(page, { ...KNICKS, summary: inj, sched: [played('501', '2026-11-20T00:00Z', '18', '5', 110, 100)] }); await start(page); await open(page, NBA);
  await expect(box(page).locator('.srn')).toHaveText('3', { timeout: 15000 }); await expect(box(page).locator('.srt b')).toHaveText('joueurs retrouvent un ancien club');
  await expect(box(page).locator('.srt small')).toHaveText('Alex Durand, Sam Nouveau, Hugo Martin'); await expect(box(page).locator('.amin')).toHaveCount(0); await see(page);
  // l'équipe qui se déplace d'abord ; le plus de matchs d'abord ; la moyenne pèse chaque saison par ses matchs ; 1,2 reste au singulier
  await expect.poll(() => says(page)).toEqual([
    ['Alex Durand', 'Wizards de 2019-20 à 2024-25', '100 matchs, 16 points par match'],
    ['Sam Nouveau', 'Wizards de 2024-25 à 2025-26', '71 matchs, 1,2 point par match', 'Première rencontre depuis son départ'],
    ['Hugo Martin', 'Knicks en 2022-23', '1 match, 6,4 points par match']]);
  await expect(box(page).locator('.amfh')).toHaveText([/Knicks2$/, /Wizards1$/]); await expect(box(page).locator('.amst')).toHaveText(['OUT']); await expect(box(page).locator('.more')).toHaveCount(0);
  await expect(box(page).locator('.bxs')).toHaveText('Effectifs et parcours d’ESPN ; matchs de saison régulière avec ce club. Leur présence sur la feuille de match n’est pas assurée. OUT : absent, GTD : incertain.');
  // « À savoir » suit les blessures ; les statistiques ne sont lues que pour les trois joueurs concernés
  const h = await page.locator('#match .amb').evaluateAll(l => l.map(s => s.getAttribute('aria-labelledby'))); expect(h.indexOf('am-i')).toBeGreaterThan(-1); expect(h.indexOf('am-sr')).toBe(h.indexOf('am-i') + 1); expect(n).toEqual({ roster: 2, bio: 5, stats: 3 });
  // gardé sur l'appareil : le match rouvert ne relit rien
  await page.evaluate(() => { RT.m = null; renderMatch(); }); await expect(box(page).locator('.amin')).toHaveCount(3); expect(n.bio).toBe(5);
  await box(page).locator('.amin').first().click(); await expect.poll(() => page.evaluate(() => { const p = pgTop(); return p && [p.kind, p.lk, String(p.id)]; })).toEqual(['ath', 'nba', '1001']); expect(errs).toEqual([]);
});

test('« Première rencontre » : jamais si les deux clubs se sont déjà joués, ni sans les résultats du club', async ({ page }) => {
  await serve(page, { ...KNICKS, sched: [played('502', '2026-11-20T00:00Z', '27', '18', 90, 100)] }); await start(page); await open(page, NBA); await see(page); await expect(box(page).locator('.amin')).toHaveCount(3, { timeout: 15000 });
  await expect.poll(() => page.evaluate(() => wkSched('nba', '18').at > 0 && wkSched('nba', '18').gs.length)).toBe(1); await page.evaluate(() => renderMatch()); await expect(box(page).locator('.rt1')).toHaveCount(0);
  await page.evaluate(() => { wkSched('nba', '18').gs = []; renderMatch(); }); await expect(box(page).locator('.rt1')).toHaveCount(0);
});

test('football : pas de statistiques demandées, plus de six joueurs repliés, un effectif illisible masque la boîte', async ({ page }) => {
  await serve(page, { rosters: {}, bios: {} }); await start(page); const [h, a] = await page.evaluate(id => { const g = findGame(id); return [g.home.id, g.away.id]; }, BUN);
  const many = Array.from({ length: 7 }, (_, i) => 3001 + i); const n = await serve(page, { rosters: { [h]: { athletes: many.map(i => ath(i, 'Joueur ' + i, 'M')) }, [a]: { athletes: [ath(4001, 'Tim Weber', 'G')] } },
    bios: Object.fromEntries(many.map((i, k) => [i, bio({ [h]: '2025-CURRENT', [a]: k ? `20${10 + k}-20${12 + k}` : '2015-2016, 2016-2017, 2019-2020' })]).concat([[4001, bio({ [a]: '2026-CURRENT', [h]: '2020-2026' })]])) });
  await open(page, BUN); await expect(box(page).locator('.srn')).toHaveText('8', { timeout: 15000 }); await expect(box(page).locator('.srt b')).toHaveText('joueurs retrouvent un ancien club'); await expect(box(page).locator('.srt small')).toContainText(' et 6 autres'); await see(page); await expect(box(page).locator('.amin')).toHaveCount(4); expect(n.stats).toBe(0);
  await expect(box(page).locator('.more')).toHaveText('Voir les 8'); await box(page).locator('.more').click(); await expect(box(page).locator('.amin')).toHaveCount(8); await expect(box(page).locator('.more')).toHaveText('Réduire');
  const s = await says(page), t = await page.evaluate(id => { const g = findGame(id); return [g.home.short || g.home.name, g.away.short || g.away.name]; }, BUN);
  expect(s.find(x => x[0] === 'Joueur 3001')[1]).toBe(`${t[1]} de 2015-16 à 2016-17, puis en 2019-20`); expect(s.find(x => x[0] === 'Tim Weber')[1]).toBe(`${t[0]} de 2020-21 à 2025-26`); // deux périodes qui se suivent n'en font qu'une
  await expect(box(page).locator('.bxs')).toHaveText('Effectifs et parcours d’ESPN. Leur présence sur la feuille de match n’est pas assurée.');
  await page.evaluate(id => { RT.m = {}; localStorage.removeItem('sifflet.retro'); }, BUN); await page.route(/\/teams\/\d+\/roster/, r => r.fulfill({ status: 500, json: {} })); await page.evaluate(() => renderMatch()); await expect(box(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(id => RT.m[id].p, BUN)).toBe(0); expect(await page.evaluate(() => localStorage.getItem('sifflet.retro'))).toBeNull(); // un échec n'est pas gardé
});

test('un stockage abîmé est écarté, une réponse périmée aussi ; les sélections n’ont pas la boîte', async ({ page }) => {
  const ok = [0, '1', 'Ana', 'G', '', [[2020, 2021]], 3, 1.5, 0], T = 1797545880000; // 17 décembre 2026, 22:18 UTC
  await serve(page, { rosters: {}, bios: {} }); await start(page, {}, { 'sifflet.retro': { 1: { t: T - 1000, l: [ok] }, 2: { t: T - 13 * 3600000, l: [ok] }, 3: { t: T - 1000, l: [[0, '<b>', 'x', '', '', [[2020, 0]], 0, null, 0]] }, 4: { t: T - 1000, l: [[0, '1', 'x', '', '', [], 0, null, 0]] }, x: { t: T, l: [] }, 5: null } });
  expect(await page.evaluate(() => Object.keys(rtStore()))).toEqual(['1']);
  expect(await page.evaluate(() => { const t = (h, a) => ({ home: { id: h }, away: { id: a } }); return ['pl', 'nba', 'wc', 'amis', 'ucl', 'fac', 't14', 'ncaa'].map(lk => LEAGUES[lk] ? rtOk({ lk, ...t('1', '2') }) : lk).concat(rtOk({ lk: 'pl', ...t('1', '') })); })).toEqual([true, true, false, false, true, true, false, false, false]); // sélections, rugby et NCAA écartés, coupes de clubs gardées
  expect(await page.evaluate(() => [rtYr('mlb', rtSp('2021-2025*, 2026-CURRENT')), rtYr('nfl', rtSp('2022-2024, 2025-2026')), rtYr('pl', rtSp('2017-2018')), rtYr('wnba', rtSp('2015-2019, 2021-2022')), rtYr('nba', rtSp('2022*-2022')), rtYr('lib', rtSp('2024-2025'))].map(x => x.replace(/\u2011/g, '-'))))
    .toEqual(['depuis 2021', 'de 2022 à 2023, puis en 2025', 'en 2017-18', 'de 2015 à 2019, puis de 2021 à 2022', 'en 2022-23', 'de 2024 à 2025']);
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : rien de coupé ni de débordant`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 }); const K = structuredClone(KNICKS); K.rosters[18].athletes[0].displayName = 'Shai Gilgeous-Alexander-Wembanyama'; K.bios[1001].teamHistory[1].seasons = '2012-2013, 2015*-2017, 2019*-2025*';
  await serve(page, { ...K, summary: { injuries: [{ team: { id: '18' }, injuries: [{ status: 'Out', athlete: ath(1001, 'x', 'F'), details: { fantasyStatus: { abbreviation: 'GTD' } } }] }] } }); await start(page, { theme }); await open(page, NBA); const b = box(page); await see(page); await b.scrollIntoViewIfNeeded();
  expect(await b.evaluate(b => [document.documentElement.scrollWidth <= innerWidth, [...b.querySelectorAll('*')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline' && !x.closest('svg')).map(x => x.className + ' ' + x.textContent.slice(0, 40))])).toEqual([true, []]);
  await expect(b).toContainText('Shai Gilgeous-Alexander-Wembanyama');
});
