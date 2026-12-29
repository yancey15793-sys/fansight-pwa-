import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Liste du 29 décembre 2026, n° 3 : « Quand ton club marque » (fonctions `bu…`), dans l'Aperçu d'un club de football.
// Les valeurs attendues viennent d'un calcul indépendant (Python) sur les réponses ESPN figées de la Premier League (166 matchs).
const box = page => page.locator('#page .bubx');
const txt = l => l.innerText().then(t => t.replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' '));
const open = async (page, lk, id, seed) => { await page.evaluate(([lk, id, seed]) => openTeam(lk, id, seed), [lk, id, seed]); };
// les mois de la Premier League, déjà figés sous une adresse aux paramètres dans l'autre ordre (`dates=…&limit=300`)
const NET = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'net'), IX = JSON.parse(fs.readFileSync(path.join(NET, 'index.json'), 'utf8'));
const month = m => { const f = IX[`https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?dates=${m}&limit=300`]; return f ? JSON.parse(fs.readFileSync(path.join(NET, f.f), 'utf8')) : { events: [] }; }; // juin et juillet : aucun match
const start = async (page, o = {}) => { await page.route(/eng\.1\/scoreboard\?limit=300&dates=\d{6}$/, r => r.fulfill({ json: month(r.request().url().slice(-6)) })); await boot(page, { store: { onboarded: true, spo0: 1, spoiler: o.spoiler || {}, fav: o.fav || FAVS }, ls: o.ls }); await homeReady(page); };
const bars = page => box(page).locator('.buq').evaluateAll(l => l.map(b => [b.querySelector('.up b').textContent || '0', b.querySelector('.dn b').textContent || '0', b.querySelector('small').textContent].join(' ')));
// une saison inventée : [domicile, extérieur, buts dom., buts ext., [[minute, additionnel, équipe, buteur, contre son camp]], phase]
const season = (page, lk, list) => page.evaluate(([lk, list]) => { const t0 = Date.UTC(2026, 7, 10); SVD[lk] = { p: null, at: now() + 1e12, gs: list.map((m, i) => ({ id: 'q' + i, t: t0 + i * 864e5, done: true, h: { id: m[0], s: m[2] }, a: { id: m[1], s: m[3] }, gl: m[4], sl: m[5] || 'saison' })) }; }, [lk, list]);

test('Liverpool : les six quarts d’heure, la phrase, les buteurs et les points repris', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); await start(page); await open(page, 'pl', '364');
  await expect(box(page).locator('.buc')).toBeVisible({ timeout: 20000 }); await expect(box(page).locator('h2')).toHaveText('Quand Liverpool marque');
  await expect(box(page).locator('.bxsub')).toHaveText('Premier League 2026-27 · 17 matchs');
  expect(await bars(page)).toEqual(['6 1 0-15', '2 4 16-30', '3 2 31-45', '4 3 46-60', '3 3 61-75', '6 4 76-90']);
  expect(await txt(box(page).locator('.ryln').first())).toBe('Liverpool se distingue dans le premier quart d’heure : 6 de ses 24 buts, 25 % contre 15 % en moyenne en Premier League.');
  // d'office son meilleur quart d'heure (le plus tardif à égalité) ; toucher le premier
  await expect(box(page).locator('.buq.on small')).toHaveText('76-90'); await box(page).locator('.buq').first().click();
  await expect(box(page).locator('.buq.on small')).toHaveText('0-15'); await expect(box(page).locator('.buq').first()).toHaveAttribute('aria-pressed', 'true');
  expect(await txt(box(page).locator('.bus'))).toMatch(/^Dans le premier quart d’heure.* 6 buts marqués \(.+\), 1 but encaissé\.$/);
  await expect(box(page).locator('.srn')).toHaveText(['6', '10']); await expect(box(page).locator('.srt b')).toHaveText(['fois mené au score', 'fois devant au score']);
  expect(await txt(box(page).locator('.srt small').nth(0))).toBe('1 victoire, 2 nuls et 3 défaites · 5 points repris'); expect(await txt(box(page).locator('.srt small').nth(1))).toBe('8 victoires et 2 nuls · 4 points perdus');
  await expect(box(page).locator('.srt em')).toHaveCount(0); // hors des trois premiers du championnat
  // la boîte vient juste après « Les séries en cours », ou après la forme
  const h = await page.locator('#page .lbx').evaluateAll(l => l.map(s => s.getAttribute('aria-labelledby'))); expect(h.indexOf('bub')).toBeGreaterThan(h.indexOf('ryb')); expect(h).toContain('tfm'); expect(h.indexOf('bub')).toBeGreaterThan(h.indexOf('tfm'));
  if (h.includes('tkp')) expect(h.indexOf('tkp')).toBeGreaterThan(h.indexOf('bub')); // et avant les joueurs clés
  await expect(box(page).locator('.bxs')).toContainText('Calcul FanSight d’après les buts datés par ESPN, en championnat. Le temps additionnel'); expect(errs).toEqual([]);
});

test('Mené au score : la ligne s’ouvre sur les matchs, avec le plus gros retard et la minute', async ({ page }) => {
  await start(page); await open(page, 'pl', '364'); await expect(box(page).locator('.buc')).toBeVisible({ timeout: 20000 });
  // le calendrier du club, limité ici à ses matchs du championnat lu, dans l'ordre inverse
  await page.evaluate(() => { const T = id => ({ id, name: 'Club ' + id, short: 'Club ' + id, abbr: 'C' + id, logo: '' });
    const gs = SVD.pl.gs.filter(g => g.done && (g.h.id === '364' || g.a.id === '364')).map(g => ({ id: g.id, lk: 'pl', sport: 'soccer', state: 'post', stName: 'STATUS_FULL_TIME', date: g.t, home: { ...T(g.h.id), score: String(g.h.s) }, away: { ...T(g.a.id), score: String(g.a.s) } }));
    window.srGames = () => ({ gs: gs.slice().reverse(), wait: false, fail: false, c: {} }); renderPage(); });
  await box(page).locator('.srh').first().click(); await expect(box(page).locator('.srfg .fc')).toHaveCount(6); await expect(box(page).locator('.srh').first()).toHaveAttribute('aria-expanded', 'true');
  expect(await box(page).locator('.srfg .bum').evaluateAll(l => l.map(x => [...x.childNodes].map(n => n.textContent).join(' ')))).toEqual(['1-0 5e', '0-1 24e', '0-3 78e', '1-0 44e', '0-1 16e', '3-0 87e']);
  await expect(box(page).locator('.srfg .rs')).toHaveText(['2-2', '2-2', '0-3', '1-2', '0-1', '3-0']);
  // le calendrier du club ne contient plus ces matchs (saison suivante) : la ligne reste, sans s'ouvrir
  await page.evaluate(() => { window.srGames = () => ({ gs: [], wait: false, fail: false, c: {} }); renderPage(); });
  await expect(box(page).locator('.srn')).toHaveText(['6', '10']); await expect(box(page).locator('button.srh')).toHaveCount(0); await expect(box(page).locator('.srfg')).toHaveCount(0);
});

test('Ipswich : encaisse tôt, et premier ex aequo pour les points repris', async ({ page }) => {
  await start(page, { fav: [...FAVS] }); await open(page, 'pl', '373', { name: 'Ipswich' }); await expect(box(page).locator('.buc')).toBeVisible({ timeout: 20000 });
  expect(await bars(page)).toEqual(['0 11 0-15', '6 3 16-30', '2 5 31-45', '1 6 46-60', '3 6 61-75', '6 4 76-90']);
  expect(await txt(box(page).locator('.ryln').nth(1))).toMatch(/^Il souffre dans le premier quart d’heure : 11 de ses 35 buts encaissés, 31 % contre 15 % en moyenne\.$/);
  await expect(box(page).locator('.srt em')).toHaveText('1er ex aequo de Premier League pour les points repris');
});

test('Contre son camp, tirs au but, playoffs et match sans détail : ce qui compte et ce qui ne compte pas', async ({ page }) => {
  await start(page);
  // la lecture d'une réponse ESPN : le but contre son camp profite à l'équipe créditée, la séance de tirs au but est ignorée
  const sh = await page.evaluate(() => svShape({ id: '1', date: '2026-10-10T18:00Z', season: { slug: 'saison' }, competitions: [{ status: { type: { completed: true, state: 'post' } }, competitors: [{ homeAway: 'home', team: { id: '1' }, score: '1' }, { homeAway: 'away', team: { id: '2' }, score: '1' }],
    details: [{ scoringPlay: true, team: { id: '1' }, clock: { displayValue: "45'+2'" }, ownGoal: true, athletesInvolved: [{ shortName: 'A. Untel' }] }, { yellowCard: true, team: { id: '1' }, clock: { displayValue: "50'" } }, { scoringPlay: true, team: { id: '2' }, clock: { displayValue: "90'+4'" }, athletesInvolved: [{ shortName: 'B. Autre' }] }, { scoringPlay: true, shootout: true, team: { id: '2' }, clock: { displayValue: "120'" } }] }] }));
  expect(sh.gl).toEqual([[45, 2, '1', 'A. Untel', 1], [90, 4, '2', 'B. Autre', 0]]); expect(sh.sl).toBe('saison');
  const G = (m, t, p = 0, og = 0) => [m, p, t, 'X. Buteur', og];
  await season(page, 'l1', [
    ['160', '176', 2, 1, [G(1, '176'), G(45, '160', 3), G(46, '160', 0, 1)]], ['176', '160', 0, 1, [G(90, '160', 6)]], ['160', '166', 1, 1, [G(15, '160'), G(16, '166')]], ['167', '160', 3, 0, [G(30, '167'), G(31, '167'), G(75, '167')]],
    ['160', '167', 0, 0, []], ['160', '169', 2, 0, [G(60, '160')]], ['160', '176', 5, 0, [1, 2, 3, 4, 5].map(m => G(m, '160')), 'playoffs']]);
  await open(page, 'l1', '160'); await expect(box(page).locator('.buc')).toBeVisible({ timeout: 20000 });
  await expect(box(page).locator('h2')).toHaveText(/^Quand le (PSG|Paris Saint-Germain) marque$/); await expect(box(page).locator('.bxsub')).toHaveText('Ligue 1 2026-27 · 5 matchs');
  expect(await bars(page)).toEqual(['1 1 0-15', '0 2 16-30', '1 1 31-45', '1 0 46-60', '0 1 61-75', '1 0 76-90']);
  await box(page).locator('.buq').nth(3).click(); expect(await txt(box(page).locator('.bus'))).toMatch(/1 but marqué \(contre son camp\), 0 but encaissé\.$/);
  expect(await txt(box(page).locator('.srt small').nth(0))).toBe('1 victoire et 1 défaite · 3 points repris'); expect(await txt(box(page).locator('.srt small').nth(1))).toBe('2 victoires et 1 nul · 2 points perdus');
  await expect(box(page).locator('.ryln')).toHaveCount(0); // moins de huit buts : pas de phrase
  await expect(box(page).locator('.bxs')).toContainText('(1 match sans le détail des buts, mis de côté)');
  // la première minute s'écrit « 1re »
  expect(await page.evaluate(() => buRead('l1').by.get('160').tr[0].at)).toEqual({ d: -1, s: '0-1', m: '1re' });
});

test('Sans spoiler : rien avant « Révéler » ; pas de boîte hors championnat de football ni avant cinq matchs', async ({ page }) => {
  await start(page, { spoiler: { 'C:liv': true, liv: true, pl: true } }); await open(page, 'pl', '364'); await expect(box(page).locator('.lhempty')).toBeVisible({ timeout: 20000 });
  await expect(box(page).locator('.buc,.srr,.ryln')).toHaveCount(0); await box(page).getByRole('button', { name: 'Révéler' }).click(); await expect(box(page).locator('.buc')).toBeVisible();
  await season(page, 'l1', [['160', '176', 1, 0, [[10, 0, '160', 'X', 0]]]]); await open(page, 'l1', '160'); await expect(page.locator('#page section[aria-labelledby="ryb"], #page .lbx').first()).toBeVisible(); await expect(box(page)).toHaveCount(0);
  expect(await page.evaluate(() => ['pl', 'mls', 'bsa', 'ucl', 'nba', 'nhl', 'cdf'].filter(k => LEAGUES[k] && buOk(k)))).toEqual(['pl', 'mls', 'bsa']);
});

test('À 320 px, dans les deux thèmes : rien ne dépasse', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await start(page); for (const th of ['dark', 'light']) { await page.evaluate(t => { document.documentElement.dataset.theme = t; }, th); await open(page, 'pl', '364'); await expect(box(page).locator('.buc')).toBeVisible({ timeout: 20000 });
    expect(await box(page).evaluate(b => { const R = b.getBoundingClientRect(); return [...b.querySelectorAll('.buq small,.srt b,.srt small,.ryln,.bus')].filter(x => { const r = x.getBoundingClientRect(); return r.left < R.left || r.right > R.right || x.scrollWidth > x.clientWidth + 1; }).map(x => x.textContent); })).toEqual([]);
    const s = await box(page).locator('.buq small').evaluateAll(l => l.map(x => { const r = document.createRange(); r.selectNodeContents(x); const b = r.getBoundingClientRect(); return [b.left, b.right]; })); for (let i = 1; i < s.length; i++) expect(s[i][0]).toBeGreaterThan(s[i - 1][1]); }
});
