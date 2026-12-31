import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Demande n° 73, partie 5 (prototype validé le 26 décembre 2026, « Oui ») : les affiches de la semaine (fonctions `af…`).
// Cinq matchs au plus des sept jours à venir, choisis par des règles fixes sur le classement d'ESPN du jour : le choc du haut,
// le duel de part et d'autre d'une place qui compte, le 1er en déplacement. Pas de derbys, aucun pronostic.
const box = page => page.locator('#v-home section[aria-labelledby="afb"]');
const titles = page => page.locator('#v-home .lbx .bxh h2').allTextContents();
const comp = async (page, lk) => { await page.evaluate(lk => pickComp(lk), lk); await expect(box(page)).toBeVisible({ timeout: 20000 }); };
const reasons = page => box(page).locator('.afw b').allTextContents();

test('Pour toi : trois affiches des ligues suivies puis « Voir les 5 », la raison en une ligne, la méthode repliée', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await boot(page); await homeReady(page);
  await expect(box(page)).toBeVisible({ timeout: 20000 });
  const more = box(page).locator('[data-act="pt-o"][data-k="af"]');
  await expect(more).toHaveText('Voir les 5', { timeout: 15000 }); await expect(box(page).locator('.afw')).toHaveCount(3);
  await expect(box(page).locator('.bxsub')).toHaveText('Les 7 prochains jours dans tes ligues');
  await more.click(); await expect(more).toHaveText('Réduire'); await expect(more).toHaveAttribute('aria-expanded', 'true'); await expect(more).toBeFocused();
  expect(await reasons(page)).toEqual([
    'Le 1er de la NFC en déplacement',
    'Le 2e contre le 4e, 1 match d’écart',
    'Duel pour la 6e place, 2 matchs d’écart',
    'Duel pour la 8e place, 1 point d’écart',
    'Duel pour la 8e place, 2 points d’écart']);
  // la ligue dans le statut, le diffuseur sous la raison
  await expect(box(page).locator('.mln .st').first()).toContainText('NFL');
  await expect(box(page).locator('.afw span').nth(1)).toHaveText('beIN Sports et NBA League Pass');
  await expect(box(page).locator('.afw span').nth(3)).toHaveText('NHL.tv');
  // la méthode signée sous la boîte, dépliée au toucher
  await expect(box(page).locator('.bxs')).toBeHidden(); await expect(box(page).locator('.mth > button')).toHaveText('Choix FanSight, méthode');
  await box(page).locator('.mth > button').click();
  await expect(box(page).locator('.bxs')).toContainText('Choix FanSight d’après le classement d’ESPN aujourd’hui');
  await expect(box(page).locator('.bxs')).toContainText('Pas de derbys : ESPN ne les donne pas. Aucun pronostic.');
  const ts = await titles(page);
  expect(ts.indexOf('Les affiches de la semaine')).toBeGreaterThan(ts.indexOf('Classement'));
  await more.click(); await expect(box(page).locator('.afw')).toHaveCount(3);
  // une affiche ouvre l'avant-match
  await box(page).locator('.mln').nth(1).click();
  await expect(page.locator('#match')).toBeVisible();
  expect(errs).toEqual([]);
});

test('Accueil d’une ligue : ses affiches après les matchs du jour, le premier match d’une paire seulement', async ({ page }) => {
  await boot(page); await homeReady(page); await comp(page, 'nba');
  await expect(box(page).locator('.bxsub')).toHaveText('Les 7 prochains jours · beIN Sports et NBA League Pass'); // le diffuseur, dit une fois
  await expect(box(page).locator('.afw span')).toHaveCount(0);
  expect(await reasons(page)).toEqual([
    'Le choc du haut : le 2e contre le 4e, 1 match d’écart',
    'Duel pour la 6e place (Playoffs), 2 matchs d’écart',
    'Le 1er en déplacement, chez le 12e']);
  const ts = await titles(page);
  expect(ts.indexOf('Les affiches de la semaine')).toBe(ts.indexOf('Classement') + 1); // rangée le 30 décembre 2026
  // une paire qui se rejoue ne sort qu'une fois, le 1er en déplacement une fois par semaine
  const n = await page.evaluate(() => { const ps = afPick('nba'); const k = ps.map(p => [p.g.home.id, p.g.away.id].sort().join('-')); return [k.length, new Set(k).size, ps.filter(p => p.k === 'lead').length]; });
  expect(n[0]).toBe(n[1]); expect(n[2]).toBeLessThanOrEqual(2);
  await comp(page, 'nhl');
  expect(await reasons(page)).toEqual([
    'Le 1er de la Conférence Est en déplacement',
    'Duel pour la 8e place (Playoffs), 1 point d’écart',
    'Duel pour la 8e place (Playoffs), 2 points d’écart']);
  await expect(box(page).locator('.bxsub')).toHaveText('Les 7 prochains jours · NHL.tv');
});

test('Règles du football, sur le classement de la Premier League', async ({ page }) => {
  await boot(page); await homeReady(page);
  await page.waitForFunction(() => D.stand.pl && D.stand.pl.groups, null, { timeout: 20000 });
  const r = await page.evaluate(() => {
    const S0 = afStand('pl'); const rows = S0.G[0].rows; const at = k => rows[k - 1].id;
    const why = (h, a) => { const w = afWhy('pl', { home: { id: at(h) }, away: { id: at(a) } }, S0, () => ''); return w && w.why; };
    const gap = (a, b) => Math.abs(rows[a - 1].pts - rows[b - 1].pts);
    return { top: why(1, 3), rel: why(18, 17), lead: why(9, 1), none: why(10, 12), g13: gap(1, 3), g1718: gap(17, 18), lines: S0.G[0].lines.map(l => l.K) };
  });
  expect(r.top).toBe(`Le choc du haut : le 1er contre le 3e, ${r.g13} point${r.g13 > 1 ? 's' : ''} d’écart`);
  expect(r.lines).toContain(17); // dernière place hors de la relégation
  if (r.g1718 < 3) expect(r.rel).toMatch(/^Duel pour le maintien, /);
  expect(r.lead).toBe('Le 1er en déplacement, chez le 9e');
  expect(r.none).toBeNull();
  // pas de coupe, de sélection, de NCAA ni de sport sans équipes
  expect(await page.evaluate(() => ['pl', 'nba', 'nhl', 'ucl', 'fac', 'wc', 'ncaa', 'f1', 'atp', 'ufc'].map(lk => LEAGUES[lk] ? afOk(lk) : null))).toEqual([true, true, true, false, false, false, false, false, false, false]);
});

test('Mode sans spoiler : la ligue masquée ne met rien dans Pour toi, « Classement masqué » sur son accueil', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: FAVS, spoiler: { nba: true, nhl: true, nfl: true } } }); await homeReady(page);
  await page.waitForTimeout(4000);
  await expect(box(page)).toHaveCount(0);
  await comp(page, 'nba');
  await expect(box(page)).toContainText('Classement masqué');
  await expect(box(page).locator('.afw')).toHaveCount(0);
  await box(page).getByRole('button', { name: 'Révéler' }).click();
  await expect(box(page).locator('.afw')).toHaveCount(3);
});

test('Toutes les affiches s’ouvrent au toucher, même celles des jours pas encore chargés', async ({ page }) => {
  await boot(page); await homeReady(page);
  await box(page).locator('[data-act="pt-o"][data-k="af"]').click({ timeout: 20000 });
  await expect(box(page).locator('.mln')).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    const nom = await box(page).locator('.mln .nm').nth(2 * i).textContent();
    await box(page).locator('.mln').nth(i).click();
    await expect(page.locator('#match')).toHaveClass(/\bon\b/); await expect(page.locator('#match-in')).toContainText(nom);
    await page.goBack(); await expect(page.locator('#match')).not.toHaveClass(/\bon\b/);
  }
});
