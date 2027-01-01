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
  await expect(page.locator('#v-home .lcf > .pfg .pfm')).toHaveCount(1);
  const more = page.locator('#v-home [data-act="pt-o"][data-k="lc:cdf"]'); await expect(more).toHaveText('Les 32 matchs'); await more.click(); await expect(more).toHaveText('Réduire');
  await expect(page.locator('#v-home .lcf .lcm')).toHaveCount(31); // et le premier, en grand
  await expect(page.locator('#v-home .lcm .cn').filter({ hasText: /^.+ qualifié aux tirs au but \(\d+-\d+\)$/ }).first()).toBeVisible();
  // Encore en course : les qualifiés du tour, sans lien ; un club sans logo garde ses initiales ; douze d'abord, tous d'un geste
  const al = page.locator('section[aria-labelledby="lha2"]');
  await expect(al.locator('h2')).toHaveText('Encore en course');
  await expect(al.locator('.lcsu')).toHaveText('Après les 32es de finale, 32 clubs');
  await expect(al.locator('.it')).toHaveCount(12); await al.locator('[data-act="pt-o"]').click(); await expect(al.locator('.it')).toHaveCount(32);
  await expect(al.locator('.it button, button.it')).toHaveCount(0);
  await expect(page.locator('#v-home .lct, #v-home .lhtab, #v-home .lcbs')).toHaveCount(0);
  // tour précédent
  await page.locator('#v-home .lhar .mdar[data-dir="l"]').click();
  await expect(page.locator('#lhm')).toHaveText('8e tour', { timeout: 15000 });
  // page complète : Matchs, Actus et le Tableau des phases finales, ni classement ni joueurs
  await page.locator('#v-home .lhh [data-act="page-league"]').click();
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Matchs', 'Actus', 'Tableau']);
});

test('Ligue Europa : phase de ligue une journée à la fois, puis les tours ; classement de la phase de ligue', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'uel');
  await expect(page.locator('#lhm')).toHaveText(/^\de journée$/, { timeout: 20000 });
  await expect(page.locator('section[aria-labelledby="lhm"] .lcj p')).toHaveText(/^Phase de ligue · /);
  await expect(page.locator('#v-home .lct .lcrw:not(.hd)').first()).toBeVisible({ timeout: 15000 });
  for (let i = 0; i < 4 && !/Barrages/.test(await page.locator('#lhm').textContent()); i++) {
    await page.locator('#v-home .lhar .mdar[data-dir="r"]').click(); await page.waitForTimeout(600);
  }
  await expect(page.locator('#lhm')).toHaveText('Barrages', { timeout: 15000 });
});

test('feuille des compétitions : les coupes rangées sous le football', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await page.locator('#v-home .comps .spt.add').click();
  const cups = page.locator('#sheet .cpsp').filter({ has: page.locator('.eyebrow', { hasText: /^Coupes$/ }) });
  await expect(cups.locator('.cprow b')).toHaveText(['Ligue des champions', 'Ligue Europa', 'Ligue Conférence', 'Coupe de France', 'FA Cup', 'Coupe de la Ligue anglaise', 'Copa del Rey', 'Coupe d’Allemagne', 'Coupe d’Italie', // puis les coupes de la MLS, du Brésil et de l'Arabie saoudite (demande n° 72, partie 3)
    'US Open Cup', 'Leagues Cup', 'Coupe des champions de la Concacaf', 'Coupe du Brésil', 'Copa Libertadores', 'Copa Sudamericana', 'Coupe du Roi saoudienne', 'Ligue des champions de l’AFC', 'AFC Champions League Two']);
  await expect(page.locator('#sheet .cpsp').filter({ has: page.locator('.eyebrow', { hasText: /^Basket$/ }) }).locator('.cprow b')).toHaveText(['NBA', 'WNBA', 'NCAA']);
});

test('WNBA hors saison : la reprise annoncée, le classement final de la saison passée', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'wnba');
  await expect(page.locator('#lhm')).toHaveText(/ mai$/, { timeout: 15000 });
  await expect(page.locator('section[aria-labelledby="lhm"] .lcj p')).toHaveText(/Reprise de la saison/);
  await expect(page.locator('section[aria-labelledby="lht"] .bxsub')).toHaveText('Saison 2026, classement final', { timeout: 15000 });
  await expect(page.locator('section[aria-labelledby="lht"] .lcsg button')).toHaveText(['Est', 'Ouest']);
});

for (const w of [320, 390]) {
  test(`coupes à ${w} px : aucun nom coupé, aucun nom sur les chiffres du classement`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page, { store: store() }); await homeReady(page);
    for (const k of ['cdf', 'uel']) {
      await pick(page, k);
      await expect(page.locator('#v-home .lcf > .pfg .pfm')).toHaveCount(1, { timeout: 20000 });
      await page.waitForTimeout(500);
      expect(await notCut(page, '#v-home .lhh h1, #v-home .lbx h2:not(.sr), #v-home .lc .nm, #v-home .lcnm, #v-home .lcrw b, #v-home .lhr .n > span:not(.lg)'), k).toEqual([]);
    }
    // Ligue Europa : 36 clubs, des noms longs (Bournemouth) ; chaque nom finit avant la première colonne de chiffres
    await expect(page.locator('#v-home .lct .lcrw:not(.hd)').first()).toBeVisible({ timeout: 15000 });
    const over = await page.evaluate(() => [...document.querySelectorAll('#v-home .lct .lcrw:not(.hd)')].filter(r => { const n = r.querySelector('b'); const c = [...r.querySelectorAll('.c')].find(x => x.offsetParent); return n && c && n.getBoundingClientRect().left + n.scrollWidth > c.getBoundingClientRect().left + 1; }).map(r => r.textContent));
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

// Demande n° 32 (22 décembre 2026) : les supercoupes, suivies à part, rejoignent la bulle de leur championnat
// (la Supercoupe de l'UEFA et la Coupe intercontinentale, celle de la Ligue des champions). Un match par an
// (trois en Espagne) : « Finale » en titre, « Vainqueur » une fois jouée, ni classement ni joueurs.
// Données enregistrées le 22 décembre 2026 (horloge des tests : 17 décembre).
const supStore = () => ({ onboarded: true, spo0: 1, fav: ['C:psg', 'L:l1', 'L:tdc', 'L:ll', 'L:sce', 'L:sa', 'L:sci', 'L:ucl', 'L:sue', 'L:fci'] });
const openIn = async (page, g, k) => {
  await page.locator(`#v-home .comps .spt[data-g="${g}"] .chv`).click();
  await page.locator(`#cmenu [data-k="${k}"]`).click();
  await expect(page.locator('#v-home .lhh h1')).toHaveText(await page.evaluate(k => LEAGUES[k].name, k));
};

test('supercoupes : dans la bulle de leur championnat ou de la Ligue des champions, avec leur nature', async ({ page }) => {
  await boot(page, { store: supStore() }); await homeReady(page);
  await expect(page.locator('#v-home .comps .spt[data-k="tdc"], #v-home .comps .spt[data-k="sce"], #v-home .comps .spt[data-k="sci"], #v-home .comps .spt[data-k="sue"], #v-home .comps .spt[data-k="fci"]')).toHaveCount(0);
  const menu = page.locator('#cmenu');
  await page.locator('#v-home .comps .spt[data-g="l1"] .chv').click();
  await expect(menu.locator('button b')).toHaveText(['Ligue 1', 'Trophée des champions']);
  await expect(menu.locator('button small')).toHaveText(['Championnat', 'Supercoupe']);
  await page.keyboard.press('Escape');
  await page.locator('#v-home .comps .spt[data-g="ucl"] .chv').click();
  await expect(menu.locator('button b')).toHaveText(['Ligue des champions', 'Supercoupe de l’UEFA', 'Coupe intercontinentale']);
  await expect(menu.locator('button small')).toHaveText(['Coupe d’Europe', 'Compétition internationale', 'Compétition internationale']);
  await page.keyboard.press('Escape');
  // la feuille : une section Supercoupes sous les Coupes, qui ne bougent pas
  await page.locator('#v-home .comps .spt.add').click();
  const sec = t => page.locator('#sheet .cpsp').filter({ has: page.locator('.eyebrow', { hasText: new RegExp(`^${t}$`) }) });
  await expect(sec('Supercoupes').locator('.cprow b')).toHaveText(['Trophée des champions', 'Community Shield', 'Supercoupe d’Espagne', 'Supercoupe d’Allemagne', 'Supercoupe d’Italie', 'Supercoupe de l’UEFA', 'Coupe intercontinentale', 'Recopa Sudamericana']);
  await expect(sec('Coupes').locator('.cprow b')).toHaveCount(18);
});

test('Trophée des champions : la finale jouée et son vainqueur, ni classement ni actus en attente', async ({ page }) => {
  await boot(page, { store: supStore() }); await homeReady(page);
  await openIn(page, 'l1', 'tdc');
  await expect(page.locator('#lhm')).toHaveText('Finale', { timeout: 15000 });
  await expect(page.locator('section[aria-labelledby="lhm"] .lcj p')).toHaveText('Dimanche 16 août');
  await expect(page.locator('#v-home .lcf > .pfg .pfm')).toHaveCount(1);
  await expect(page.locator('#v-home .lcf > .pfg .pfm')).toContainText('PSG');
  await expect(page.locator('#v-home .lcf > .pfg .pfm')).toContainText('Lens');
  const al = page.locator('section[aria-labelledby="lha2"]');
  await expect(al.locator('h2')).toHaveText('Vainqueur', { timeout: 15000 });
  await expect(al.locator('.it')).toHaveCount(1);
  await expect(al.locator('.it')).toContainText('Lens'); // Lens 1-0 PSG, le 16 août
  await expect(page.locator('#v-home .lct, #v-home .lhtab, #v-home .lcbs')).toHaveCount(0);
  // le chargement fini, une boîte sans données disparaît au lieu de rester en squelette
  await expect(page.locator('#v-home .lhhero.skel')).toHaveCount(0, { timeout: 15000 });
  await page.locator('#v-home .lhh [data-act="page-league"]').click();
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Matchs', 'Actus']);
});

test('Supercoupe d’Espagne : les demi-finales de février, quatre clubs encore en course', async ({ page }) => {
  await boot(page, { store: supStore() }); await homeReady(page);
  await openIn(page, 'll', 'sce');
  await expect(page.locator('#lhm')).toHaveText('Demi-finales', { timeout: 20000 });
  await expect(page.locator('section[aria-labelledby="lhm"] .lcj p')).toHaveText(/févr\. · Prochaine$/);
  await expect(page.locator('#v-home .lcf > .pfg .pfm')).toHaveCount(1);
  const al = page.locator('section[aria-labelledby="lha2"]');
  await expect(al.locator('h2')).toHaveText('Encore en course', { timeout: 15000 });
  await expect(al.locator('.it')).toHaveCount(4);
});

test('Supercoupe d’Italie : la finale à venir, l’avant-match sans pastille vide pour une compétition sans logo', async ({ page }) => {
  await boot(page, { store: supStore() }); await homeReady(page);
  await openIn(page, 'sa', 'sci');
  await expect(page.locator('#lhm')).toHaveText('Finale', { timeout: 15000 });
  await expect(page.locator('section[aria-labelledby="lhm"] .lcj p')).toHaveText('Mardi 22 décembre · Prochaine');
  await expect(page.locator('section[aria-labelledby="lha2"] .it')).toHaveCount(2, { timeout: 15000 });
  await page.locator('#v-home .lcf > .pfg .pfm').click();
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
  const row = page.locator('#match .amr').filter({ hasText: 'Compétition' });
  await expect(row).toContainText('Supercoupe d’Italie', { timeout: 15000 });
  await expect(row.locator('.amlg')).toHaveCount(0);
  await expect(row.locator('small')).toHaveText('Finale'); // le tour sous la compétition
});

for (const w of [320, 390]) {
  test(`supercoupes à ${w} px : aucun nom coupé`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page, { store: supStore() }); await homeReady(page);
    for (const [g, k] of [['l1', 'tdc'], ['ll', 'sce'], ['sa', 'sci'], ['ucl', 'sue'], ['ucl', 'fci']]) {
      await openIn(page, g, k);
      await expect(page.locator('#v-home .lcf > .pfg .pfm')).toHaveCount(1, { timeout: 20000 });
      await page.waitForTimeout(500);
      expect(await notCut(page, '#v-home .lhh h1, #v-home .lbx h2:not(.sr), #v-home .lc .nm, #v-home .lcnm, #v-home .lcrw b, #v-home .lhr .n > span:not(.lg)'), k).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), k).toBeLessThanOrEqual(w);
    }
  });
}
