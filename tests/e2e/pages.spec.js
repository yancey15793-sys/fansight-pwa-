import { test, expect, boot, homeReady } from '../support/fixtures.js';

test('une tuile du rail ouvre l\'histoire du club, puis « Page du club » sa page, avec ses onglets', async ({ page }) => {
  await boot(page);
  await page.waitForFunction(() => D.days[TODAY()] && !D.nxP, null, { timeout: 15000 });
  await page.locator('#v-home [data-act="filter"][data-fi="C:liv"]').click();
  // sans histoire (ni direct, ni résultat, ni actu du jour), la tuile ouvre directement la page
  if (await page.evaluate(() => storySlides('liv').length)) await page.locator('#story [data-act="st-club"]').click();
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page .pgbar')).toBeVisible();
  const tabs = await page.locator('#page .tabs [data-act="pg-tab"]').allTextContents();
  expect(tabs).toEqual(['Aperçu', 'Actus', 'Matchs', 'Classement', 'Effectif']); // Actus en deuxième depuis la demande n° 28
  await expect(page.locator('#page')).toContainText('Liverpool');
  await page.locator('#page .tabs [data-act="pg-tab"][data-k="table"]').click();
  await expect(page.locator('#page')).toContainText('Arsenal'); // le classement de Premier League est chargé
  await page.locator('#page [data-act="pg-back"]').click();
  await expect(page.locator('#page')).not.toHaveClass(/\bon\b/);
});

test('la page de ligue s\'ouvre sur le jour de matchs en cours (onglet Matchs, détaillé dans journees.spec.js)', async ({ page }) => {
  await boot(page);
  await page.locator('#v-home .comps .spt[data-k="nba"]').click(); // la compétition, puis sa page complète
  await page.locator('#v-home .lhh [data-act="page-league"]').click();
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page .mdt b')).toHaveText('Aujourd’hui', { timeout: 15000 });
  await expect(page.locator('#page .mdt .tag')).toHaveText('Prochaine');
});

test('l\'onglet Équipes d\'une ligue liste tous les clubs (le bug des clubs absents)', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => openLeague('nhl', 'teams'));
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await page.waitForFunction(() => D.lteams.nhl && (D.lteams.nhl.teams || D.lteams.nhl).length >= 32, null, { timeout: 15000 });
  await page.waitForTimeout(300);
  const n = await page.locator('#page [data-act="page-team"]').count();
  expect(n).toBeGreaterThanOrEqual(32);
});

test('un match ouvre le centre de match, et le retour le ferme', async ({ page }) => {
  await boot(page);
  await homeReady(page);
  await page.locator('#v-home [data-act="match"]').first().click();
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
  expect(await page.locator('#match [data-act="mtab"]').count()).toBeGreaterThanOrEqual(2);
  await page.goBack();
  await expect(page.locator('#match')).not.toHaveClass(/\bon\b/);
});

test('dans l\'en-tête du centre de match, le nom d\'une équipe ouvre la page du club', async ({ page }) => {
  await boot(page);
  await homeReady(page);
  await page.locator('#v-home .tix .tk').first().click(); // un ticket : un match du tableau des scores
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
  const nm = page.locator('#match .score .nms .nm.b');
  const name = (await nm.evaluate(e => e.firstChild.textContent)).trim();
  await expect(page.locator('#match .score .tl[data-act="page-team"]')).toHaveCount(2); // les logos aussi
  await nm.click();
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page')).toContainText(name);
});
