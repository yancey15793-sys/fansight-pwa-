import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady, FAVS, clubTab, method } from '../support/fixtures.js';

// Liste du 29 décembre 2026, n° 1 : « Si ça s'arrêtait ce soir » (fonctions `cs…`), les affiches du premier tour d'après le classement du
// jour et la règle de chaque compétition. Classements figés, ceux d'ESPN en décembre 2026 : tests/fixtures/net, et fixtures/ce-soir pour
// la Ligue des champions et la Ligue Conférence après six journées.
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'ce-soir');
const rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); const UCL = rd('ucl.json'), UECL = rd('uecl.json');
const NHL_E = ['1 Hurricanes – WC2 Sabres', '2 Devils – 3 Islanders', '1 Senators – WC1 Canadiens', '2 Panthers – 3 Lightning'];
const NHL_O = ['1 Oilers – WC2 Stars', '2 Golden Knights – 3 Sharks', '1 Wild – WC1 Mammoth', '2 Avalanche – 3 Predators'];
// les compétitions, rangées (30 décembre 2026) : une ligne sous le classement de l'accueil, la boîte dans l'onglet Classement de la page complète
const line = page => page.locator('#v-home section[aria-labelledby="lht"] [data-act="lh-go"][data-v="csb"]');
const home = page => page.locator('#page .lhdp section[aria-labelledby="csb"]');
const pg = page => page.locator('#page section[aria-labelledby="csb"]');
const open = async (page, fav = [], spoiler = {}) => {
  await page.route(/uefa\.champions\/standings$/, r => r.fulfill({ json: UCL })); await page.route(/uefa\.europa\.conf\/standings$/, r => r.fulfill({ json: UECL }));
  await boot(page, { store: { onboarded: true, spo0: 1, spoiler, fav: [...FAVS, ...fav] } }); await homeReady(page);
};
const comp = async (page, lk) => { await page.evaluate(lk => { if (pgTop()) pgBack(); pickComp(lk); }, lk); await expect(line(page)).toBeVisible({ timeout: 20000 }); await line(page).click(); await expect(home(page)).toBeVisible({ timeout: 20000 }); };
const club = async (page, lk, id) => { await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]); await clubTab(page, 'table'); await expect(pg(page)).toBeVisible({ timeout: 20000 }); };
// les affiches : « 4 Hawks – 5 Pistons », une par ligne de deux ; une équipe qui attend : « 1 Bills – Exempté du 1er tour »
const pairs = box => box.locator('.csq2').evaluateAll(l => l.map(q => [...q.children].map(c => [...c.querySelectorAll('.cst')].map(b => [b.querySelector('i'), b.querySelector('.kn')].filter(Boolean).map(x => x.textContent).join(' ')).join(' / ')).join(' – ')));
// les noms coupés au milieu d'un mot
const cut = page => page.evaluate(() => [...document.querySelectorAll('.csbx .kn')].filter(e => { const t = e.firstChild; if (!t || !e.offsetWidth) return false; let i = 0;
  return t.data.split(/(?<=[ –-])/).some(w => { const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + w.trimEnd().length); i += w.length; return r.getClientRects().length > 1; }) || e.scrollWidth > e.clientWidth + 1; }).map(e => e.textContent));

test('Ligue des champions : quatre chemins, le barrage puis les deux clubs qui attendent, et les premiers éliminés', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, ['L:ucl', 'C:psg']); await comp(page, 'ucl');
  await expect(home(page).locator('h2')).toHaveText('Si ça s’arrêtait ce soir');
  await expect(home(page).locator('.bxsub')).toHaveText('Ligue des champions · il reste 2 matchs à chaque club');
  expect(await pairs(home(page))).toEqual([
    '15 Club Brugge / 16 Villarreal – 17 Fenerbahce / 18 Bayern', '1 Real Madrid – 2 Barcelona',
    '13 Inter Milan / 14 FC Porto – 19 Atlético / 20 Man Utd', '3 PSG – 4 Como',
    '11 Man City / 12 Galatasaray – 21 Shakhtar / 22 LASK Linz', '5 Betis – 6 Dortmund',
    '9 Arsenal / 10 Aston Villa – 23 Stuttgart / 24 Viking FK', '7 Liverpool – 8 Sporting']);
  await expect(home(page).locator('.cst.me .kn')).toHaveText(['Real Madrid', 'PSG', 'Liverpool']); // les clubs suivis
  await expect(home(page).locator('.cshd').last()).toHaveText('Les premiers éliminésRetard sur le 24e');
  await expect(home(page).locator('.csr .kn')).toHaveText(['Napoli', 'RB Leipzig', 'Lille']);
  await expect(home(page).locator('.csr .csg')).toHaveText(['À égalité', 'À égalité', 'À égalité']);
  await expect(line(page)).toContainText('PSG et Liverpool : directement en huitièmes');
  await method(home(page)); await expect(home(page).locator('.bxs')).toContainText('Calcul FanSight d’après le classement d’ESPN du 17 décembre à 18:18. Les 8 premiers vont en huitièmes');
  await expect(home(page).locator('.bxs')).toContainText('Aucune projection.');
  // plus de boîte dans l'accueil ; toucher un club ouvre sa page
  await expect(page.locator('#v-home section[aria-labelledby="csb"]')).toHaveCount(0);
  await home(page).locator('.cst', { hasText: 'Aston Villa' }).click(); await expect(page.locator('#page')).toContainText('Aston Villa');
  expect(errs).toEqual([]);
});

test('NBA : le 1er tour, le play-in, et la conférence du club suivi d’abord', async ({ page }) => {
  await open(page, ['L:nba', 'C:nyk']); await comp(page, 'nba'); await expect(line(page).locator('small')).toHaveText('Knicks : au 1er tour, contre le Heat (3e)');
  await expect(home(page).locator('.lhseg button')).toHaveText(['Est', 'Ouest']);
  await expect(home(page).locator('.lhseg .on')).toHaveText('Est');
  expect(await pairs(home(page))).toEqual(['1 Celtics – Dernier qualifié du play-in', '4 Hawks – 5 Pistons', '2 76ers – Vainqueur de Magic–Bulls', '3 Heat – 6 Knicks', '7 Magic – 8 Bulls', '9 Pacers – 10 Cavaliers']);
  await expect(home(page).locator('.csq>small')).toHaveText(['Le vainqueur passe, le perdant rejoue', 'Le perdant est éliminé']);
  await expect(home(page).locator('.csr .kn')).toHaveText(['Raptors', 'Nets', 'Wizards']);
  await expect(home(page).locator('.csr .csg')).toHaveText(['0,5 match', '1,5 match', '2 matchs']);
  await home(page).locator('.lhseg button', { hasText: 'Ouest' }).click();
  await expect(home(page).locator('.lhseg .on')).toHaveText('Ouest');
  expect((await pairs(home(page))).slice(0, 2)).toEqual(['1 Spurs – Dernier qualifié du play-in', '4 Timberwolves – 5 Grizzlies']);
  await expect(home(page).locator('.csr .csg').first()).toHaveText('2 matchs'); // Phoenix, derrière Golden State
});

test('NFL : le premier exempté, puis 2-7, 3-6 et 4-5 ; aucune équipe déjà éliminée parmi les suivantes', async ({ page }) => {
  await open(page, ['L:nfl']); await comp(page, 'nfl'); await expect(line(page).locator('small')).toHaveText('Les affiches du 1er tour'); // aucun club suivi
  expect(await pairs(home(page))).toEqual(['1 Bills – Exempté du 1er tour', '2 Broncos – 7 Patriots', '3 Jaguars – 6 Steelers', '4 Bengals – 5 Chiefs']);
  await expect(home(page).locator('.csr .kn').first()).toHaveText('Browns');
  const out = await page.evaluate(() => D.stand.nfl.groups[0].entries.filter(e => /e/.test(stv(e, ['clincher']))).map(e => e.team.shortDisplayName));
  const shown = await home(page).locator('.csr .kn').allTextContents(); expect(shown.filter(n => out.includes(n))).toEqual([]);
  await home(page).locator('.lhseg button', { hasText: 'NFC' }).click();
  expect(await pairs(home(page))).toEqual(['1 49ers – Exempté du 1er tour', '2 Bears – 7 Seahawks', '3 Giants – 6 Vikings', '4 Panthers – 5 Lions']);
});

test('NHL : trois par division, deux wild cards par conférence, le meilleur premier contre la seconde', async ({ page }) => {
  await open(page, ['L:nhl', 'C:mtl']); await comp(page, 'nhl');
  await expect(home(page).locator('.csq>small')).toHaveText(['Division Métropolitaine', 'Division Atlantique']);
  expect(await pairs(home(page))).toEqual(NHL_E);
  await expect(home(page).locator('.cshd').last()).toContainText('Retard sur la 2e wild card');
  await home(page).locator('.lhseg button', { hasText: 'Ouest' }).click();
  expect(await pairs(home(page))).toEqual(NHL_O);
  await expect(home(page).locator('.csr .csg').first()).toHaveText('À égalité3 matchs joués en plus'); // Saint-Louis, derrière Dallas
});

test('la page d’un club : son affiche, sa place au play-in, ou ce qui lui manque', async ({ page }) => {
  await open(page);
  await club(page, 'l1', '160'); // Paris, 3e de la Ligue des champions
  await expect(pg(page).locator('.bxsub')).toHaveText('Ligue des champions');
  await expect(pg(page).locator('.cqln')).toHaveText('Directement en huitièmes');
  await expect(pg(page).locator('.cqq')).toHaveText('Contre un vainqueur de barrage : Inter Milan, FC Porto, Atlético ou Man Utd. Le tirage au sort choisira.');
  await expect(pg(page).locator('.csq')).toHaveCount(1);
  await method(pg(page)); await expect(pg(page).locator('.bxs')).toHaveText('Calcul FanSight d’après le classement d’ESPN du 17 décembre à 18:18 et la règle de la compétition. Aucune projection.');
  await club(page, 'l1', '176'); // Marseille, 24e de la Ligue Europa
  await expect(pg(page).locator('.cqln')).toHaveText('Un barrage contre Olympiacos ou Hoffenheim');
  await expect(pg(page).locator('.cqq')).toContainText('Match retour à l’extérieur. Puis, en huitièmes, Union SG ou AZ Alkmaar.');
  await club(page, 'l1', '166'); // Lille, 27e
  await expect(pg(page).locator('.cqln')).toHaveText('Hors des barrages');
  await expect(pg(page).locator('.cqq')).toHaveText('À égalité avec le 24e, Viking FK.');
  await club(page, 'nba', '18'); // New York, 6e de l'Est
  await expect(pg(page).locator('.cqln')).toHaveText('Au 1er tour, contre le Heat (3e)');
  await expect(pg(page).locator('.cqq')).toHaveText('Une série en 7 matchs, sans l’avantage du terrain.');
  await club(page, 'nba', '4'); // Chicago, 8e
  await expect(pg(page).locator('.cqln')).toHaveText('Au play-in, contre le Magic (7e)');
  await expect(pg(page).locator('.cqq')).toHaveText('Le vainqueur irait au 1er tour contre les 76ers, 2e. Le perdant aurait une seconde chance contre le vainqueur de Pacers–Cavaliers.');
  await club(page, 'nhl', '10'); // Montréal, première wild card de l'Est
  await expect(pg(page).locator('.cqln')).toHaveText('Au 1er tour, contre les Senators (1er de la division)');
  await expect(pg(page).locator('.cqq')).toHaveText('Une série en 7 matchs, sans l’avantage de la glace.');
  await club(page, 'nfl', '2'); // Buffalo, 1er
  await expect(pg(page).locator('.cqln')).toHaveText('Exempté du 1er tour');
  await expect(pg(page).locator('.csq')).toHaveCount(0);
});

test('la boîte disparaît : trop tôt, vrai tableau connu, saison finie ; un club sans coupe d’Europe ne lit pas ces classements', async ({ page }) => {
  await open(page, ['L:ucl', 'L:uecl']); await comp(page, 'ucl');
  const gone = async () => { await expect(line(page)).toHaveCount(0); await expect(home(page)).toHaveCount(0); }, back = async () => { await expect(line(page)).toHaveCount(1); await expect(home(page)).toHaveCount(1); };
  await page.evaluate(() => { KO.ucl = { at: now(), done: true, v: { past: false, cup: true, tree: [], pre: [], base: {} } }; renderHome(); renderPage(); });
  await gone(); // le vrai tableau existe
  await page.evaluate(() => { KO.ucl.v.past = true; renderHome(); renderPage(); }); await back();
  // moins de trois matchs joués par un club
  await page.evaluate(() => { const s = D.stand.ucl.groups[0].entries[0].stats.find(x => x.name === 'gamesPlayed'); s._o = s.displayValue; s.displayValue = '2'; renderHome(); renderPage(); }); await gone();
  await page.evaluate(() => { const s = D.stand.ucl.groups[0].entries[0].stats.find(x => x.name === 'gamesPlayed'); s.displayValue = s._o; D.stand.ucl.dyear = 2025; renderHome(); renderPage(); }); await gone(); // la saison passée
  await page.evaluate(() => { D.stand.ucl.dyear = 2026; renderHome(); renderPage(); }); await back();
  // une journée en cours : certains clubs ont un match de moins à jouer
  await page.evaluate(() => { D.stand.ucl.groups[0].entries[3].stats.find(x => x.name === 'gamesPlayed').displayValue = '7'; renderHome(); renderPage(); }); await expect(home(page).locator('.bxsub')).toContainText('il reste 1 ou 2 matchs à chaque club');
  // Ligue Conférence : les six journées sont jouées, le tirage reste à faire
  await page.evaluate(() => { KO.uecl = { at: now() + 1e9, done: true, v: null, err: false }; }); await comp(page, 'uecl');
  await expect(home(page).locator('h2')).toHaveText('Les barrages, avant le tirage'); await expect(line(page).locator('b')).toHaveText('Les barrages, avant le tirage');
  await expect(home(page).locator('.csq')).toHaveCount(4); await expect(home(page).locator('.csr')).toHaveCount(0);
  // un club de MLS : aucune des trois coupes
  expect(await page.evaluate(() => { const n = CS_EU.map(k => D.stand[k] && D.stand[k].at); delete D.stand.uel; const r = csCup({ lk: 'mls', id: '20232' }); return [r, !!csEuP, n.length]; })).toEqual(['', false, 3]);
});

test('mode sans spoiler : les affiches attendent « Révéler », dans l’accueil et la page du club', async ({ page }) => {
  // un match de la veille est masqué : le classement attend d'abord son propre « Révéler »
  await open(page, ['L:nba'], { nba: true }); await page.evaluate(() => pickComp('nba')); await page.locator('#v-home [data-act="rg-std"]').click(); await comp(page, 'nba');
  await expect(line(page).locator('small')).toHaveText('Affiches masquées, mode sans spoiler'); await expect(home(page)).toContainText('Affiches masquées'); await expect(home(page).locator('.cst')).toHaveCount(0);
  await home(page).locator('.btn').click(); await expect(home(page).locator('.cst').first()).toBeVisible();
  await club(page, 'nba', '18'); await expect(pg(page)).toContainText('Affiches masquées');
  await pg(page).locator('.btn').click(); await expect(pg(page).locator('.cqln')).toHaveText('Au 1er tour, contre le Heat (3e)');
});

for (const w of [390, 320, 1180]) test(`${w} px : aucun nom coupé, aucun débordement`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 }); await open(page, ['L:ucl', 'L:uecl', 'L:nhl', 'L:nba']);
  await page.evaluate(() => { KO.uecl = { at: now() + 1e9, done: true, v: null, err: false }; });
  for (const lk of ['ucl', 'uecl', 'nhl', 'nba']) { await comp(page, lk); expect([lk, await cut(page)]).toEqual([lk, []]); }
  expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
