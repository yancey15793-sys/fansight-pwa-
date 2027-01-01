import { test, expect, boot, homeReady } from '../support/fixtures.js';

test('une tuile du rail ouvre la page du club, avec ses onglets', async ({ page }) => {
  await boot(page);
  await page.waitForFunction(() => D.days[TODAY()] && !D.nxP, null, { timeout: 15000 });
  await page.locator('#v-home [data-act="filter"][data-fi="C:liv"]').click();
  // les histoires sont retirées (demande n° 31) : la tuile ouvre toujours la page du club
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page .pgbar')).toBeVisible();
  const tabs = await page.locator('#page .tabs [data-act="pg-tab"]').allTextContents();
  expect(tabs).toEqual(['Aperçu', 'Actus', 'Matchs', 'Classement', 'Effectif', 'Stats', 'Saisons']); // Actus en deuxième depuis la demande n° 28, Saisons et Stats depuis la demande n° 74, cet ordre depuis l'audit du 29 décembre 2026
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

test('l’onglet Classement d’un club à 320 px : « AFC Bournemouth » tient, sans déborder ni être coupé (demande n° 76)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await boot(page);
  await page.evaluate(() => openTeam('pl', '349'));
  await page.locator('#page nav.tabs [data-act="pg-tab"]', { hasText: 'Classement' }).click();
  const r = page.locator('#page .strow', { hasText: 'AFC Bournemouth' });
  await expect(r).toHaveCount(1);
  expect(await r.locator('.n').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => $('#page').scrollWidth - $('#page').clientWidth)).toBeLessThanOrEqual(0);
});

for (const lk of ['pl', 'l1', 'nba', 'nfl', 'mlb', 'bsa']) {
  test(`classement de la ligue ${lk} à 320 px : aucun nom de club ne déborde de sa colonne`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await boot(page);
    await page.evaluate(lk => openLeague(lk, 'table'), lk);
    await expect(page.locator('#page .strow').first()).toBeVisible({ timeout: 15000 });
    const cut = await page.$$eval('#page .strow .n', els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
    expect(cut).toEqual([]);
  });
}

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
  await page.locator('#v-home .pfb [data-id]').first().click(); // la bande : un match du tableau des scores
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
  const nm = page.locator('#match .mft').nth(1).locator('.nm');
  const name = (await nm.evaluate(e => e.firstChild.textContent)).trim();
  await expect(page.locator('#match .mft>.mfn[data-act="page-team"]')).toHaveCount(2); await expect(page.locator('#match .mfn .lg')).toHaveCount(2); // les logos aussi
  await nm.click();
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page')).toContainText(name);
});
