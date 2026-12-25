import { test, expect, boot } from '../support/fixtures.js';

test('au premier lancement, les premiers pas s\'ouvrent et l\'ordre des choix devient l\'ordre de l\'app', async ({ page }) => {
  await boot(page, { store: null });
  await expect(page.locator('#onb')).toContainText('Choisis tes terrains');
  await page.locator('[data-act="ob-start"]').click();
  await expect(page.locator('#onb')).toContainText('Suis tes clubs et tes ligues');
  const rows = page.locator('#ob-list [data-act="ob-tog"]');
  const ids = await rows.evaluateAll(b => b.slice(0, 3).map(x => x.dataset.id));
  for (const id of ids) await page.locator(`#ob-list [data-act="ob-tog"][data-id="${id}"]`).first().click();
  await expect(page.locator('#ob-tray [data-act="ob-tog"]')).toHaveCount(3); // le bac numéroté
  await page.locator('[data-act="ob-next"]').click();
  await expect(page.locator('#onb')).toContainText('Range tes favoris');
  await page.locator('[data-act="ob-mv"][data-i="1"][data-d="-1"]').click(); // le 2e passe en tête
  await page.locator('[data-act="ob-done"]').click();
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.v1')));
  expect(s.onboarded).toBe(true);
  expect(s.fav.slice(0, 3)).toEqual([ids[1], ids[0], ids[2]]);
  const rail = await page.locator('#v-home [data-act="filter"]').evaluateAll(b => b.map(x => x.dataset.fi));
  expect(rail.slice(0, 3)).toEqual([ids[1], ids[0], ids[2]]);
});

// Depuis le 25 décembre 2026 : aucun club ni aucune ligue d'office. Avant, l'app partait de Liverpool, des Knicks, du Real Madrid,
// de la Premier League, de la NBA et de la Liga, gardés après « Plus tard » ou « Passer » sans choix.
test('premier lancement : aucun suivi d\'office, ni dans le bac ni derrière les premiers pas', async ({ page }) => {
  await boot(page, { store: null });
  expect(await page.evaluate(() => ({ c: S.clubs, l: S.leagues, f: S.fav }))).toEqual({ c: [], l: [], f: [] });
  await page.locator('[data-act="ob-start"]').click();
  await expect(page.locator('#ob-tray [data-act="ob-tog"]')).toHaveCount(0);
  await page.locator('[data-act="ob-skip"]').click(); // « Passer » sans choix
  await expect(page.locator('#onb')).not.toBeVisible();
  expect(await page.evaluate(() => S.fav)).toEqual([]);
});

test('« Plus tard » ferme les premiers pas sans aucun suivi ; Pour toi invite à choisir et rouvre la sélection', async ({ page }) => {
  await boot(page, { store: null });
  await page.locator('[data-act="ob-later"]').click();
  await expect(page.locator('#onb')).not.toBeVisible();
  const s = await page.evaluate(() => ({ onb: S.onboarded, fav: S.fav, clubs: S.clubs, leagues: S.leagues }));
  expect(s).toEqual({ onb: true, fav: [], clubs: [], leagues: [] });
  const st = JSON.parse(await page.evaluate(() => localStorage.getItem('sifflet.v1')));
  expect([st.clubs, st.leagues]).toEqual([[], []]);
  await expect(page.locator('#v-home .empty')).toContainText('Tu ne suis encore rien');
  await page.locator('#nav [data-act="go"][data-v="games"]').click();
  await expect(page.locator('#v-games')).toContainText('Tu ne suis encore aucun club ni aucune ligue.');
  await page.locator('#nav [data-act="go"][data-v="home"]').click();
  await page.locator('#v-home .empty [data-act="ob-open"]').click();
  await expect(page.locator('#onb')).toContainText('Suis tes clubs et tes ligues');
  await expect(page.locator('#ob-tray [data-act="ob-tog"]')).toHaveCount(0);
  // à la relance, l'app ne remet rien d'office et ne rouvre pas les premiers pas
  await page.locator('[data-act="ob-skip"]').click();
  await page.reload(); await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator('#onb')).not.toBeVisible();
  expect(await page.evaluate(() => S.fav)).toEqual([]);
});
