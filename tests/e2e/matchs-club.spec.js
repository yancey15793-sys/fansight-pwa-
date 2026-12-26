import { test, expect, boot } from '../support/fixtures.js';

/* Onglet Matchs d'un club, toutes compétitions et toutes saisons (demande n° 74, partie 2) :
   deux bulles en tête, la saison (jusqu'en 2005-06) et les compétitions, qui ouvrent chacune un petit menu ;
   une ligne de bilan dessous. Données : soccer/all/teams/{id}/schedule?season=AAAA en football,
   le calendrier du club et ses playoffs (seasontype=3) ailleurs. */

async function openMatchs(page, lk, id) {
  await boot(page);
  await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]);
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="matchs"]').click();
  await expect(page.locator('#page .tmcal').first()).toBeVisible({ timeout: 15000 });
}
const season = page => page.locator('#page .tsb[data-g="ts"]');
const comps = page => page.locator('#page .tsb[data-g="tsf"]');
async function pick(page, bub, k) {
  await bub.click();
  await expect(page.locator('#cmenu')).toBeVisible();
  await page.locator(`#cmenu button[data-k="${k}"]`).click();
  await expect(page.locator('#cmenu')).toHaveCount(0);
}

test('football : deux bulles et une ligne de bilan, plus de rangée de pastilles', async ({ page }) => {
  await openMatchs(page, 'pl', '364');
  await expect(season(page)).toHaveText('2026-27');
  await expect(comps(page)).toHaveText('Toutes compétitions');
  await expect(page.locator('#page .tsbar button')).toHaveCount(2);
  await expect(page.locator('#page .tssum')).toHaveText(/^\d+ matchs joués · \d+ victoires?, \d+ nuls?, \d+ défaites? · \d+ buts? marqués?, \d+ encaissés? · \d+ matchs? à venir$/);
  // le menu des saisons : la saison en cours cochée, jusqu'en 2005-06
  await season(page).click();
  const m = page.locator('#cmenu');
  await expect(m).toHaveAttribute('role', 'menu');
  await expect(season(page)).toHaveAttribute('aria-expanded', 'true');
  const items = m.locator('button[role="menuitemradio"]');
  await expect(items).toHaveCount(22);
  await expect(items.first()).toHaveText('2026-27Saison en cours');
  await expect(items.first()).toHaveAttribute('aria-checked', 'true');
  await expect(items.last()).toHaveText('2005-06');
  await expect(m.locator('[aria-checked="true"]')).toBeFocused();
  // Échap ferme le menu et rend la main à la bulle ; toucher la bulle à nouveau le referme
  await page.keyboard.press('Escape');
  await expect(m).toHaveCount(0);
  await expect(season(page)).toBeFocused();
  await expect(season(page)).not.toHaveAttribute('aria-expanded', 'true');
  await season(page).click(); await expect(m).toBeVisible();
  await season(page).click(); await expect(m).toHaveCount(0);
  // toucher ailleurs le ferme aussi
  await season(page).click(); await expect(m).toBeVisible();
  await page.locator('#page .tssum').click(); await expect(m).toHaveCount(0);
});

test('football : une saison passée, le nombre de matchs et les compétitions de chaque choix, le tour de coupe en français', async ({ page }) => {
  await openMatchs(page, 'pl', '364');
  await pick(page, season(page), '2023');
  await expect(season(page)).toHaveText('2023-24');
  await expect(page.locator('#page .tssum')).toHaveText(/^63 matchs joués · /);
  await expect(page.locator('#page .mdnow')).toHaveCount(0); // pas de « Mois en cours » dans une saison passée
  await comps(page).click();
  const it = page.locator('#cmenu button');
  await expect(it).toHaveText([
    'Toutes compétitions63 matchs',
    'Championnat38 matchs · Premier League',
    /^Coupes nationales10 matchs · (Coupe de la Ligue anglaise, FA Cup|FA Cup, Coupe de la Ligue anglaise)$/,
    'Europe10 matchs · Ligue Europa'
  ]);
  await page.locator('#cmenu button[data-k="cup"]').click();
  await expect(comps(page)).toHaveText('Coupes nationales');
  await expect(page.locator('#page .tssum')).toHaveText(/^10 matchs joués · /);
  // le dernier mois de la sélection : le quart de finale de FA Cup perdu à Manchester United
  await expect(page.locator('#page .mdnav .mdt b')).toHaveText('Mars 2024');
  await expect(page.locator('#page .tmcal .mln .st')).toHaveText(['Fin · FA Cup, Quart de finale']);
  // les tours plus anciens, mois par mois
  await page.locator('#page .mdar[data-dir="l"]').click();
  await expect(page.locator('#page .tmcal .mln .st')).toHaveText(['Fin · Coupe de la Ligue anglaise, Finale', 'Fin · FA Cup, 5e tour']);
  // les amicaux ne figurent que dans « Toutes compétitions »
  expect(await page.evaluate(() => { const p = pgTop(); return tsGames(p, D.team[p.lk + ':' + p.id]).all.filter(g => g.tsc === 'fr').length; })).toBe(5);
  // revenir à la saison en cours garde le filtre s'il y a des matchs, sinon revient à tout
  await pick(page, season(page), '2026');
  await expect(season(page)).toHaveText('2026-27');
  await expect(comps(page)).toHaveText('Coupes nationales');
});

test('NBA : la saison 2024-25, saison régulière puis playoffs', async ({ page }) => {
  await openMatchs(page, 'nba', '18');
  await expect(season(page)).toHaveText('2026-27');
  await expect(comps(page)).toHaveCount(0); // une seule famille de matchs cette saison : pas de bulle de compétitions
  await pick(page, season(page), '2025');
  await expect(season(page)).toHaveText('2024-25');
  await comps(page).click();
  await expect(page.locator('#cmenu button')).toHaveText(['Toute la saison100 matchs', 'Saison régulière82 matchs', 'Playoffs18 matchs']);
  await page.locator('#cmenu button[data-k="po"]').click();
  await expect(comps(page)).toHaveText('Playoffs');
  await expect(page.locator('#page .tssum')).toHaveText(/^18 matchs joués · \d+ victoires?, \d+ défaites? · \d+ points marqués, \d+ encaissés$/);
  await expect(page.locator('#page .tmgrid')).toBeVisible();
  const st = await page.locator('#page .tmcal .mln .st').allTextContents();
  expect(st.every(s => /NBA, Playoffs$/.test(s))).toBe(true);
});

test('NFL : la saison 2024, les tours des playoffs à la place des semaines', async ({ page }) => {
  await openMatchs(page, 'nfl', '21');
  await expect(season(page)).toHaveText('2026');
  await pick(page, season(page), '2024');
  await expect(season(page)).toHaveText('2024');
  await pick(page, comps(page), 'po');
  await expect(page.locator('#page .tmcal .tmd b')).toHaveText(['Wild card', 'Tour de division', 'Finale de conférence', 'Super Bowl']);
  await expect(page.locator('#page .tssum')).toHaveText(/^4 matchs joués · 4 victoires, 0 défaite · /);
});

for (const w of [320, 390]) {
  test(`bulles et menus à ${w} px : dans l'écran, aucun nom coupé`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 760 });
    await openMatchs(page, 'pl', '364');
    await pick(page, season(page), '2023');
    for (const b of [season(page), comps(page)]) {
      await b.click();
      const r = await page.evaluate(() => { const m = $('#cmenu').getBoundingClientRect();
        return { l: m.left, r: m.right, b: m.bottom, cut: $$('#cmenu b, #cmenu small').filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) }; });
      expect(r.l).toBeGreaterThanOrEqual(12); expect(r.r).toBeLessThanOrEqual(w - 12); expect(r.b).toBeLessThanOrEqual(760);
      expect(r.cut).toEqual([]);
      await page.keyboard.press('Escape');
    }
    const over = await page.evaluate(() => $('#page').scrollWidth - $('#page').clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
}
