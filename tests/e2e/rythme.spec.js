import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Demande n° 73, partie 2 (prototype validé le 26 décembre 2026, « Oui ») : le rythme de la saison (fonctions `ry…`).
// Dans l'Aperçu du club, la courbe des points (football, NHL) ou du bilan (autres ligues) match après match en championnat,
// comparée à la saison dernière au même nombre de matchs, au premier du classement, ou au club du comparateur.
// L'horloge des tests est au jeudi 17 décembre 2026. Réponses ESPN enregistrées le 26 décembre 2026 : les matchs d'après le 17 ne comptent pas.
const box = page => page.locator('#page section[aria-labelledby="ryb"]');
const club = async (page, lk, id) => {
  await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]);
  await expect(box(page).locator('.ryln, .lhempty')).toBeVisible({ timeout: 20000 });
};
const pill = (page, t) => box(page).locator('.ryseg .pf', { hasText: t });

test('Liverpool : les points après 15 matchs, la saison dernière, puis le premier', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await boot(page); await homeReady(page); await club(page, 'pl', '364');
  await expect(box(page).locator('.bxsub')).toHaveText('Premier League 2026-27');
  await expect(box(page).locator('.ryln')).toHaveText('Après 15 matchs : 26 points (7 victoires, 5 nuls, 3 défaites), 3 points de plus qu’il y a un an au même moment.', { timeout: 20000 });
  // après Sa semaine et Le calendrier qui l'attend, puis La course (demande n° 73, partie 4), puis Forme
  await expect(page.locator('#page section[aria-labelledby="crb"]')).toBeVisible({ timeout: 15000 });
  const ts = await page.locator('#page .lbx h2').allTextContents();
  expect(ts.indexOf('Le calendrier qui l’attend')).toBe(ts.indexOf('Sa semaine') + 1);
  expect(ts.indexOf('Le rythme de la saison')).toBe(ts.indexOf('Le calendrier qui l’attend') + 1);
  expect(ts.indexOf('La course')).toBe(ts.indexOf('Le rythme de la saison') + 1);
  expect(ts.indexOf('Forme')).toBe(ts.indexOf('La course') + 1);
  // la courbe : la saison en cours en blanc, l'autre en pointillé, l'axe sur toute la saison dernière (38 matchs)
  await expect(box(page).locator('.rych path.me')).toHaveCount(1);
  await expect(box(page).locator('.rych path.cm')).toHaveCount(1);
  await expect(box(page).locator('.rych text.tx')).toHaveText(['1', '19', '38']);
  await expect(box(page).locator('.ryti')).toHaveText('15e match, 12 déc. · Nul 0–0 contre Leeds · 26 points · un an plus tôt : 23 points');
  await expect(box(page).locator('.bxs')).toContainText('Calcul FanSight d’après les résultats d’ESPN');
  await expect(box(page).locator('.bxs')).toContainText('Aucune projection.');
  // glisser le doigt : la lecture suit le match sous le doigt
  await box(page).locator('.rych').scrollIntoViewIfNeeded();
  const r = await box(page).locator('.rych svg').boundingBox();
  await page.mouse.move(r.x + 2, r.y + r.height / 2);
  await expect(box(page).locator('.ryti')).toContainText('1er match');
  await expect(box(page).locator('.rych')).toHaveClass(/\bon\b/);
  // le premier du classement
  await pill(page, 'Le premier').click();
  await expect(box(page).locator('.ryln')).toHaveText('Après 15 matchs : 26 points (7 victoires, 5 nuls, 3 défaites). En tête, Arsenal : 34 points en 15 matchs.');
  await expect(pill(page, 'Le premier')).toHaveAttribute('aria-checked', 'true');
  await expect(box(page).locator('.rych text.tx')).toHaveText(['1', '8', '15']);
  expect(errs).toEqual([]);
});

test('Knicks : le bilan, la meilleure série dans l’accent, la plus longue série de défaites', async ({ page }) => {
  await boot(page); await homeReady(page); await club(page, 'nba', '18');
  await expect(box(page).locator('.bxsub')).toHaveText('NBA 2026-27');
  await expect(box(page).locator('.ryln')).toHaveText('Après 27 matchs : 15 victoires, 12 défaites, 4 victoires de moins qu’il y a un an au même moment. Meilleure série : 6 victoires de suite, du 13e au 18e match. Plus longue série de défaites : 5, du 19e au 23e match.', { timeout: 20000 });
  await expect(box(page).locator('.rych path.run')).toHaveCount(1);
  await expect(box(page).locator('.rych text.tx')).toHaveText(['1', '41', '82']);
  await expect(box(page).locator('.ryti')).toContainText('15‑12 · un an plus tôt : 19‑8');
  await pill(page, 'Le premier').click();
  await expect(box(page).locator('.ryln')).toContainText('En tête, Celtics : 19 victoires et 8 défaites en 27 matchs.');
});

test('un club promu (Hull) : pas de saison dernière, la note le dit', async ({ page }) => {
  await boot(page); await homeReady(page); await club(page, 'pl', '306');
  await expect(box(page).locator('.ryln')).toHaveText('Après 15 matchs : 24 points (6 victoires, 6 nuls, 3 défaites). En tête, Arsenal : 34 points en 15 matchs. Plus mauvais passage : 1 point sur 9, du 5e au 7e match.', { timeout: 20000 });
  await expect(pill(page, 'Saison dernière')).toHaveCount(0);
  await expect(box(page).locator('.rynt')).toHaveText('En 2025-26, Hull jouait en Championship : pas de comparaison avec la saison dernière.');
});

test('intersaison (Yankees) : la saison finie, sans les matchs reportés', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: ['C:nyy', 'L:mlb'] } }); await homeReady(page); await club(page, 'mlb', '10');
  await expect(box(page).locator('.bxsub')).toHaveText('MLB 2026, saison terminée');
  await expect(box(page).locator('.ryln')).toContainText('Après 161 matchs : 93 victoires, 68 défaites, autant qu’il y a un an au même moment.', { timeout: 20000 });
  await expect(box(page).locator('.rych text.tx')).toHaveText(['1', '81', '162']);
});

test('mode sans spoiler : la courbe reste cachée jusqu’à « Révéler »', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: FAVS, spo0: 1, spoiler: { liv: true } } }); await homeReady(page); await club(page, 'pl', '364');
  await expect(box(page).locator('.lhempty')).toContainText('Résultats masqués');
  await expect(box(page).locator('.rych')).toHaveCount(0);
  await box(page).locator('[data-act="ry-rev"]').click();
  await expect(box(page).locator('.ryln')).toContainText('Après 15 matchs : 26 points', { timeout: 20000 });
});

test('Sa semaine : un match reporté (0–0, « terminé » chez ESPN) n’est pas un résultat', async ({ page }) => {
  await boot(page); await homeReady(page);
  const n = await page.evaluate(() => {
    const [a] = wkBounds(), g = (id, st) => ({ id, date: a + 86400000, state: 'post', stName: st, sport: 'baseball', home: { id: '10', score: '0' }, away: { id: '1', score: '0' } });
    WK.s['baseball:10'] = { at: now(), gs: [g('x1', 'STATUS_FINAL'), g('x2', 'STATUS_POSTPONED'), g('x3', 'STATUS_CANCELED')] };
    return wkWeek('mlb', '10').gs.map(x => x.id);
  });
  expect(n).toEqual(['x1']);
});
