import { test, expect, boot, homeReady, clubTab, FAVS } from '../support/fixtures.js';

// N° 7 de la liste du 29 décembre 2026 au soir : « Ses records » (fonctions `mq…`), dans l'onglet Carrière d'un joueur (Stats en football) et dans Pour toi.
// Heure figée : 17 décembre 2026, 18 h 18 en Guadeloupe. Fiche, aperçu et carnets sont servis par ce fichier, dans la forme exacte
// d'ESPN (relevée le 29 décembre 2026) ; le joueur et ses matchs sont inventés.
const box = page => page.locator('#page section[aria-labelledby="pamq"]');
const ID = '3001', NM = ['minutes', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'totalRebounds', 'assists', 'points'];
const tm = (id, x = {}) => ({ id, displayName: id === '2' ? 'Boston Celtics' : 'Club ' + id, abbreviation: 'C' + id, logo: `https://a.espncdn.com/i/teamlogos/nba/500/${id}.png`, ...x });
const day = (d, n) => new Date(Date.parse(d + 'T00:30:00Z') + n * 864e5).toISOString().slice(0, 10);
// un match : [numéro, jour (UTC), [points, rebonds, passes, trois points], { op, part, star, h }] ; `fill` : n matchs ordinaires, un jour sur deux
const fill = (n, d, base, v = [20, 4, 5, 1]) => Array.from({ length: n }, (_, i) => [String(base + i), day(d, i * 2), v]);
const log = (cur, years, rows, o = {}) => { const by = {}, events = {}; rows.forEach(([id, d, v, x = {}]) => { (by[x.part || 'Regular Season'] ||= []).push({ eventId: id, stats: o.names ? v.map(String) : ['30', v[3] + '-9', String(v[1]), String(v[2]), String(v[0])] }); const op = x.op || '5', h = x.h !== 0;
  events[id] = { id, atVs: h ? 'vs' : '@', gameDate: d + 'T00:30:00.000+00:00', score: '110-100', homeTeamId: h ? '18' : op, awayTeamId: h ? op : '18', homeTeamScore: h ? '110' : '100', awayTeamScore: h ? '100' : '110', gameResult: 'W', team: tm('18', { isAllStar: !!x.star }), opponent: tm(op) }; });
  return { filters: [{ name: 'league', value: o.lg || 'nba', options: [] }, { name: 'season', value: String(cur), options: years.map(y => ({ value: String(y) })) }], names: o.names || NM, events, seasonTypes: Object.entries(by).map(([k, l]) => ({ displayName: `${cur - 1}-${String(cur).slice(2)} ${k}`, categories: [{ type: 'event', events: l }, { type: 'total', events: [] }] })) }; };
async function serve(page, logs, ovLast) {
  const seen = []; await page.route(/\/athletes\/3001(\?|$|\/)/, r => { const u = new URL(r.request().url()); if (/gamelog/.test(u.pathname)) { const y = u.searchParams.get('season') || 'cur'; if (u.searchParams.has('fs-idx')) seen.push(y); return logs[y] ? r.fulfill({ json: logs[y] }) : r.fulfill({ status: 500, json: {} }); }
    if (/overview/.test(u.pathname)) { const e = ovLast && logs.cur.events[ovLast]; return r.fulfill({ json: e ? { gameLog: { statistics: [{ labels: ['PTS'], displayNames: ['Points'], events: [{ eventId: ovLast, stats: ['40'] }] }], events: { [ovLast]: e } } } : {} }); }
    return r.fulfill({ json: { athlete: { id: ID, displayName: 'Tom Curtis', team: { id: '18', displayName: 'New York Knicks' }, position: { abbreviation: 'G' }, age: 27 } } }); }); return seen;
}
const start = async (page, store = {}, ls) => { await boot(page, { store: { onboarded: true, spo0: 1, spoiler: {}, fav: FAVS, ...store }, ls }); await homeReady(page); };
const ouvre = async (page, lk = 'nba') => { await page.evaluate(([lk, id]) => openAth(lk, id), [lk, ID]); await clubTab(page, 'car'); };
const rows = page => box(page).locator('.mqr').evaluateAll(l => l.map(x => [x.querySelector('h3').textContent, ...[...x.querySelectorAll('.mqb')].map(c => [...c.querySelectorAll('b,em,small')].map(v => v.textContent.replace(/\u00a0/g, ' ')).join(' | '))]));

// cette saison : douze matchs ordinaires, une pointe à 38, puis le dernier (le 16 décembre au soir en Guadeloupe) à 40 ; un All-Star et une présaison à écarter
const CUR = x => [...fill(12, '2026-10-22', 7000), ['7100', '2026-11-20', [38, 4, 5, 1], { op: '2' }], ['7101', '2026-10-05', [70, 9, 9, 9], { part: 'Preseason' }], ['7102', '2026-11-30', [66, 9, 9, 9], { star: 1 }], ['7200', '2026-12-17', x || [40, 4, 5, 1], { op: '2', h: 0 }]];
const Y = [2027, 2026, 2025], logs = (x, old = 61) => ({ cur: log(2027, Y, CUR(x)), 2026: log(2026, Y, [...fill(20, '2025-10-22', 6000), ['6100', '2026-05-01', [47, 11, 15, 6], { part: 'Postseason', op: '2' }]]), 2025: log(2025, Y, [...fill(15, '2024-10-22', 5000), ['5100', '2025-03-30', [old, 11, 2, 0], { op: '2' }]]) });

test('la saison et la carrière, la marque de la saison battue, saison par saison', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); const seen = await serve(page, logs()); await start(page); await ouvre(page); await expect(box(page).locator('.mqh')).toHaveText('2026‑27Carrière', { timeout: 15000 }); await expect(box(page).locator('.mqr')).toHaveCount(4, { timeout: 15000 });
  expect(await rows(page)).toEqual([['Points', '40 | Celtics | 16 déc. 2026', '61 | Celtics | 29 mars 2025'], ['Rebonds', expect.stringMatching(/^4 \| .* · 14ᵉ fois$/), '11 | Celtics | 30 avr. 2026 · Playoffs · 2ᵉ fois'], ['Passes décisives', expect.stringMatching(/^5 /), '15 | Celtics | 30 avr. 2026 · Playoffs'], ['Paniers à trois points', expect.stringMatching(/^1 /), '6 | Celtics | 30 avr. 2026 · Playoffs']]);
  await expect(box(page).locator('.mqf')).toHaveText('Meilleure marque de la saison40 points hier, 38 jusque‑là'); await expect(box(page).locator('.zlnote')).toHaveText('D’après les carnets de matchs d’ESPN, playoffs compris, présaison et All‑Star Game écartés.');
  await box(page).locator('.more').click(); expect(await box(page).locator('.mqt tr').evaluateAll(l => l.map(r => [...r.children].map(c => c.textContent + (c.className === 'on' ? '*' : ''))))).toEqual([['Saison', 'Points', 'Rebonds', 'Passes décisives', 'Paniers à trois points'], ['2026‑27', '40', '4', '5', '1'], ['2025‑26', '47', '11*', '15*', '6*'], ['2024‑25', '61*', '11*', '5', '1']]);
  // gardé sur l'appareil : à la visite suivante, seule la saison en cours est relue
  expect(seen.sort()).toEqual(['2025', '2026', 'cur']); const s = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.marques'))['nba:3001']); expect([s.ys.sort(), s.n, s.v.points, s.f]).toEqual([[2025, 2026], 37, { 2025: 61, 2026: 47 }, ['7200', 'Sa meilleure marque de la saison : 40 points']]);
  await page.evaluate(() => { MQ.v = {}; MQ.m = null; renderPage(); }); await expect(box(page).locator('.mqr')).toHaveCount(4, { timeout: 15000 }); await expect.poll(() => seen.slice().sort()).toEqual(['2025', '2026', 'cur', 'cur']);
  // le match d'un record s'ouvre avec les bonnes équipes
  await box(page).locator('.mqb').nth(1).click(); await expect(page.locator('#match')).toHaveClass(/\bon\b/); expect(await page.evaluate(() => { const g = findGame('5100'); return [g.lk, g.home.id, g.home.score, g.away.name, g.past]; })).toEqual(['nba', '18', '110', 'Boston Celtics', 1]); expect(errs).toEqual([]);
});

test('le record en carrière battu ; masqué en mode sans spoiler ; dix matchs au moins', async ({ page }) => {
  await serve(page, logs([62, 4, 5, 1])); await start(page); await ouvre(page); await expect(box(page).locator('.mqf')).toHaveText('Record en carrière battu62 points hier, 61 jusque‑là', { timeout: 15000 }); expect((await rows(page))[0]).toEqual(['Points', '62 | Celtics | 16 déc. 2026', '62 | Celtics | 16 déc. 2026']);
  await page.evaluate(() => { S.spoiler = { nba: true }; save(); renderPage(); }); await expect(box(page).locator('.mqf')).toHaveCount(0); expect((await rows(page))[0]).toEqual(['Points', '38 | Celtics | 19 nov. 2026', '61 | Celtics | 29 mars 2025']); await expect(box(page)).toContainText('Un match récent est masqué, il n’est pas compté.');
  await box(page).locator('[data-act="pa-rev"]').click(); await expect(box(page).locator('.mqf')).toHaveCount(1);
  const few = logs([62, 4, 5, 1]); few.cur = log(2027, Y, CUR([62, 4, 5, 1]).slice(9)); await serve(page, few); await page.evaluate(() => { S.spoiler = {}; MQ.v = {}; renderPage(); }); await expect(box(page).locator('.mqr')).toHaveCount(4, { timeout: 15000 }); await expect(box(page).locator('.mqf')).toHaveCount(0);
});

test('une saison illisible, un débutant, ESPN muet, un stockage abîmé', async ({ page }) => {
  const ko = logs(); delete ko[2025]; await serve(page, ko); await start(page); await ouvre(page); await expect(box(page)).toContainText('Des saisons n’ont pas pu être lues : le record en carrière attend.', { timeout: 15000 }); expect((await rows(page))[0]).toEqual(['Points', '40 | Celtics | 16 déc. 2026', '–']);
  await serve(page, logs()); await box(page).locator('[data-act="mq-re"]').click(); await expect.poll(async () => (await rows(page))[0][2], { timeout: 15000 }).toBe('61 | Celtics | 29 mars 2025');
  const raz = () => page.evaluate(() => { MQ.v = {}; MQ.m = null; localStorage.removeItem('sifflet.marques'); renderPage(); });
  await serve(page, { cur: log(2027, [2027], CUR()) }); await raz(); await expect(box(page).locator('.bxsub')).toHaveText('Son meilleur match dans chaque domaine, pour sa première saison', { timeout: 15000 }); expect((await rows(page))[0]).toEqual(['Points', '40 | Celtics | 16 déc. 2026']); await expect(box(page).locator('.more')).toHaveCount(0);
  await serve(page, {}); await raz(); await expect(box(page)).toHaveCount(0);
  expect(await page.evaluate(() => { const r = ['1', 2, 1, 3, 4, 0, '5', 'a', 'b', '', '18'], ok = { t: 1, ys: [2025], n: 3, v: { points: { 2025: 9 } }, r: { points: [9, 1, r] } }; localStorage.setItem('sifflet.marques', JSON.stringify({ 'nba:1': ok, 'nba:2': { ...ok, n: 'x' }, 'nba:3': { ...ok, r: { points: [9, 1, ['<b>', ...r.slice(1)]] } }, '../x:4': ok, 'nba:5': { ...ok, ys: null } })); MQ.m = null; return Object.keys(mqStore()); })).toEqual(['nba:1']);
});

test('football : la compétition du carnet, sans record en carrière', async ({ page }) => {
  const N = ['totalGoals', 'goalAssists'], j = log(2026, [2026, 2025], [['8001', '2026-09-10', [3, 0]], ['8002', '2026-10-10', [1, 1]]], { names: N, lg: 'esp.1' }); const seen = await serve(page, { cur: j }); await start(page); await ouvre(page, 'pl'); await expect(box(page).locator('.bxsub')).toHaveText('Liga, 2026‑27', { timeout: 15000 });
  expect((await rows(page)).map(r => [r[0], r.length, r[1].slice(0, 2)])).toEqual([['Buts', 2, '3 ']]); await expect(box(page).locator('.zlnote')).toContainText('pas de record en carrière'); expect(seen).toEqual(['cur']); expect(await page.evaluate(() => findGame('8001').lk)).toBe('ll');
});

test('Pour toi : le signal sous le dernier match d’un joueur suivi, un seul carnet lu par match', async ({ page }) => {
  const K = 'xpabasketballn' + ID, suivi = { fav: ['C:liv', 'C:' + K, 'L:nba'], xteams: { [K]: { name: 'Tom Curtis', abbr: 'TC', short: 'Curtis', l: 'nba', espn: '', ath: ID, tm: '18', m: [], kw: ['Tom Curtis'], logo: '', col: '#1d428a', x: true, pa: 1 } } };
  const seen = await serve(page, logs(), '7200'); await start(page, suivi); const sig = page.locator('#v-home section[aria-labelledby="ptpa"] .mqs'); await expect(sig).toHaveText('Sa meilleure marque de la saison : 40 points', { timeout: 15000 }); await expect.poll(() => seen.length).toBe(3); // battue : la carrière est lue pour en juger
  await page.evaluate(() => { MQ.v = {}; MQ.m = null; renderHome(); }); await expect(sig).toHaveText('Sa meilleure marque de la saison : 40 points'); expect(seen.length).toBe(3); // gardé : rien n'est relu
  await page.evaluate(() => { S.spoiler = { nba: true }; save(); renderHome(); }); await expect(sig).toHaveCount(0);
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : rien de coupé ni de débordant`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 }); await serve(page, logs()); await start(page, { theme }); await ouvre(page); const b = box(page); await expect(b.locator('.mqr')).toHaveCount(4, { timeout: 15000 }); await expect(b.locator('.more')).toBeVisible({ timeout: 15000 }); await b.locator('.more').click(); await b.scrollIntoViewIfNeeded(); await page.waitForTimeout(900);
  expect(await b.evaluate(b => [document.documentElement.scrollWidth <= innerWidth, [...b.querySelectorAll('*')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline' && !x.closest('svg')).map(x => x.className + ' ' + x.textContent.slice(0, 40))])).toEqual([true, []]);
});
