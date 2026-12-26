import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Demande n° 72, partie 5 (prototype validé le 26 décembre 2026, « avec de belles interactions ») : le tableau des phases finales.
// Réponses ESPN enregistrées : les mois des playoffs NBA 2026 (Knicks champions contre les Spurs, play-in à part),
// la Ligue des champions 2025-26 (barrages à part, tableau depuis les huitièmes).
const store = (fav = FAVS) => ({ onboarded: true, fav });
const openKo = async (page, lk) => { await page.evaluate(lk => openLeague(lk, 'ko'), lk); await expect(page.locator('#page .kot .kocol').first()).toBeVisible({ timeout: 20000 }); };

test('NBA : le play-in à part, quatre tours, la finale et son vainqueur', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await openKo(page, 'nba');
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"].on, #page nav.tabs [data-act="pg-tab"][aria-selected="true"]').first()).toHaveText('Tableau');
  await expect(page.locator('#page .kocol .kohd')).toHaveText(['1er tour', 'Demi-finales de conférence', 'Finales de conférence', 'Finale NBA']);
  await expect(page.locator('#page .kocol').nth(0).locator('.koc')).toHaveCount(8);
  await expect(page.locator('#page .kocol').nth(3).locator('.koc')).toHaveCount(1);
  const fin = page.locator('#page .kocol').nth(3).locator('.koc');
  await expect(fin.locator('.kor.w .kn')).toHaveText('Knicks');
  await expect(fin.locator('.kor.out .kn')).toHaveText('Spurs');
  await expect(page.locator('#page')).toContainText('Play-in');
  await expect(page.locator('#page')).toContainText('Playoffs 2026');
});

test('la barre des tours amène au tour touché et suit le glissé', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await openKo(page, 'nba');
  const bar = page.locator('#page .kors button');
  await expect(bar).toHaveText(['1er tour', 'Demies de conf.', 'Finales de conf.', 'Finale NBA']);
  await expect(bar.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await bar.nth(2).click();
  await expect.poll(() => page.locator('#page .kot').evaluate(k => k.scrollLeft)).toBeGreaterThan(200);
  await expect(bar.nth(2)).toHaveClass(/on/);
  await page.locator('#page .kot').evaluate(k => { k.scrollLeft = 0; });
  await expect(bar.nth(0)).toHaveAttribute('aria-pressed', 'true');
});

test('le parcours de tes clubs tracé dans l’accent ; « Son parcours » éclaire une équipe et la croix rend tout', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await openKo(page, 'nba');
  // les Knicks suivis : leurs quatre séries tracées, les connecteurs des cases qu'ils ont passées aussi
  await expect(page.locator('#page .kot .koc.khl')).toHaveCount(4);
  await expect(page.locator('#page .kot .kopr.kpt, #page .kot .kopr.kpb')).toHaveCount(3);
  await expect(page.locator('#page .kot.foc')).toHaveCount(0);
  // une case ouvre ses matchs, puis « Son parcours »
  await page.locator('#page .kocol').nth(0).locator('button.koc.khl').click();
  await expect(page.locator('#sheet.on .kogm')).toHaveCount(6);
  await expect(page.locator('#sheet .kosf button')).toHaveText(['Knicks', 'Hawks']);
  await page.locator('#sheet .kosf button', { hasText: 'Hawks' }).click();
  await expect(page.locator('#sheet.on')).toHaveCount(0);
  await expect(page.locator('#page .kot.foc')).toHaveCount(1);
  await expect(page.locator('#page .kofb')).toContainText('Parcours : Hawks');
  await expect(page.locator('#page .kot .koc.khl')).toHaveCount(1);
  await expect(page.locator('#page .kot .koc.khl.kad')).toHaveCount(0); // les Hawks sont sortis au 1er tour
  await page.locator('#page .kofb button').click();
  await expect(page.locator('#page .kot.foc')).toHaveCount(0);
  await expect(page.locator('#page .kot .koc.khl')).toHaveCount(4);
});

test('un match de la feuille ouvre son centre de match', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await openKo(page, 'nba');
  await page.locator('#page .kocol').nth(3).locator('button.koc').click();
  await expect(page.locator('#sheet.on h2')).toHaveText(/Knicks|Spurs/);
  await expect(page.locator('#sheet .kogm')).toHaveCount(5);
  await page.locator('#sheet .kogm [data-act="ko-m"]').first().click();
  await expect(page.locator('#sheet.on')).toHaveCount(0);
  await expect(page.locator('#match.on, #match.open, #match[aria-hidden="false"]').first()).toBeVisible({ timeout: 15000 });
});

test('mode sans spoiler : ni score ni vainqueur, les tours suivants restent « Qualifié masqué », puis « Révéler le tableau »', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await page.evaluate(() => { S.spoiler.nba = true; });
  await openKo(page, 'nba');
  await expect(page.locator('#page .kot .kor.w')).toHaveCount(0);
  await expect(page.locator('#page .kocol').nth(3)).toContainText('Qualifié masqué');
  await page.locator('#page [data-act="ko-rev"]').click();
  await expect(page.locator('#page .kocol').nth(3).locator('.kor.w .kn')).toHaveText('Knicks');
});

test('Ligue des champions : les barrages à part, le tableau depuis les huitièmes', async ({ page }) => {
  await boot(page, { store: store([...FAVS, 'L:ucl']) }); await homeReady(page);
  await openKo(page, 'ucl');
  await expect(page.locator('#page .kot.cup')).toHaveCount(1);
  await expect(page.locator('#page .kocol .kohd')).toHaveText(['Huitièmes de finale', 'Quarts de finale', 'Demi-finales', 'Finale']);
  await expect(page.locator('#page .kocol').nth(0).locator('.koc')).toHaveCount(8);
  await expect(page.locator('#page')).toContainText('Barrages');
  await expect(page.locator('#page .kocol').nth(3).locator('.kor.w .kn')).toHaveText('PSG');
});

test('accueil de la NBA : la boîte Tableau et « Le tableau complet »', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await page.locator('#v-home .comps .spt[data-k="nba"]').click();
  const box = page.locator('#v-home .lbx', { has: page.locator('.kot') });
  await expect(box).toHaveCount(1, { timeout: 20000 });
  await expect(box).toContainText('Playoffs 2026');
  await box.locator('[data-act="ko-all"]').click();
  await expect(page.locator('#page .kocol .kohd').first()).toHaveText('1er tour');
});

for (const w of [320, 390]) {
  test(`tableau à ${w} px : aucun nom coupé, rien ne déborde de la page`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page, { store: store([...FAVS, 'L:ucl']) }); await homeReady(page);
    for (const lk of ['nba', 'ucl']) {
      await openKo(page, lk);
      const bad = await page.evaluate(() => [...document.querySelectorAll('#page .koc .kn')].filter(e => e.scrollWidth > e.clientWidth + 1 || /…/.test(e.textContent)).map(e => e.textContent));
      expect(bad).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await page.evaluate(() => pgBack());
    }
  });
}
