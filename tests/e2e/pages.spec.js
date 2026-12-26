import { test, expect, boot, homeReady } from '../support/fixtures.js';

test('une tuile du rail ouvre la page du club, avec ses onglets', async ({ page }) => {
  await boot(page);
  await page.waitForFunction(() => D.days[TODAY()] && !D.nxP, null, { timeout: 15000 });
  await page.locator('#v-home [data-act="filter"][data-fi="C:liv"]').click();
  // les histoires sont retirées (demande n° 31) : la tuile ouvre toujours la page du club
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page .pgbar')).toBeVisible();
  const tabs = await page.locator('#page .tabs [data-act="pg-tab"]').allTextContents();
  expect(tabs).toEqual(['Aperçu', 'Actus', 'Matchs', 'Saisons', 'Stats', 'Classement', 'Effectif']); // Actus en deuxième depuis la demande n° 28, Saisons et Stats depuis la demande n° 74
  await expect(page.locator('#page')).toContainText('Liverpool');
  await page.locator('#page .tabs [data-act="pg-tab"][data-k="table"]').click();
  await expect(page.locator('#page')).toContainText('Arsenal'); // le classement de Premier League est chargé
  await page.locator('#page [data-act="pg-back"]').click();
  await expect(page.locator('#page')).not.toHaveClass(/\bon\b/);
});

test('les onglets d’un club défilent en largeur seulement : rien ne bouge en hauteur ni ne passe à la page (demande n° 75)', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => openTeam('pl', '364'));
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  const r = await page.locator('#page nav.tabs').evaluate(n => { const cs = getComputedStyle(n); return { wide: n.scrollWidth > n.clientWidth, sh: n.scrollHeight, ch: n.clientHeight, oy: cs.overflowY, ob: cs.overscrollBehaviorX }; });
  expect(r.wide).toBe(true);
  expect(r.sh).toBeLessThanOrEqual(r.ch);
  expect(r.oy).toBe('hidden');
  expect(r.ob).toBe('contain');
  // le soulignement de l'onglet ouvert reste entier dans la barre
  const u = await page.locator('#page nav.tabs button.on').evaluate(b => { const a = getComputedStyle(b, '::after'); return { h: a.height, b: a.bottom }; });
  expect(u).toEqual({ h: '2px', b: '0px' });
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
  await page.locator('#v-home .ptday .mln').first().click(); // une ligne de la boîte Aujourd’hui : un match du tableau des scores
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
  const nm = page.locator('#match .score .nms .nm.b');
  const name = (await nm.evaluate(e => e.firstChild.textContent)).trim();
  await expect(page.locator('#match .score .tl[data-act="page-team"]')).toHaveCount(2); // les logos aussi
  await nm.click();
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page')).toContainText(name);
});
