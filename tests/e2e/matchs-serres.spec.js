import { test, expect, boot, homeReady, FAVS, clubTab, method } from '../support/fixtures.js';

// N° 1 de la liste du 29 décembre 2026 au soir : « Les matchs serrés » (fonctions `ms…`, `teamClose`).
// Dans l'onglet Stats d'un club, son bilan quand l'écart final est petit, comparé au reste de ses matchs et à la saison dernière.
// Mêmes calendriers que le rythme de la saison (rythme.spec.js) ; horloge au 17 décembre 2026, les matchs d'après ne comptent pas.
const box = page => page.locator('#page section[aria-labelledby="msb"]');
const club = async (page, lk, id) => {
  await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]);
  await clubTab(page, 'stats');
  await expect(box(page).locator('.ryln, .lhempty')).toBeVisible({ timeout: 20000 });
};
const rows = page => box(page).locator('.mst tbody tr').evaluateAll(l => l.map(r => [...r.children].map(c => c.textContent.replace(/\u2011/g, '-')).join(' | ')));

test('Knicks : 5 points ou moins, le reste, la saison dernière, la prolongation', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await boot(page); await homeReady(page); await club(page, 'nba', '18');
  await expect(box(page).locator('.bxsub')).toHaveText('NBA 2026-27');
  await expect(box(page).locator('.ryln')).toHaveText('Moins de réussite quand c’est serré : 4 victoires sur 9, contre 11 sur 18 le reste du temps.');
  await expect(box(page).locator('.slc b')).toHaveText(['44 %', '61 %']);
  await expect(box(page).locator('.mst tbody tr')).toHaveCount(3, { timeout: 15000 });
  await expect(box(page).locator('.mst thead th')).toHaveText(['2026-27', '2025-26']);
  expect(await rows(page)).toEqual(['5 points ou moins | 4-5 | 11-5', 'Plus de 5 points | 11-7 | 42-24', 'En prolongation | 1-0 | 1-1']);
  // la frise : un trait par match, les serrés ressortent ; la légende montre d'abord le dernier match serré
  await expect(box(page).locator('.rvfx>span')).toHaveCount(27);
  await expect(box(page).locator('.rvfx i.t')).toHaveCount(9);
  await expect(box(page).locator('.rvfx i.a')).toHaveCount(15);
  await expect(box(page).locator('.rvfc .dum')).toHaveCount(1);
  // glisser le doigt : la légende suit
  await box(page).locator('.rvf').scrollIntoViewIfNeeded();
  const r = await box(page).locator('.rvfx').boundingBox();
  await page.mouse.move(r.x + 2, r.y + r.height / 2); await page.mouse.down(); await page.mouse.up();
  await expect(box(page).locator('.rvf')).toHaveClass(/\bon\b/);
  await expect(box(page).locator('.rvfx>span').first()).toHaveClass('s');
  await expect(box(page).locator('.rvfc .dum small')).toContainText('oct. 2026');
  // la liste des matchs serrés, du plus récent au plus ancien
  await box(page).locator('.srh', { hasText: 'Les 9 matchs serrés' }).click();
  await expect(box(page).locator('.srfg .fc')).toHaveCount(9);
  await method(box(page)); await expect(box(page).locator('.bxs')).toContainText('Un match est serré quand il finit à 5 points d’écart ou moins.');
  await expect(box(page).locator('.bxs')).toContainText('ce bilan ne prédit rien');
  // après la saison en chiffres et son évolution
  const ts = await page.locator('#page .lbx h2').allTextContents();
  expect(ts[ts.indexOf('Les matchs serrés') - 1]).toBe('L’évolution');
  expect(errs).toEqual([]);
});

test('Liverpool : un but d’écart, les nuls comptés à part', async ({ page }) => {
  await boot(page); await homeReady(page); await club(page, 'pl', '364');
  await expect(box(page).locator('.ryln')).toHaveText('Plus de réussite quand un but fait la différence : 3 victoires sur 4, contre 4 sur 6 avec un écart plus large.');
  await expect(box(page).locator('.mst tbody tr')).toHaveCount(3, { timeout: 15000 });
  await expect(box(page).locator('.mst thead th')).toHaveCount(2);
  expect(await rows(page)).toEqual(['Un but d’écart | 3-1 | 9-9', 'Deux buts ou plus | 4-2 | 8-3', 'Matchs nuls | 5 | 9']);
  await expect(box(page).locator('.rvfx i.n')).toHaveCount(5);
  await method(box(page)); await expect(box(page).locator('.bxs')).toContainText('Les nuls sont comptés à part.');
});

test('un club promu (Hull) : une seule colonne, sans la saison dernière', async ({ page }) => {
  await boot(page); await homeReady(page); await club(page, 'pl', '306');
  await expect(box(page).locator('.mst thead th')).toHaveText(['2026-27']);
});

test('mode sans spoiler : le bilan est caché, Révéler le montre', async ({ page }) => {
  await boot(page, { store: { fav: FAVS, onboarded: true, comp: 'all', spo0: 1, spoiler: { 'L:nba': true, nba: true } } }); await homeReady(page);
  await club(page, 'nba', '18');
  await expect(box(page).locator('.lhempty')).toContainText('Résultats masqués');
  await expect(box(page).locator('.slc, .rvf')).toHaveCount(0);
  await box(page).locator('[data-act="ry-rev"]').click();
  await expect(box(page).locator('.slc')).toHaveCount(1);
});
