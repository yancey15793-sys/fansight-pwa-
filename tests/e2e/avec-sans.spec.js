import { test, expect, boot, homeReady, clubTab, method, FAVS } from '../support/fixtures.js';

// Idée E de la liste du 29 décembre 2026 : « Avec ou sans lui » dans l'onglet Carrière d'un joueur, Stats en football (fonctions `sl…`) : le bilan de son club selon
// qu'il a joué ou non. Hors football, les matchs joués viennent du « gamelog » d'ESPN ; en football, des compositions de chaque match.
// Calendriers, listes de matchs et compositions fabriqués ici, au format d'ESPN ; la fiche des joueurs vient des réponses enregistrées.
const box = page => page.locator('#page section[aria-labelledby="slb"]');
const DEN = { id: '7', n: 'Nuggets' }, LIV = { id: '364', n: 'Liverpool' };
const day = i => new Date(Date.UTC(2026, 9, 25 + i * 3, 19)).toISOString().replace('.000', '');
// res : pour chaque match, [score du club, score de l'adversaire] ; un match sur deux à l'extérieur
const evs = (T, res, slug, o = {}) => res.map(([x, y], i) => { const me = { homeAway: i % 2 ? 'away' : 'home', winner: x > y, team: { id: T.id, displayName: T.n, shortDisplayName: T.n, abbreviation: T.n.slice(0, 3).toUpperCase(), logos: [] }, score: { value: x, displayValue: String(x) } };
  const op = { homeAway: i % 2 ? 'home' : 'away', winner: y > x, team: { id: String(o.op || 20), displayName: 'Rivaux', shortDisplayName: 'Rivaux', abbreviation: 'RIV', logos: [] }, score: { value: y, displayValue: String(y) } };
  return { id: String(9001 + i), date: day(i), name: 'x', ...(slug ? { league: { slug } } : {}), season: { year: 2027 }, competitions: [{ id: String(9001 + i), date: day(i), status: { type: { name: o.nm && o.nm[i] || 'STATUS_FINAL', state: 'post', completed: true } }, competitors: i % 2 ? [op, me] : [me, op] }] }; });
const nba = (page, res, joue, o = {}) => Promise.all([page.route(/basketball\/nba\/teams\/7\/schedule/, r => r.fulfill({ json: { events: /seasontype=3/.test(r.request().url()) ? [] : evs(DEN, res, '', o) } })),
  page.route(/athletes\/3112335\/gamelog/, r => r.fulfill(o.ko ? { status: 500, body: '' } : { json: { labels: [], names: [], events: Object.fromEntries(joue.map(([i, t, d]) => [String(9001 + i), { id: String(9001 + i), gameDate: d || day(i), team: { id: t || '7', abbreviation: 'DEN' }, opponent: { id: '20', abbreviation: 'RIV' } }])), seasonTypes: [] } }))]);
const ouvre = async (page, lk, id) => { await page.evaluate(([lk, id]) => openAth(lk, id), [lk, id]); await expect(page.locator('#page section[aria-labelledby="plb"]')).toBeVisible({ timeout: 10000 }); await clubTab(page, 'car'); };
const JOK = '3112335', WIR = '303748';

test('basket : les deux bilans, les moyennes, les matchs manqués ; toucher un match l’ouvre', async ({ page }) => {
  // avec lui (0 à 4) : 4 victoires sur 5 ; sans lui (5 à 8) : 1 sur 4
  await nba(page, [[110, 100], [120, 100], [100, 90], [90, 100], [130, 110], [100, 101], [90, 110], [105, 100], [80, 120]], [[0], [1], [2], [3], [4], [500, '999', '2026-11-04T01:00Z']]); // le dernier : le match des étoiles, avec une autre équipe, n'est pas un transfert
  await boot(page); await homeReady(page); await ouvre(page, 'nba', JOK); const b = box(page);
  await expect(b.locator('h2')).toHaveText('Avec ou sans lui'); await expect(b.locator('.bxsub')).toHaveText('Denver Nuggets, cette saison');
  await expect(b.locator('.slc > div')).toHaveText([/^Avec lui80\s%de victoires5 matchs$/, /^Sans lui25\s%de victoires4 matchs$/]);
  await expect(b.locator('.slt tbody tr')).toHaveText(['Bilan (V‑D)4-11-3', 'Points marqués par match110,093,8', 'Points encaissés par match100,0107,8']);
  await expect(b.locator('.srfg')).toHaveCount(0); await b.locator('.srh').click(); const f = b.locator('.srfg .fc'); await expect(f).toHaveCount(4); await expect(f.first()).toHaveAttribute('data-id', '9009'); await expect(f.first()).toContainText('120-80'); await expect(f.nth(1)).toContainText('105-100');
  await method(b); await expect(b.locator('.bxs')).toHaveText('Calcul FanSight d’après ESPN. Un match compte « avec lui » dès qu’il entre en jeu, même peu de temps. Playoffs compris. L’écart ne vient pas que de lui : les adversaires et les lieux changent.');
  expect((await page.locator('#page .lbx h2').allTextContents())[0]).toBe('Avec ou sans lui'); // en tête de Carrière quand il n'a ni records ni caps
  await f.first().click(); await expect(page.locator('#match')).toBeVisible();
});

test('joueur échangé : seulement depuis son arrivée, et le match joué contre son futur club ne compte pas', async ({ page }) => {
  await nba(page, Array.from({ length: 12 }, (_, i) => [i < 6 ? 90 : 110, 100]), [[1, '30'], [4], [5], [6], [8], [10]]);
  await boot(page); await homeReady(page); await ouvre(page, 'nba', JOK); const b = box(page);
  await expect(b.locator('.bxsub')).toHaveText('Denver Nuggets, depuis son arrivée au club');
  await expect(b.locator('.slc em')).toHaveText(['5 matchs', '3 matchs']); await expect(b.locator('.slt tbody tr').first()).toHaveText('Bilan (V‑D)3-23-0');
});

test('pas assez de matchs d’un côté, liste refusée par ESPN, lanceur de baseball : pas de boîte', async ({ page }) => {
  await nba(page, Array.from({ length: 9 }, () => [110, 100]), [0, 1, 2, 3, 4, 5, 6].map(i => [i])); await boot(page); await homeReady(page); await ouvre(page, 'nba', JOK);
  await expect.poll(() => page.evaluate(id => !!PA[paK('nba', id)].gl && !!wkSched('nba', '7').at, JOK)).toBe(true); await expect(box(page)).toHaveCount(0);
  await page.evaluate(id => { const c = PA[paK('nba', id)]; c.gl = null; c.glErr = true; renderPage(); }, JOK); await expect(box(page)).toHaveCount(0);
  expect(await page.evaluate(() => slSplit({ lk: 'mlb', id: '1' }, { team: { id: '10' }, position: { abbreviation: 'SP' } }))).toBeNull();
  expect(await page.evaluate(() => slBox({ lk: 'wc', id: '1' }, { team: { id: '478' } }))).toBe('');
});

// football : `compo[i]` dit pour le match i si le joueur est titulaire (T), entré (E), sur le banc (B) ou absent (–)
const foot = async (page, res, compo, o = {}) => { const lus = []; await page.route(/soccer\/all\/teams\/364\/schedule/, r => r.fulfill({ json: { events: /fixture=true/.test(r.request().url()) ? [] : evs(LIV, res, 'eng.1', { op: 331, ...o }) } }));
  await page.route(/summary\?event=90\d\d/, r => { const u = r.request().url(), i = +/event=(\d+)/.exec(u)[1] - 9001; lus.push(i); const c = compo[i]; if (c === 'x') return r.fulfill({ json: { rosters: [] } });
    const j = (id, s, e) => ({ starter: s, subbedIn: e, athlete: { id: String(id), displayName: 'J' + id } }); const l = Array.from({ length: c === 'T' ? 10 : 11 }, (_, n) => j(500 + n, true, false)); if (c !== '-') l.push(j(WIR, c === 'T', c === 'E'));
    return r.fulfill({ json: { rosters: [{ team: { id: '331' }, roster: [] }, { team: { id: '364' }, roster: l }] } }); }); return lus; };

test('football : les compositions du club suivi, lues une seule fois ; le banc ne compte pas comme un match joué', async ({ page }) => {
  // absent, puis banc, titulaire ×3, entré, banc, absent, et un match sans composition lisible
  const lus = await foot(page, [[0, 1], [1, 1], [2, 0], [3, 0], [2, 1], [1, 1], [0, 2], [0, 0], [5, 0]], ['-', 'B', 'T', 'T', 'T', 'E', 'B', '-', 'x']);
  await boot(page); await homeReady(page); await ouvre(page, 'pl', WIR); const b = box(page);
  await expect(b.locator('.slc > div')).toHaveText([/^Avec lui75\s%de victoires4 matchs$/, /^Sans lui0\s%de victoires3 matchs$/], { timeout: 15000 });
  await expect(b.locator('.bxsub')).toHaveText('Liverpool, depuis sa première présence dans le groupe, toutes compétitions');
  await expect(b.locator('.slt tbody tr').first()).toHaveText('Bilan (V‑N‑D)3-1-00-2-1'); await method(b); await expect(b.locator('.bxs')).toContainText('1 match sans composition lisible n’est pas compté.'); await expect(b.locator('.bxs')).toContainText('dès qu’il entre en jeu, même peu de temps. Matchs amicaux écartés.');
  expect(lus.sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]); const st = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.compo'))); expect(Object.keys(st['soccer:364'])).toHaveLength(8); expect(st['soccer:364']['9002']).toMatch(/\|303748$/);
  // au retour, rien n'est relu, sauf le match qui n'avait pas de composition
  lus.length = 0; await page.reload(); await homeReady(page); await ouvre(page, 'pl', WIR); await expect(b.locator('.slc em')).toHaveText(['4 matchs', '3 matchs'], { timeout: 15000 }); expect(lus).toEqual([8]);
});

test('football, club non suivi : un bouton dit ce qu’il va lire ; une donnée abîmée est écartée', async ({ page }) => {
  const lus = await foot(page, Array.from({ length: 8 }, (_, i) => [i % 2, 0]), ['T', 'T', 'T', 'T', '-', '-', '-', '-']);
  await boot(page, { store: { onboarded: true, fav: ['L:nba', 'C:nyk'] }, ls: { 'sifflet.compo': { 'soccer:364': { 9001: '<b>', 9002: 5, x: '1|2' }, 'pas une clé': { 1: '1|2' }, 'soccer:9': 'abîmé' } } }); await homeReady(page); await ouvre(page, 'pl', WIR); const b = box(page);
  await expect(b.locator('.bxs')).toHaveText('Pour comparer, FanSight doit lire 8 compositions d’équipe (environ 0,3 Mo), une seule fois pour tout l’effectif.', { timeout: 15000 }); expect(lus).toEqual([]);
  await b.locator('.slgo').click(); await expect(b.locator('.slc em')).toHaveText(['4 matchs', '4 matchs'], { timeout: 15000 }); expect(lus).toHaveLength(8);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('sifflet.compo'))))).toEqual(['soccer:364']);
});

test('mode sans spoiler : le bilan est masqué, « Révéler » le montre ; petit écran en clair : rien ne déborde', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 }); await nba(page, Array.from({ length: 10 }, (_, i) => [120 + i, 125]), [0, 1, 2, 3, 4].map(i => [i]));
  await boot(page, { store: { onboarded: true, fav: FAVS, theme: 'light', spoiler: { nba: true }, spo0: 1 } }); await homeReady(page); await ouvre(page, 'nba', JOK); const b = box(page);
  await expect(b).toContainText('Bilan masqué', { timeout: 15000 }); await expect(b.locator('.slc')).toHaveCount(0); await b.locator('[data-act="sr-rev"]').click(); await expect(b.locator('.slc > div')).toHaveCount(2); await b.locator('.srh').click();
  await expect.poll(() => b.evaluate(el => [document.documentElement.scrollWidth > innerWidth, [...el.querySelectorAll('.slc *, .slt th, .slt td, .srt b, .bxs, .srfg .rs')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map(x => x.textContent)])).toEqual([false, []]);
});
