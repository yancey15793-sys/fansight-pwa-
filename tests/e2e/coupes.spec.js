import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Coupes et WNBA (validées le 21 décembre 2026, prototype). Une coupe avance tour par tour (« 32es de finale ») ;
// sous un match, une ligne dit l'aller, le retour et son cumul, ou le qualifié aux tirs au but. Une coupe nationale
// n'a ni classement ni joueurs : « Encore en course » les remplace. Les coupes d'Europe ont leur phase de ligue,
// une journée à la fois. Hors saison, la WNBA annonce la reprise et montre le classement final de la saison passée.
// Données de ces compétitions enregistrées le 21 décembre 2026 (horloge des tests : 17 décembre).
const store = (x = {}) => ({ onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl', 'L:cdf', 'L:wnba', 'L:uel'], ...x });
const pick = async (page, k) => { await page.locator(`#v-home .comps .spt[data-k="${k}"]`).click(); await expect(page.locator('#v-home .lhh h1')).toBeVisible(); };
const notCut = (page, sel) => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()), sel);

test('Coupe de France : le tour en titre, tirs au but sous le match, Encore en course, ni classement ni joueurs', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'cdf');
  await expect(page.locator('#lhm')).toHaveText('32es de finale', { timeout: 15000 });
  await expect(page.locator('#v-home .lbx.aff .mln')).toHaveCount(1);
  await page.locator('#v-home .lbx.aff .afx').click();
  await expect(page.locator('#v-home .afx')).toHaveText(/Masquer/);
  const rows = page.locator('#v-home .afl .mdrow'); await expect(rows).toHaveCount(32);
  await expect(page.locator('#v-home .afl .mdrow .cn').filter({ hasText: /^.+ qualifié aux tirs au but \(\d+-\d+\)$/ }).first()).toBeVisible();
  // Encore en course : les qualifiés du tour, en tuiles sans lien ; un club sans logo garde ses initiales
  const al = page.locator('section[aria-labelledby="lha2"]');
  await expect(al.locator('h2')).toHaveText('Encore en course');
  await expect(al.locator('.bxsub')).toHaveText(/^Après les 32es de finale · \d+ clubs$/);
  expect(await al.locator('.lhcl .it').count()).toBeGreaterThan(10);
  await expect(al.locator('button')).toHaveCount(0);
  await expect(page.locator('#v-home .lhtab, #v-home .plr')).toHaveCount(0);
  // tour précédent
  await page.locator('#v-home .lhar .mdar[data-dir="l"]').click();
  await expect(page.locator('#lhm')).toHaveText('8e tour', { timeout: 15000 });
  // page complète : Matchs et Actus seulement
  await page.locator('#v-home .lhh [data-act="page-league"]').click();
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Matchs', 'Actus']);
});

test('Ligue Europa : phase de ligue une journée à la fois, puis les tours ; classement de la phase de ligue', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'uel');
  await expect(page.locator('#lhm')).toHaveText(/^\de journée$/, { timeout: 20000 });
  await expect(page.locator('section[aria-labelledby="lhm"] .bxsub')).toHaveText(/^Phase de ligue · /);
  await expect(page.locator('#v-home .lhtab .lhr:not(.hd)').first()).toBeVisible({ timeout: 15000 });
  await page.locator('#v-home .lbx.aff .afx').click(); // les flèches viennent avec la liste dépliée
  for (let i = 0; i < 4 && !/Barrages/.test(await page.locator('#lhm').textContent()); i++) {
    await page.locator('#v-home .lhar .mdar[data-dir="r"]').click(); await page.waitForTimeout(600);
  }
  await expect(page.locator('#lhm')).toHaveText('Barrages', { timeout: 15000 });
});

test('feuille des compétitions : les coupes rangées sous le football', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await page.locator('#v-home .comps .spt.add').click();
  const cups = page.locator('#sheet .cpsp').filter({ has: page.locator('.eyebrow', { hasText: /^Coupes$/ }) });
  await expect(cups.locator('.cprow b')).toHaveText(['Ligue des champions', 'Ligue Europa', 'Ligue Conférence', 'Coupe de France', 'FA Cup', 'Coupe de la Ligue anglaise', 'Copa del Rey', 'Coupe d’Allemagne', 'Coupe d’Italie']);
  await expect(page.locator('#sheet .cpsp').filter({ has: page.locator('.eyebrow', { hasText: /^Basket$/ }) }).locator('.cprow b')).toHaveText(['NBA', 'WNBA']);
});

test('WNBA hors saison : la reprise annoncée, le classement final de la saison passée', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'wnba');
  await expect(page.locator('#lhm')).toHaveText(/ mai$/, { timeout: 15000 });
  await expect(page.locator('section[aria-labelledby="lhm"] .bxsub')).toHaveText(/Reprise de la saison/);
  await expect(page.locator('section[aria-labelledby="lht"] .bxsub')).toHaveText('Saison 2026, classement final', { timeout: 15000 });
  await expect(page.locator('section[aria-labelledby="lht"] .lhseg button')).toHaveText(['Est', 'Ouest']);
});

for (const w of [320, 390]) {
  test(`coupes à ${w} px : aucun nom coupé, aucun nom sur les chiffres du classement`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page, { store: store() }); await homeReady(page);
    for (const k of ['cdf', 'uel']) {
      await pick(page, k);
      await expect(page.locator('#v-home .lbx.aff .mln')).toHaveCount(1, { timeout: 20000 });
      await page.waitForTimeout(500);
      expect(await notCut(page, '#v-home .mln .nm, #v-home .mln .st, #v-home .lhcl .nm, #v-home .bxh h2, #v-home .lhr .n > span:not(.lg)'), k).toEqual([]);
    }
    // Ligue Europa : 36 clubs, des noms longs (Bournemouth) ; chaque nom finit avant la première colonne de chiffres
    await expect(page.locator('#v-home .lhtab .lhr:not(.hd)').first()).toBeVisible({ timeout: 15000 });
    const over = await page.evaluate(() => [...document.querySelectorAll('#v-home .lhtab .lhr:not(.hd)')].filter(r => { const n = r.querySelector('.n > span:not(.lg)'); const c = [...r.querySelectorAll('.c')].find(x => x.offsetParent); return n && c && n.getBoundingClientRect().left + n.scrollWidth > c.getBoundingClientRect().left + 1; }).map(r => r.textContent));
    expect(over).toEqual([]);
  });
}

// Depuis le 21 décembre 2026 (demande n° 25) : une coupe nationale suivie rejoint la bulle de son championnat,
// qui porte un chevron ; la boîte de choix ouvre la page de cette seule compétition.
test('coupes nationales rattachées à leur ligue : une bulle à chevron, la boîte de choix ouvre la coupe', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl', 'L:fac', 'L:efl', 'L:l1', 'L:cdf'] } }); await homeReady(page);
  const pills = page.locator('#v-home .comps .spt[data-k]:not([data-k="all"])');
  await expect(page.locator('#v-home .comps .spt[data-k="fac"], #v-home .comps .spt[data-k="efl"], #v-home .comps .spt[data-k="cdf"]')).toHaveCount(0);
  await expect(pills.locator('.chv')).toHaveCount(2);
  const pl = page.locator('#v-home .comps .spt[data-g="pl"]');
  await pl.locator('.chv').click();
  const menu = page.locator('#cmenu');
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute('role', 'menu');
  await expect(menu.locator('button b')).toHaveText(['Premier League', 'FA Cup', 'Coupe de la Ligue anglaise']);
  await expect(menu.locator('button small')).toHaveText(['Championnat', 'Coupe nationale', 'Coupe nationale']);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  // la Ligue 1 et la Coupe de France : choisir la coupe ouvre sa page, la bulle la garde
  await page.locator('#v-home .comps .spt[data-g="l1"] .chv').click();
  await menu.locator('[data-k="cdf"]').click();
  await expect(menu).toHaveCount(0);
  await expect(page.locator('#v-home .lhh h1')).toHaveText('Coupe de France');
  await expect(page.locator('#v-home .comps .spt[data-g="l1"]')).toHaveAttribute('data-k', 'cdf');
  await expect(page.locator('#v-home .comps .spt[data-g="l1"]')).toHaveClass(/\bon\b/);
  // la boîte rouverte coche la compétition affichée
  await page.locator('#v-home .comps .spt[data-g="l1"] .chv').click();
  await expect(menu.locator('[aria-checked="true"]')).toHaveAttribute('data-k', 'cdf');
});
