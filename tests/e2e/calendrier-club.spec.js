import { test, expect, boot } from '../support/fixtures.js';

/* Onglet Matchs de la page club (demande n° 33) : le mois en football, toutes compétitions ;
   la grille du mois en NBA, NHL et MLB ; la saison en NFL. */

async function openCal(page, lk, id) {
  await boot(page);
  await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]);
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="matchs"]').click();
  await expect(page.locator('#page .tmcal').first()).toBeVisible({ timeout: 15000 });
}
const noCut = page => page.evaluate(() => ({
  over: $('#page').scrollWidth - $('#page').clientWidth,
  cut: $$('#page .mln .nm, #page .tmd b').filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent),
  small: $$('#page .tmc small').filter(e => e.getBoundingClientRect().width > e.parentNode.getBoundingClientRect().width + 1).map(e => e.textContent)
}));

test('football : un mois à la fois, chaque jour en titre, la compétition sous le match', async ({ page }) => {
  await openCal(page, 'pl', '364');
  await expect(page.locator('#page .mdnav .mdt b')).toHaveText('Décembre');
  await expect(page.locator('#page .mdnav .mdt small')).toHaveText(/^\d+ matchs?$/);
  const n = await page.locator('#page .tmcal .mln').count();
  expect(n).toBeGreaterThan(1);
  expect(await page.locator('#page .tmcal .tmd').count()).toBeGreaterThan(0);
  // chaque match porte sa compétition, et les coupes s'ajoutent au championnat
  const st = await page.locator('#page .tmcal .mln .st').allTextContents();
  expect(st.length).toBe(n);
  expect(st.every(s => /Premier League|Ligue des champions|Coupe de la Ligue anglaise|FA Cup/.test(s))).toBe(true);
  await expect.poll(() => page.evaluate(() => $$('#page .tmcal .mln .st').some(e => !/Premier League/.test(e.textContent))), { timeout: 15000 }).toBe(true);
  // pas de filet entre les matchs : de l'espace blanc
  const sh = await page.evaluate(() => $$('#page .tmcal .tmd, #page .tmcal .mln').map(e => getComputedStyle(e).boxShadow));
  expect(sh.every(s => s === 'none')).toBe(true);
  // mois suivant, puis retour au mois en cours
  await page.locator('#page .mdar[data-dir="r"]').click();
  await expect(page.locator('#page .mdnav .mdt b')).toHaveText('Janvier 2027');
  await page.locator('#page .mdnow [data-act="tm-go"]').click();
  await expect(page.locator('#page .mdnav .mdt b')).toHaveText('Décembre');
  await expect(page.locator('#page .mdnow')).toHaveCount(0);
  // un match ouvre le centre de match
  await page.locator('#page .tmcal .mln').first().click();
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
});

test('NBA : la grille du mois, domicile en gris, V ou D, un jour touché montre son match', async ({ page }) => {
  await openCal(page, 'nba', '18');
  await expect(page.locator('#page .mdnav .mdt b')).toHaveText('Décembre');
  await expect(page.locator('#page .tmgrid .tmw')).toHaveText(['L', 'M', 'M', 'J', 'V', 'S', 'D']);
  const cells = page.locator('#page .tmgrid button.tmc');
  const n = await cells.count(); expect(n).toBeGreaterThan(8);
  const sub = await page.locator('#page .mdnav .mdt small').textContent();
  expect(sub).toBe(`${n} matchs`);
  // joués : V ou D ; à venir : l'heure
  const res = await page.locator('#page .tmgrid button.tmc small').allTextContents();
  expect(res.every(r => /^(V|D|–|Direct|\d{1,2}:\d{2}( [AP]M)?)$/.test(r))).toBe(true);
  expect(res.some(r => r === 'V' || r === 'D')).toBe(true);
  expect(await page.locator('#page .tmgrid button.tmc.hm').count()).toBeGreaterThan(0);
  await expect(page.locator('#page .tmkey')).toHaveText('Fond gris : à domicile · V victoire, D défaite');
  // le prochain match est choisi d'office, et montré dessous sur une ligne
  await expect(page.locator('#page .tmgrid button.tmc.on')).toHaveCount(1);
  await expect(page.locator('#page .tmgrid button.tmc.on small')).toHaveText(/\d:\d{2}/);
  await expect(page.locator('#page .tmcal + .tmcal .mln')).toHaveCount(1);
  // toucher un autre jour
  const first = cells.first(); const lab = await first.getAttribute('aria-label');
  await first.click();
  await expect(page.locator('#page .tmgrid button.tmc').first()).toHaveClass(/\bon\b/);
  expect(lab).toMatch(/^[A-Z]\S+ \d+ décembre, (contre|chez) /);
  await expect(page.locator('#page .tmcal + .tmcal .mln')).toHaveCount(1);
  // mois suivant
  await page.locator('#page .mdar[data-dir="r"]').click();
  await expect(page.locator('#page .mdnav .mdt b')).toHaveText('Janvier 2027');
});

test('NFL : toute la saison, une semaine par match', async ({ page }) => {
  await openCal(page, 'nfl', '21');
  await expect(page.locator('#page .mdnav')).toHaveCount(0);
  const t = await page.locator('#page .tmcal .tmd b').allTextContents();
  expect(t.length).toBeGreaterThanOrEqual(17);
  expect(t.every(x => /^Semaine \d+$/.test(x))).toBe(true);
  expect(await page.locator('#page .tmcal .mln').count()).toBe(t.length);
  // l'onglet s'ouvre sur le prochain match
  const r = await page.evaluate(() => { const e = $('#page .tmnext'), pg = $('#page'); return { top: e ? e.getBoundingClientRect().top : -1, st: pg.scrollTop, max: pg.scrollHeight - pg.clientHeight, wk: e && e.textContent }; });
  // juste sous les onglets, ou le plus près possible quand la fin de la saison est atteinte
  expect(r.st).toBeGreaterThan(0); expect(r.top).toBeGreaterThan(0);
  expect(r.top < 260 || r.st === r.max).toBe(true);
  await expect(page.locator('#page .tmnext')).toBeInViewport();
});

for (const w of [320, 390]) {
  test(`calendrier du club à ${w} px : aucun débordement, aucun nom coupé`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 760 });
    for (const [lk, id] of [['pl', '364'], ['nba', '18'], ['nfl', '21']]) {
      await openCal(page, lk, id);
      await page.waitForTimeout(400);
      const r = await noCut(page);
      expect(r.over, lk).toBeLessThanOrEqual(0);
      expect(r.cut, lk).toEqual([]);
      expect(r.small, lk).toEqual([]);
    }
  });
}
