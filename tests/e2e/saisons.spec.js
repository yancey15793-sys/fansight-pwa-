import { test, expect, boot } from '../support/fixtures.js';

/* Onglet Saisons d'un club et page d'une saison (demande n° 74, partie 3) : une ligne par saison
   (le rang final en championnat, les points ou le bilan), huit à la fois ; une saison ouvre sa page
   (bilan, coupes ou playoffs, moments signés FanSight, courbe, classement final).
   Données : le classement de la ligue ?season=AAAA, le calendrier toutes compétitions du club. */

async function openTab(page, lk, id, opt) {
  await boot(page, opt);
  await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]);
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="sea"]').click();
  await expect(page.locator('#page .ssr').first()).toBeVisible({ timeout: 15000 });
}
async function openSeason(page, lk, id, y, opt) {
  await openTab(page, lk, id, opt);
  await page.locator(`#page .ssr[data-k="${y}"]`).click();
  await expect(page.locator('#page .ssh')).toBeVisible({ timeout: 15000 });
}
const row = (page, y) => page.locator(`#page .ssr[data-k="${y}"]`);
const cells = page => page.locator('#page .lbx').filter({ hasText: 'Le bilan' }).locator('.sgrid > div');

test('l’onglet Saisons : après Stats, huit saisons puis les plus anciennes', async ({ page }) => {
  await openTab(page, 'pl', '364');
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Aperçu', 'Actus', 'Matchs', 'Classement', 'Effectif', 'Stats', 'Saisons']);
  await expect(page.locator('#page .ssr')).toHaveCount(8);
  await expect(row(page, '2026').locator('span').first()).toHaveText('2026-27En cours');
  await expect(row(page, '2023')).toHaveText('2023-243e82 pts');
  await expect(row(page, '2019')).toHaveText('2019-201er99 pts');
  await page.locator('#page [data-act="ss-more"]').click();
  await expect(page.locator('#page .ssr')).toHaveCount(16);
  await expect(page.locator('#page .ssr').last()).toHaveAttribute('data-k', '2011');
});

test('une saison passée : le bilan, les coupes et leur tour, les moments, la courbe, le classement final', async ({ page }) => {
  await openSeason(page, 'pl', '364', '2023');
  await expect(page.locator('#page .ssh .eyebrow')).toHaveText('Saison 2023-24');
  await expect(page.locator('#page .ssh h1')).toHaveText('Liverpool');
  await expect(cells(page)).toHaveText(['3eau classement', '82points', '24-10-4V-N-D', '86:41buts pour et contre', '38matchs joués', '+45différence']);
  const cups = page.locator('#page .lbx').filter({ hasText: 'Les coupes' }).locator('.ssr');
  await expect(cups).toHaveText(['Ligue EuropaQuart de finale10 matchs', 'Coupe de la Ligue anglaiseVainqueur6 matchs', 'FA CupQuart de finale4 matchs']);
  await expect(cups.nth(1).locator('b')).toHaveClass('sswin');
  const mo = page.locator('#page .ssmo');
  await expect(mo.locator('.eyebrow')).toHaveText(['La plus large victoire', 'La plus large défaite', 'La plus longue série sans défaite', 'Le meilleur mois', 'Le mois le plus difficile']);
  // la plus large défaite (demande n° 76) : le 0-3 contre l'Atalanta, en quart de finale aller de la Ligue Europa
  await expect(mo.nth(1)).toContainText('0 – 3'); await expect(mo.nth(1)).toContainText('Atalanta');
  await expect(mo.nth(2).locator('p').last()).toHaveText('11 matchs de suite, du 17 décembre 2023 au 31 janvier 2024');
  await expect(mo.nth(3).locator('p').last()).toHaveText('Janvier 2024 : 9 points sur 9 (3 victoires)');
  await expect(page.locator('#page .lbx').filter({ hasText: 'Les moments' })).toContainText('Calcul FanSight');
  await expect(page.locator('#page .rybx svg')).toBeVisible();
  const tbl = page.locator('#page .lbx').filter({ hasText: 'Le classement final' });
  await expect(tbl.locator('button.strow')).toHaveCount(5);
  await tbl.locator('[data-act="ss-all"]').click();
  await expect(page.locator('#page .lbx').filter({ hasText: 'Le classement final' }).locator('button.strow')).toHaveCount(20);
});

test('une coupe ouvre l’onglet Matchs sur cette saison et cette famille de compétitions', async ({ page }) => {
  await openSeason(page, 'pl', '364', '2023');
  await page.locator('#page .lbx').filter({ hasText: 'Les coupes' }).locator('.ssr[data-k="cup"]').first().click();
  await expect(page.locator('#page .tsb[data-g="ts"]')).toHaveText('2023-24');
  await expect(page.locator('#page .tsb[data-g="tsf"]')).toHaveText('Coupes nationales');
  await expect(page.locator('#page nav.tabs [aria-selected="true"], #page nav.tabs .on').first()).toHaveText('Matchs');
});

test('NBA et NFL : le parcours en playoffs, le pourcentage de victoires', async ({ page }) => {
  await openSeason(page, 'nba', '18', '2025');
  await expect(page.locator('#page .ssh .eyebrow')).toHaveText('Saison 2024-25');
  await expect(cells(page).first()).toHaveText('3eau classement');
  await expect(cells(page).nth(2)).toHaveText('51-31V-D');
  await expect(page.locator('#page .lbx').filter({ hasText: 'Les playoffs' }).locator('.ssr')).toHaveText('ParcoursFinale de conférence18 matchs');
  await openSeason(page, 'nfl', '21', '2024');
  await expect(cells(page).nth(1)).toHaveText('.824% de victoires');
  await expect(page.locator('#page .lbx').filter({ hasText: 'Les playoffs' }).locator('.ssr')).toHaveText('ParcoursChampion4 matchs');
});

test('un club monté depuis : la saison trouvée dans la division du dessous', async ({ page }) => {
  await openSeason(page, 'pl', '357', '2019');
  await expect(page.locator('#page .lbx').filter({ hasText: 'Le bilan' }).locator('.bxsub')).toHaveText('Championship · classement final');
  await expect(cells(page).first()).toHaveText('1erau classement');
  await expect(cells(page).nth(1)).toHaveText('93points');
});

test('mode sans spoiler : la saison en cours reste masquée, les saisons passées se lisent', async ({ page }) => {
  await openTab(page, 'pl', '364', { store: { onboarded: true, spo0: 1, spoiler: { pl: true } } });
  await row(page, '2026').click();
  await expect(page.locator('#page .lhempty b')).toHaveText('Saison masquée');
  await page.locator('#page [data-act="pg-back"]').first().click();
  await row(page, '2023').click();
  await expect(cells(page).nth(1)).toHaveText('82points');
  await expect(page.locator('#page .ssmo').first()).toContainText('6 – 1');
});

test('de l’Aperçu à l’onglet Saisons par la ligne du rythme : chaque saison ouvre sa page', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => openTeam('pl', '364'));
  // l'Aperçu n'a plus d'Historique : ses trois lignes sont dans l'onglet Saisons, avec toutes les autres
  const ry = page.locator('#page .knbx [data-v="ryb"]'); await expect(ry).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#page .ssr')).toHaveCount(0);
  await ry.click();
  await expect(page.locator('#page nav.tabs [data-k="sea"]')).toHaveAttribute('aria-pressed', 'true');
  const h = page.locator('#page .ssr[data-act="ss-open"][data-k="2025"]');
  await expect(h).toBeVisible({ timeout: 15000 });
  const y = await h.getAttribute('data-k');
  await h.click();
  await expect(page.locator('#page .ssh .eyebrow')).toHaveText(new RegExp('^Saison ' + y + '-'));
});

for (const w of [320, 390]) {
  test(`saisons à ${w} px : rien ne déborde, aucun nom coupé`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 760 });
    await openSeason(page, 'pl', '364', '2023');
    const r = await page.evaluate(() => ({ over: $('#page').scrollWidth - $('#page').clientWidth,
      cut: $$('#page .ssr span, #page .ssr b, #page .ssmo p, #page .sgrid small').filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) }));
    expect(r.over).toBeLessThanOrEqual(0);
    expect(r.cut).toEqual([]);
  });
}
