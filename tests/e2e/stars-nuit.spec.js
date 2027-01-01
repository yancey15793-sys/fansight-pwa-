import { test, expect, boot, homeReady } from '../support/fixtures.js';

// « Les stars de la nuit » (29 décembre 2026, n° 6 de la liste) : sur l'accueil de la NBA, les joueurs les mieux notés par ESPN la nuit dernière.
// Données figées : les 13 matchs du 16 décembre 2026 ; la feuille du match Mavericks – Nets, absente des données, est donnée ici.
const CORS = { 'access-control-allow-origin': '*' };
const NAMES = ['MIN', 'PTS', 'FG', '3PT', 'FT', 'REB', 'AST', 'TO', 'STL', 'BLK', 'OREB', 'DREB', 'PF', '+/-'];
const flagg = { boxscore: { players: [{ team: { id: '6' }, statistics: [{ names: NAMES, athletes: [{ athlete: { id: '5041939', displayName: 'Cooper Flagg' }, stats: ['38', '35', '13-22', '2-5', '7-8', '7', '13', '2', '4', '1', '1', '6', '2', '+12'] }] }] }] } };
const start = async (page, x = {}, o = {}) => {
  const sums = []; await page.route(/basketball\/nba\/summary\?event=(\d+)/, r => { const id = /event=(\d+)/.exec(r.request().url())[1]; sums.push(id);
    return id === '401910122' ? o.bad ? r.fulfill({ status: 500, headers: CORS, body: '{}' }) : r.fulfill({ status: 200, headers: CORS, json: flagg }) : r.fallback(); });
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl', 'C:nyk', 'L:nba', 'L:l1'], ...x } }); await homeReady(page);
  await page.locator('#v-home .comps .spt[data-k="nba"]').click(); await expect(box(page)).toBeVisible({ timeout: 15000 }); return sums; };
const box = page => page.locator('#v-home section[aria-labelledby="lhs"]');
// la page au fil (1er janvier 2027) : cinq cartes sur la couleur de leur équipe, les plus hauts totaux toujours visibles dessous, et « Voir la liste »
const card = (page, i) => box(page).locator('.cgp').nth(i);
const list = async page => { const b = box(page).locator('.crlb .ptmr'); await expect(b).toHaveText('Voir la liste'); await b.click(); await expect(b).toHaveAttribute('aria-expanded', 'true'); await expect(b).toHaveText('Réduire'); };

test('la nuit du 16 décembre : cinq joueurs dans l’ordre d’ESPN, la ligne complète, les plus hauts totaux', async ({ page }) => {
  const sums = await start(page); const b = box(page);
  await expect(b.locator('h2')).toHaveText('Les stars de la nuit');
  await expect(b.locator('.lcj p')).toHaveText('Mercredi 16 décembre · 13 matchs');
  // les cartes : cinq joueurs dans l'ordre de leur note, leurs points en grand, le reste de leur ligne, le score
  await expect(b.locator('.cgp > b')).toHaveText(['Cooper Flagg', 'Victor Wembanyama', 'Anthony Davis', 'Austin Reaves', 'Devin Booker']);
  await expect(card(page, 0).locator('.cgi span')).toHaveText('35points'); await expect(card(page, 0).locator('> small')).toHaveText(['7 rebonds, 13 passes déc., 4 interceptions', /^Mavericks 124 – \d+ Nets$/]); // un contre seulement : pas dit
  await expect(b.locator('.crln')).toHaveText('1 sur 5');
  // le meilleur marqueur peut manquer dans les cartes (un joueur par équipe) : il est dessous, sans geste
  await expect(b.locator('h3')).toHaveText('Les plus hauts totaux'); await expect(b.locator('.cgo > div')).toHaveText(['42pointsLuka Doncic', '20rebondsGiannis Antetokounmpo', '17passesLaMelo Ball']);
  await list(page);
  await expect(b.locator('.stn1 .nm b')).toHaveText('Cooper Flagg');
  await expect(b.locator('.stn1 .nm small')).toHaveText(/^Mavericks 124 – \d+ Nets$/);
  await expect(b.locator('.sts')).toHaveText('13 sur 22 aux tirs, 2 sur 5 à trois points');
  await expect(b.locator('.stc > span')).toHaveText(['35points', '7rebonds', '13passes déc.', '4interceptions']); // un contre seulement : pas dit
  await expect(b.locator('.stnl .nm b')).toHaveText(['Victor Wembanyama', 'Anthony Davis', 'Austin Reaves', 'Devin Booker']);
  await expect(b.locator('.stnl .p')).toHaveText(['2', '3', '4', '5']);
  // sa feuille est lue (Davis), ou n'est pas là (Wembanyama) : les chiffres que donne ESPN avec sa note
  await expect(b.locator('.stnl .stf').nth(1)).toHaveText(/^31\spoints, 19\srebonds, \d+\spasses?\sdéc\./);
  await expect(b.locator('.stnl .stf').nth(0)).toHaveText(/^26\spoints, 16\srebonds, 8\scontres$/);
  // le meilleur marqueur peut manquer dans la liste (un joueur par équipe) : il est ici
  await expect(b.locator('.stnm > div')).toHaveText(['Points42Luka Doncic', 'Rebonds20Giannis Antetokounmpo', 'Passes déc.17LaMelo Ball']);
  await expect(b.locator('.bxs')).toHaveText('Joueurs rangés d’après la note du match donnée par ESPN, un par équipe');
  // juste après les matchs ; un même résumé n’est demandé qu’une fois (Wembanyama et Booker : absents des données, relus par le Worker)
  expect(await page.evaluate(() => document.querySelector('#v-home .stn').previousElementSibling.classList.contains('lcf'))).toBe(true);
  await page.waitForTimeout(800); const ok = sums.filter(x => !['401910123', '401910119'].includes(x)); expect(new Set(ok).size).toBe(ok.length);
});

test('toucher un joueur ouvre sa page', async ({ page }) => {
  await start(page); await card(page, 2).click();
  await expect(page.locator('#page')).toContainText('Anthony Davis'); expect(await page.evaluate(() => [pgTop().kind, pgTop().id, pgTop().lk])).toEqual(['ath', '6583', 'nba']);
});

test('feuille du match absente : les chiffres d’ESPN restent, sans ligne de tirs vide', async ({ page }) => {
  await start(page, {}, { bad: true }); const b = box(page); await expect(card(page, 0).locator('> small').first()).toHaveText('7 rebonds, 13 passes déc., 4 interceptions'); await list(page);
  await expect(b.locator('.stc > span')).toHaveText(['35points', '7rebonds', '13passes déc.', '4interceptions']); await expect(b.locator('.sts')).toHaveCount(0, { timeout: 15000 });
});

test('un résumé lu pendant le match est relu une fois le match fini', async ({ page }) => {
  const sums = await start(page); const b = card(page, 0); await expect(b.locator('.cgi b')).toHaveText('35'); await expect.poll(() => sums.filter(x => x === '401910122').length).toBe(1); await expect.poll(() => page.evaluate(() => !!(D.summary['401910122'] || {}).j)).toBe(true); const n = sums.filter(x => x === '401910122').length;
  await page.evaluate(() => { const c = D.summary['401910122']; c.at = now() - 5 * MIN; c.j = JSON.parse(JSON.stringify(c.j)); c.j.header = { competitions: [{ status: { type: { state: 'in' } } }] }; c.j.boxscore.players[0].statistics[0].athletes[0].stats[1] = '20'; renderHome(); });
  await expect.poll(() => sums.filter(x => x === '401910122').length).toBe(n + 1); await expect(b.locator('.cgi b')).toHaveText('35');
});

test('pendant la soirée : la nuit d’avant reste jusqu’à la moitié des matchs finis, puis le compte est dit', async ({ page }) => {
  await start(page); const b = box(page);
  const fin = n => page.evaluate(n => { const src = D.sea.nba.got['20261216']; D.sea.nba.got['20261217'].forEach((g, i) => { g.state = i < n ? 'post' : 'in'; g.home.lead = src[i].home.lead; g.away.lead = src[i].away.lead; g.home.score = '101'; g.away.score = '99'; }); renderHome(); }, n);
  await fin(1); await expect(b.locator('.lcj p')).toHaveText('Mercredi 16 décembre · 13 matchs');
  await fin(2); await expect(b.locator('.lcj p')).toHaveText('Jeudi 17 décembre · 2 matchs finis sur 3');
  await fin(3); await expect(b.locator('.lcj p')).toHaveText('Jeudi 17 décembre · 3 matchs');
  expect(await page.evaluate(() => stnKeys('nba'))).toEqual(['20261216', '20261217']); // relus pendant le direct, même après minuit
  // match reporté : pas compté ; rien depuis plus de trois jours : pas de boîte
  await page.evaluate(() => { D.sea.nba.got['20261217'][0].stName = 'STATUS_POSTPONED'; renderHome(); }); await expect(b.locator('.lcj p')).toHaveText('Jeudi 17 décembre · 2 matchs');
  await page.evaluate(() => { Object.keys(D.sea.nba.got).filter(k => k >= '20261214').forEach(k => { D.sea.nba.got[k] = []; }); renderHome(); }); await expect(b).toHaveCount(0);
});

test('mode sans spoiler : les matchs masqués sortent de la liste et des totaux, Révéler les rend', async ({ page }) => {
  await start(page, { fav: ['C:nyk', 'L:nba', 'C:bos', 'C:lal'], spoiler: { bos: true, lal: true } }); const b = box(page); await list(page);
  await expect(b.locator('.stnl .nm b').first()).toHaveText('Victor Wembanyama'); const t = await b.innerText(); for (const n of ['Anthony Davis', 'Austin Reaves', 'Luka Doncic', 'Jayson Tatum', 'Celtics', 'Lakers']) expect(t).not.toContain(n);
  await expect(b.locator('.stnr')).toContainText('2 matchs masqués, mode sans spoiler'); await b.locator('.stnr [data-act="wk-rev"]').click();
  await expect(b.locator('.stnr')).toHaveCount(0); await expect(b.locator('.stnm > div').first()).toHaveText('Points42Luka Doncic');
});

test('toute la NBA masquée : ni nom ni chiffre', async ({ page }) => {
  await start(page, { spoiler: { nba: true } }); const b = box(page);
  await expect(b.locator('.lhempty')).toContainText('Chiffres masqués'); await expect(b.locator('.cgp, .cgo, .stcd, .stn1, .plr, .stnm')).toHaveCount(0);
  await b.locator('[data-act="wk-rev"]').click(); await expect(card(page, 0).locator('> b')).toHaveText('Cooper Flagg');
});

test('la boîte n’existe qu’en NBA et en WNBA', async ({ page }) => {
  await start(page); expect(await page.evaluate(() => Object.keys(LEAGUES).filter(k => lhCfg(k).mods.includes('stars')))).toEqual(['nba', 'wnba']);
  await page.locator('#v-home .comps .spt[data-k="pl"]').click(); await expect(page.locator('#v-home .lhh h1')).toHaveText('Premier League'); await expect(box(page)).toHaveCount(0);
});

for (const [w, h] of [[320, 640], [360, 780], [375, 667], [390, 844], [1180, 820]]) test(`${w} px : aucun nom coupé, rien ne déborde`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await start(page); await expect(card(page, 0)).toBeVisible();
  for (const m of [0, 1]) { if (m) await list(page);
  const bad = await box(page).evaluate(e => [...e.querySelectorAll('b,small,span,h2,h3,p')].filter(x => !x.closest('.pt') && (x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline' || getComputedStyle(x).textOverflow === 'ellipsis')).map(x => x.textContent.slice(0, 40)));
  expect(bad).toEqual([]); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
});
