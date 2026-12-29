import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Demande n° 73, partie 6 (prototype validé le 26 décembre 2026, « Oui ») : le multiplex (fonctions `mp…`).
// Les vrais tableaux des scores de la Premier League enregistrés en direct le 26 décembre 2026 à 16 h 29 et 16 h 32 UTC
// (fixtures/multiplex), décalés au soir du 17 décembre (l'horloge figée des tests) : Everton–Sunderland, Fulham–Brighton,
// Ipswich–Brentford et Spurs–Bournemouth en cours, puis le but de Sadiki (70e) entre les deux lectures.
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'multiplex');
const SHIFT = Date.parse('2026-12-17T21:00:00Z') - Date.parse('2026-12-26T15:00:00Z');
const shift = s => s.replace(/"(date|startDate)":"(2026-12-2\dT\d\d:\d\dZ)"/g, (m, k, d) => `"${k}":"${new Date(Date.parse(d) + SHIFT).toISOString().slice(0, 16)}Z"`);
const SNAP = { a: shift(fs.readFileSync(path.join(DIR, 'pl-1629.json'), 'utf8')), b: shift(fs.readFileSync(path.join(DIR, 'pl-1632.json'), 'utf8')) };
const live = async (page, store) => {
  const cur = { s: 'a' };
  await page.route(/\/soccer\/eng\.1\/scoreboard\?dates=20261217/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: SNAP[cur.s] }));
  await boot(page, store ? { store } : undefined); await homeReady(page);
  return cur;
};
const games = async page => { await page.evaluate(() => go('games')); await expect(page.locator('#v-games [data-act="mp-open"]')).toBeVisible({ timeout: 20000 }); };
const open = async page => { await page.locator('#v-games [data-act="mp-open"]').click(); await expect(page.locator('#page .mpt')).toHaveCount(4, { timeout: 20000 }); };
const tiles = page => page.locator('#page .mpt');
const names = async page => (await tiles(page).evaluateAll(ts => ts.map(t => [...t.querySelectorAll('.mpn')].map(n => n.textContent).join(' – '))));
const reread = (page, cur, s) => { cur.s = s; return page.evaluate(() => loadDay(TODAY(), true).then(() => renderPage())); };

test('le bouton de l’onglet Matchs, les tuiles et le fil, puis un but qui fait remonter sa tuile', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const cur = await live(page); await games(page);
  await expect(page.locator('#v-games [data-act="mp-open"]')).toContainText('Multiplex');
  await expect(page.locator('#v-games [data-act="mp-open"] small')).toHaveText('4 matchs de tes suivis en direct');
  // sous les jours, avant « Tes favoris »
  expect(await page.evaluate(() => !!($('#v-games [data-act="mp-open"]').compareDocumentPosition($('#v-games .gbx')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await open(page);
  await expect(page.locator('#page .mphd h1')).toHaveText('Multiplex');
  await expect(page.locator('#page .mphd p').last()).toHaveText('4 matchs de tes suivis');
  expect(await names(page)).toEqual(['Everton – Sunderland', 'Fulham – Brighton', 'Ipswich – Brentford', 'Spurs – Bournemouth']);
  await expect(tiles(page).nth(0).locator('.mps')).toHaveText(['0', '1']);
  await expect(tiles(page).nth(0).locator('.mpr.lead .mpn')).toHaveText('Sunderland');
  await expect(tiles(page).nth(0).locator('.mpc')).toHaveText("69'");
  await expect(tiles(page).locator('.mpx')).toHaveText(["41' · But de N. Angulo", "57' · But de C. Kostoulas", 'Pas encore de but', "12' · But de J. Maddison"]);
  await expect(tiles(page).locator('.fl')).toHaveCount(0);
  // le fil : les buts de tous les matchs, le plus récent en haut, avec le score juste après (les cartons jaunes n'y vont pas)
  const fil = page.locator('#page .mpf li');
  await expect(fil).toHaveCount(5);
  await expect(fil.locator('.mpft')).toHaveText(["57'", "50'", "41'", "12'", "6'"]);
  await expect(fil.locator('b')).toHaveText(['But de C. Kostoulas', 'But de J. Hinshelwood', 'But de N. Angulo', 'But de J. Maddison', 'But de J. Hinshelwood']);
  await expect(fil.locator('small')).toHaveText(['Fulham 0–3 Brighton', 'Fulham 0–2 Brighton', 'Everton 0–1 Sunderland', 'Spurs 1–0 Bournemouth', 'Fulham 0–1 Brighton']);
  await expect(page.locator('#page .mpn0')).toContainText('D’après les tableaux des scores d’ESPN, relus toutes les 20 secondes.');
  // la lecture suivante : Sadiki marque, la tuile clignote et passe en tête, le but arrive en haut du fil
  await reread(page, cur, 'b');
  await expect(tiles(page).nth(0)).toHaveClass(/\bfl\b/);
  await expect(page.locator('#page .mpt.fl')).toHaveCount(1);
  await expect(tiles(page).nth(0).locator('.mps')).toHaveText(['0', '2']);
  await expect(tiles(page).nth(0).locator('.mpx')).toHaveText("70' · But de N. Sadiki");
  await expect(fil.first().locator('b')).toHaveText('But de N. Sadiki');
  await expect(fil.first().locator('small')).toHaveText('Everton 0–2 Sunderland');
  // toucher une ligne du fil ouvre le match
  await fil.first().locator('button').click();
  await expect(page.locator('#match')).toBeVisible({ timeout: 20000 });
  expect(errs).toEqual([]);
});

test('retirer une tuile puis la remettre depuis « Autres matchs en direct »', async ({ page }) => {
  await live(page); await games(page); await open(page);
  await expect(page.locator('#page .mpar')).toHaveCount(0);
  await tiles(page).nth(2).locator('.mpo').click();
  await expect(tiles(page)).toHaveCount(3);
  await expect(page.locator('#page .mpar')).toHaveCount(1);
  await expect(page.locator('#page .mpar')).toContainText('Ipswich – Brentford');
  await expect(page.locator('#page .mpar small')).toContainText('Premier League');
  await page.locator('#page .mpar').click();
  await expect(tiles(page)).toHaveCount(4);
  expect((await names(page))[0]).toBe('Ipswich – Brentford'); // un match remis passe un moment en tête
  await expect(page.locator('#page .mpar')).toHaveCount(0);
  // moins de deux matchs suivis : le bouton disparaît, la page le dit
  for (let i = 0; i < 3; i++) await tiles(page).nth(0).locator('.mpo').click();
  await expect(tiles(page)).toHaveCount(1);
  await page.evaluate(() => pgBack()); await page.evaluate(() => renderGames());
  await expect(page.locator('#v-games [data-act="mp-open"]')).toHaveCount(0);
});

test('sans spoiler : les tuiles restent sans score et rien ne va dans le fil', async ({ page }) => {
  await live(page, { onboarded: true, spo0: 1, fav: FAVS, spoiler: { pl: true } }); await games(page); await open(page);
  await expect(tiles(page).locator('.mps')).toHaveText(Array(8).fill(''));
  await expect(tiles(page).locator('.mpx')).toHaveText(Array(4).fill('Score masqué'));
  await expect(page.locator('#page .mpf')).toHaveCount(0);
  await expect(page.locator('#page section[aria-labelledby="mpfb"] .bxsub')).toContainText('Tes matchs en direct sont masqués en mode sans spoiler');
  expect(await tiles(page).locator('.mpb').first().getAttribute('aria-label')).toBe("Everton contre Sunderland, 69' 2e mi-temps");
});

test('pas de bouton sans deux matchs suivis en direct', async ({ page }) => {
  await boot(page); await homeReady(page); await page.evaluate(() => go('games'));
  await expect(page.locator('#v-games .gmain')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('#v-games [data-act="mp-open"]')).toHaveCount(0);
});

test('un autre jour que aujourd’hui : pas de bouton', async ({ page }) => {
  await live(page); await games(page);
  await page.evaluate(() => { UI.day = 1; renderGames(); });
  await expect(page.locator('#v-games [data-act="mp-open"]')).toHaveCount(0);
});

test('hors football : le fait déduit de l’écart de score entre deux lectures', async ({ page }) => {
  await boot(page); await homeReady(page);
  const r = await page.evaluate(() => {
    const g = (sport, lk, h, a) => ({ id: 'x', lk, sport, state: 'in', stName: 'STATUS_IN_PROGRESS', period: 2, clock: '8:12', date: now(), home: { id: '1', short: h, name: h, score: '0' }, away: { id: '2', short: a, name: a, score: '0' }, details: [] });
    const f = (G, p, k) => { G.home.score = String(k[0]); G.away.score = String(k[1]); const x = mpFact(G, p, k); return x && x.t; };
    const nhl = g('hockey', 'nhl', 'Canadiens', 'Bruins'), nfl = g('football', 'nfl', 'Eagles', 'Cowboys'), nba = g('basketball', 'nba', 'Knicks', 'Celtics'), mlb = g('baseball', 'mlb', 'Yankees', 'Red Sox');
    return [f(nhl, [0, 0], [1, 0]), f(nhl, [1, 0], [1, 2]), f(nfl, [0, 0], [7, 0]), f(nfl, [7, 0], [7, 3]), f(nfl, [7, 3], [9, 3]), f(nfl, [9, 3], [9, 9]),
      f(nba, [50, 48], [52, 48]), f(nba, [52, 48], [52, 51]), f(nba, [52, 51], [52, 54]), f(nba, [52, 54], [55, 54]), f(mlb, [0, 0], [0, 2]), f(nhl, [1, 2], [2, 3])];
  });
  expect(r).toEqual(['But · Canadiens', '2 buts · Bruins', 'Touchdown · Eagles', 'Field goal · Cowboys', 'Safety ou transformation à deux points · Eagles', 'Touchdown · Cowboys',
    null, null, 'Celtics passent devant', 'Knicks passent devant', '2 points · Red Sox', null]);
});
