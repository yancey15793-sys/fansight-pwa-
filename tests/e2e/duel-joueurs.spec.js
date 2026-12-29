import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// N° 6 de la liste du 29 décembre 2026 au soir : « Quand ils se sont affrontés » (fonctions `pj…`), dans le comparateur de joueurs.
// Heure figée : 17 décembre 2026. Fiches, carnets de matchs, parcours, calendriers et feuilles sont servis par ce fichier, dans la
// forme exacte d'ESPN (relevée le 29 décembre 2026) ; les joueurs et leurs matchs sont inventés.
const box = page => page.locator('#page section[aria-labelledby="dupj"]');
const A = '3001', B = '3002'; // Curtis (Knicks, 18) et Albin (Celtics, 2) ; en football, à Liverpool (364) et à Man Utd (360)
const NM = ['minutes', 'fieldGoalsMade-fieldGoalsAttempted', 'totalRebounds', 'assists', 'points'];
const tm = (id, x = {}) => ({ id, displayName: 'Club ' + id, abbreviation: 'C' + id, logo: `https://a.espncdn.com/i/teamlogos/nba/500/${id}.png`, ...x });
// un match du carnet : [match, jour, à domicile ?, mon club, l'autre, mon score, le sien, [points, rebonds, passes], { note, partie, étoile }]
const log = (cur, years, rows, names = NM) => { const by = {}; const events = {}; rows.forEach(([id, d, h, me, op, s, t, v, x = {}]) => { (by[x.part || 'Regular Season'] ||= []).push({ eventId: id, stats: names === NM ? ['30', '1-2', String(v[1]), String(v[2]), String(v[0])] : v.map(String) });
  events[id] = { id, atVs: h ? 'vs' : '@', gameDate: d + 'T00:30:00.000+00:00', score: `${Math.max(s, t)}-${Math.min(s, t)}${x.ot ? ' ' + x.ot : ''}`, homeTeamId: h ? me : op, awayTeamId: h ? op : me, homeTeamScore: String(h ? s : t), awayTeamScore: String(h ? t : s), gameResult: s > t ? 'W' : 'L', eventNote: x.note, team: tm(me, { isAllStar: !!x.star }), opponent: tm(op) }; });
  return { filters: [{ name: 'league', value: 'nba', options: [{ value: 'nba' }] }, { name: 'season', value: String(cur), options: years.map(y => ({ value: String(y) })) }], names, labels: names, events, seasonTypes: Object.entries(by).map(([k, l]) => ({ displayName: '2026-27 ' + k, categories: [{ type: 'event', events: l }, { type: 'total', events: [] }] })) }; };
async function serve(page, logs, lk = 'nba', team = ['18', '2']) {
  const seen = []; const ath = { [A]: 'Tom Curtis', [B]: 'Hugo Albin' };
  await page.route(/\/athletes\/300[12](\?|$|\/)/, r => { const u = new URL(r.request().url()), id = /athletes\/(\d+)/.exec(u.pathname)[1], i = id === A ? 0 : 1; if (/gamelog/.test(u.pathname)) { const y = u.searchParams.get('season') || ''; seen.push(id + ':' + y); const j = logs[i][y || 'cur']; return j ? r.fulfill({ json: j }) : r.fulfill({ status: 500, json: {} }); }
    if (/bio/.test(u.pathname)) { seen.push('bio'); return r.fulfill({ json: logs[i] }); } if (/overview/.test(u.pathname)) return r.fulfill({ json: {} });
    return r.fulfill({ json: { athlete: { id, displayName: ath[id], team: { id: team[i], displayName: 'Club ' + team[i] }, position: { abbreviation: lk === 'nba' ? 'G' : 'F' }, age: 27, statsSummary: { displayName: '2026-27 Regular Season Stats', statistics: lk === 'nba' ? [{ name: 'avgPoints', displayValue: '20.1' }] : [] } } } }); });
  return seen;
}
const start = async (page, store = {}, ls) => { await boot(page, { store: { onboarded: true, spo0: 1, spoiler: {}, fav: FAVS, ...store }, ls }); await homeReady(page); };
const duel = (page, lk, a = A, b = B) => page.evaluate(([lk, a, b]) => pgPush({ kind: 'duel', w: 'p', la: lk, a, lb: lk, b, tab: 'res', qz: null }), [lk, a, b]);
const nums = page => box(page).locator('.duhn').evaluateAll(l => l.map(x => x.innerText.replace(/\s+/g, ' ')));
const rows = page => box(page).locator('.dur').evaluateAll(l => l.map(x => [x.querySelector('.dulab').textContent.trim(), ...[...x.querySelectorAll('.duv b')].map(v => v.textContent)]));
const list = page => box(page).locator('.dum').evaluateAll(l => l.map(x => [x.querySelector('small').textContent, x.querySelector('.dums').textContent, ...[...x.querySelectorAll('.pjl')].map(v => v.textContent.replace(/\u00a0/g, ' '))]));

// cette saison (2026-27), la précédente (playoffs, prolongation), une autre plus ancienne ; des coéquipiers, une étoile, un match d'un seul
const Y = [2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020];
const NBA = [{
  cur: log(2027, Y, [['901', '2026-11-20', 1, '18', '2', 110, 100, [30, 5, 5]], ['902', '2026-12-01', 1, '18', '5', 90, 95, [12, 1, 1]], ['903', '2026-10-05', 0, '18', '2', 80, 99, [9, 9, 9], { part: 'Preseason' }]]),
  2026: log(2026, Y, [['911', '2026-05-02', 0, '18', '2', 99, 101, [20, 10, 1], { part: 'Postseason', ot: '2OT' }], ['912', '2026-02-16', 1, '31', '32', 150, 140, [40, 2, 2], { star: 1, note: 'NBA All-Star Game' }], ['913', '2026-01-10', 1, '18', '2', 120, 90, [10, 6, 0]]]),
  2025: log(2025, Y, [['921', '2024-12-10', 1, '7', '8', 100, 90, [22, 2, 2]]]), 2024: log(2024, Y, []), 2023: log(2023, Y, []), 2022: log(2022, Y, []), 2021: log(2021, Y, [['961', '2021-01-10', 1, '18', '2', 88, 99, [2, 3, 4]]]), 2020: log(2020, Y, []) }, {
  cur: log(2027, Y, [['901', '2026-11-20', 0, '2', '18', 100, 110, [25, 5, 8]], ['903', '2026-10-05', 1, '2', '18', 99, 80, [9, 9, 9], { part: 'Preseason' }]]),
  2026: log(2026, Y, [['911', '2026-05-02', 1, '2', '18', 101, 99, [31, 3, 3], { part: 'Postseason', ot: '2OT' }], ['912', '2026-02-16', 0, '32', '31', 140, 150, [11, 2, 2], { star: 1, note: 'NBA All-Star Game' }], ['913', '2026-01-10', 0, '2', '18', 90, 120, [16, 4, 4]]]),
  2025: log(2025, Y, [['921', '2024-12-10', 1, '7', '8', 100, 90, [14, 2, 2]]]), 2024: log(2024, Y, []), 2023: log(2023, Y, []), 2022: log(2022, Y, []), 2021: log(2021, Y, [['961', '2021-01-10', 0, '2', '18', 99, 88, [3, 3, 3]]]), 2020: log(2020, Y, []) }];

test('NBA : le bilan, les moyennes et les matchs ; coéquipiers, présaison et All-Star Game écartés', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); const seen = await serve(page, NBA); await start(page); await duel(page, 'nba'); await expect(box(page).locator('h2')).toHaveText('Quand ils se sont affrontés', { timeout: 15000 });
  await expect(box(page).locator('.bxsub')).toHaveText('3 matchs l’un contre l’autre depuis 2021‑22, dont 1 en playoffs', { timeout: 15000 }); expect(await nums(page)).toEqual(['2 victoires de Curtis', '1 victoire d’Albin']);
  expect(await rows(page)).toEqual([['Points par match', '20,0', '24,0'], ['Rebonds par match', '7,0', '4,0'], ['Passes décisives par match', '2,0', '5,0']]);
  expect(await list(page)).toEqual([['19 nov. 2026', '110 – 100', '30 pts · 5 reb · 5 pd', '25 pts · 5 reb · 8 pd'], ['1 mai 2026 · Playoffs · prolongation', '99 – 101', '20 pts · 10 reb · 1 pd', '31 pts · 3 reb · 3 pd'], ['9 janv. 2026', '120 – 90', '10 pts · 6 reb · 0 pd', '16 pts · 4 reb · 4 pd']]);
  await expect(box(page).locator('.zlnote')).toHaveText('D’après les carnets de matchs d’ESPN, playoffs compris, présaison et All‑Star Game écartés : seulement les matchs que tous les deux ont joués.');
  // après « La saison », avant la fiche ; les six dernières saisons seulement, chacune une fois par joueur
  const h = await page.locator('#page .dubx h2').allTextContents(); expect(h).toEqual(['La saison', 'Quand ils se sont affrontés', 'Fiche']); expect(seen.length).toBe(12); expect(seen).not.toContain(A + ':2021');
  // les deux saisons d'avant, sur demande
  await expect(box(page).locator('.dugo')).toContainText('Lire aussi leurs 2 saisons d’avant'); await expect(box(page).locator('.dugo small')).toHaveText('Environ 100 Ko, une seule fois'); await box(page).locator('.dugo').click();
  await expect(box(page).locator('.bxsub')).toHaveText('4 matchs l’un contre l’autre depuis 2019‑20, dont 1 en playoffs'); await expect(box(page).locator('.dugo')).toHaveCount(0); expect(seen.length).toBe(16); expect(await nums(page)).toEqual(['2 victoires de Curtis', '2 victoires d’Albin']);
  // les côtés inversés : tout suit ; rien n'est relu
  await page.locator('#page [data-act="du-sw"]').click(); await expect.poll(() => nums(page)).toEqual(['2 victoires d’Albin', '2 victoires de Curtis']); expect((await rows(page))[2]).toEqual(['Passes décisives par match', '4,5', '2,5']); expect((await list(page))[0]).toEqual(['19 nov. 2026', '100 – 110', '25 pts · 5 reb · 8 pd', '30 pts · 5 reb · 5 pd']); expect(seen.length).toBe(16);
  // un match s'ouvre, avec les bonnes équipes
  await box(page).locator('.dum').first().click(); await expect(page.locator('#match')).toHaveClass(/\bon\b/); expect(await page.evaluate(() => { const g = findGame('901'); return [g.lk, g.home.id, g.home.score, g.away.score, g.state]; })).toEqual(['nba', '18', '110', '100', 'post']); expect(errs).toEqual([]);
});

test('gardé sur l’appareil : seule la saison en cours est relue ; un stockage abîmé est écarté', async ({ page }) => {
  const seen = await serve(page, NBA); await start(page); await duel(page, 'nba'); await expect(box(page).locator('.dum')).toHaveCount(3, { timeout: 15000 });
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.duels'))); expect(Object.keys(s)).toEqual(['basketball:3001:3002']); expect(s['basketball:3001:3002'].ys.sort()).toEqual([2022, 2023, 2024, 2025, 2026]); expect(s['basketball:3001:3002'].l.map(r => r[0])).toEqual(['911', '913']);
  seen.length = 0; await page.evaluate(() => { PJ.v = {}; PJ.m = null; renderPage(); }); await expect(box(page).locator('.dum')).toHaveCount(3, { timeout: 15000 }); expect(seen.sort()).toEqual([A + ':', B + ':']);
  const r = s['basketball:3001:3002'], bad = await page.evaluate(r => { localStorage.setItem('sifflet.duels', JSON.stringify({ 'basketball:1:2': r, 'x:1:2': { ...r, l: [['<b>', ...r.l[0].slice(1)]] }, 'nba:1:3': { ...r, T: {} }, '../a': r, 'nba:4:5': { ...r, ys: ['a'] } })); PJ.m = null; return Object.keys(pjStore()); }, r); expect(bad).toEqual(['basketball:1:2']);
});

test('jamais affrontés, une saison illisible, ESPN muet, sans spoiler, le jeu', async ({ page }) => {
  const none = structuredClone(NBA); none[1] = Object.fromEntries(Object.entries(none[1]).map(([k, j]) => [k, { ...j, events: {}, seasonTypes: [] }])); await serve(page, none); await start(page); await duel(page, 'nba'); await expect(box(page).locator('.bxsub')).toHaveText('Ils ne se sont pas affrontés depuis 2021‑22.', { timeout: 15000 }); await expect(box(page).locator('.duh')).toHaveCount(0);
  const ko = structuredClone(NBA); delete ko[1][2026]; await serve(page, ko); await page.evaluate(() => { PJ.v = {}; PJ.m = null; localStorage.removeItem('sifflet.duels'); renderPage(); }); await expect(box(page).locator('.dum')).toHaveCount(1, { timeout: 15000 }); await expect(box(page)).toContainText('Des saisons n’ont pas pu être lues.');
  await serve(page, NBA); await box(page).locator('[data-act="pj-re"]').click(); await expect(box(page).locator('.dum')).toHaveCount(3, { timeout: 15000 }); await expect(box(page)).not.toContainText('n’ont pas pu');
  await serve(page, [{}, {}]); await page.evaluate(() => { PJ.v = {}; PJ.m = null; localStorage.removeItem('sifflet.duels'); renderPage(); }); await expect(box(page)).toContainText('ESPN n’a pas répondu.', { timeout: 15000 });
  await serve(page, NBA); await box(page).locator('[data-act="pj-re"]').click(); await expect(box(page).locator('.dum')).toHaveCount(3, { timeout: 15000 });
  await page.evaluate(() => { S.spoiler = { nba: true }; save(); renderPage(); }); await expect(box(page)).toHaveCount(0); await page.evaluate(() => { S.spoiler = {}; save(); renderPage(); }); await expect(box(page)).toHaveCount(1); await page.locator('#page [data-act="du-qz"]').click(); await expect(box(page)).toHaveCount(0);
});

/* ---------- football : les clubs de chacun, leurs calendriers, puis les feuilles de match ---------- */
const bio = o => ({ teamHistory: Object.entries(o).map(([id, seasons]) => ({ id, displayName: 'Club ' + id, seasons, logo: `https://a.espncdn.com/i/teamlogos/${+id > 9000 ? 'countries' : 'soccer'}/500/${id}.png` })) });
const ev = (id, date, slug, h, a, hs, as, x = {}) => ({ id, date: date + 'T15:00Z', league: { slug, name: 'Coupe inconnue' }, competitions: [{ id, date: date + 'T15:00Z', status: { type: { completed: !x.no, state: 'post' } }, competitors: [[h, 'home', hs], [a, 'away', as]].map(([t, homeAway, s]) => ({ homeAway, team: { id: t, displayName: t === '364' ? 'Liverpool' : 'Manchester United', shortDisplayName: t === '364' ? 'Liverpool' : 'Man United', abbreviation: 'X' + t }, score: { value: s, displayValue: String(s) }, ...(x.tab ? { shootoutScore: 3 } : {}) })) }] });
const pl = (id, starter, subbedIn) => ({ athlete: { id }, starter, subbedIn }), goal = (id, by, txt = 'Goal', x = {}) => ({ scoringPlay: true, type: { text: txt }, participants: [{ athlete: { id } }, ...(by ? [{ athlete: { id: by } }] : [])], ...x });
const sheet = (l, m, keyEvents) => ({ rosters: [{ team: { id: '364' }, roster: l }, { team: { id: '360' }, roster: m }], keyEvents });
const SOC = { 2026: [ev('8001', '2026-10-04', 'eng.1', '364', '360', 3, 1), ev('8002', '2026-08-01', 'club.friendly', '364', '360', 5, 0), ev('8003', '2026-11-04', 'eng.1', '364', '359', 1, 1)], 2025: [ev('8011', '2026-02-10', 'eng.fa', '360', '364', 2, 2, { tab: 1 }), ev('8012', '2025-11-10', 'eng.1', '360', '364', 1, 0), ev('8013', '2025-09-10', 'xxx.cup', '364', '360', 0, 2), ev('8014', '2025-08-20', 'eng.1', '364', '360', 1, 0)] };
const SHEET = { 8001: sheet([pl(A, true)], [pl(B, false, true)], [goal(A, '1'), goal(A, null, 'Penalty - Scored'), goal('5', A), goal(B, null)]), 8011: sheet([pl(A, true)], [pl(B, true)], [goal(B, null, 'Own Goal'), goal('7', B), goal(A, null, 'Penalty - Scored', { shootout: true })]),
  8012: sheet([pl(A, false, false)], [pl(B, true)], [goal(B)]), 8013: sheet([pl(A, true)], [pl(B, true)], [goal(B), goal('7', B)]), 8014: { rosters: [], keyEvents: [] } }; // 8012 : l'un reste sur le banc ; 8014 : pas de feuille
async function soccer(page) {
  const lus = []; await serve(page, [bio({ 364: '2024-CURRENT', 86: '2022-2024', 9001: '2020-2026' }), bio({ 360: '2025-CURRENT', 111: '2019-2025', 9002: '2020-2026' })], 'pl', ['364', '360']);
  await page.route(/soccer\/all\/teams\/\d+\/schedule/, r => { const u = new URL(r.request().url()), y = +u.searchParams.get('season') || 2026, t = /teams\/(\d+)/.exec(u.pathname)[1]; lus.push(t + ':' + (u.searchParams.get('season') || '')); r.fulfill({ json: { requestedSeason: { year: y }, events: ['364', '360'].includes(t) ? SOC[y] || [] : [] } }); });
  await page.route(/\/summary\?event=80\d\d/, r => { const i = /event=(\d+)/.exec(r.request().url())[1]; lus.push('f' + i); r.fulfill({ json: SHEET[i] }); }); return lus;
}

test('football : deux clubs, toutes compétitions, buts et passes lus dans les actions ; seulement les matchs que les deux ont joués', async ({ page }) => {
  const lus = await soccer(page); await start(page); await duel(page, 'pl'); await expect(box(page).locator('.bxsub')).toHaveText('3 matchs l’un contre l’autre depuis 2022‑23', { timeout: 15000 }); expect(await nums(page)).toEqual(['1 victoire de Curtis', '1 nul', '1 victoire d’Albin']);
  expect(await rows(page)).toEqual([['Buts', '2', '2'], ['Passes décisives', '1', '2']]); // ni le but contre son camp, ni les tirs au but
  expect(await list(page)).toEqual([['4 oct. 2026 · Premier League', '3 – 1', '2 buts · 1 passe', '1 but'], ['10 févr. 2026 · FA Cup · tirs au but', '2 – 2', '0 but', '1 passe'], ['10 sept. 2025 · Coupe inconnue', '0 – 2', '0 but', '1 but · 1 passe']]);
  await expect(box(page).locator('.zlnote')).toHaveText('D’après les feuilles de match d’ESPN, en club, toutes compétitions, matchs amicaux écartés : seulement les matchs que tous les deux ont joués. 1 feuille de match manque chez ESPN.');
  expect(lus.filter(x => x[0] === 'f').sort()).toEqual(['f8001', 'f8011', 'f8012', 'f8013', 'f8014']); expect(lus.some(x => /^900/.test(x))).toBe(false); // ni l'amical, ni l'autre adversaire, ni les sélections
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : rien de coupé ni de débordant`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 }); await serve(page, NBA); await start(page, { theme }); await duel(page, 'nba'); const b = box(page); await expect(b.locator('.dum')).toHaveCount(3, { timeout: 15000 }); await b.scrollIntoViewIfNeeded(); await page.waitForTimeout(900);
  expect(await b.evaluate(b => [document.documentElement.scrollWidth <= innerWidth, [...b.querySelectorAll('*')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline' && !x.closest('svg')).map(x => x.className + ' ' + x.textContent.slice(0, 40))])).toEqual([true, []]);
});
