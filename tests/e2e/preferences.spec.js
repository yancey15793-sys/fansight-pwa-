import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Depuis le 18 décembre 2026 : les alertes sont annoncées « Bientôt » (interrupteurs inactifs, choix gardés),
// et le format de l'heure est un vrai choix, 24 h par défaut ou 12 h, appliqué partout.
const H24 = /^\d\d:\d\d$/, H12 = /^\d{1,2}:\d\d (AM|PM)$/;
// heures de l'onglet Matchs (lignes de match), puis celles des lignes de match de l'accueil (demande n° 31)
const homeTimes = async page => {
  await page.click('#nav [data-act="go"][data-v="games"]'); await expect(page.locator('#v-games .mrow').first()).toBeVisible();
  const rows = await page.evaluate(() => [...document.querySelectorAll('#v-games .mrow .st b')].map(b => b.textContent.trim()).filter(t => /\d:\d\d/.test(t)));
  await page.click('#nav [data-act="go"][data-v="home"]');
  const home = await page.evaluate(() => [...document.querySelectorAll('#v-home .ptday .mln .sc')].map(e => e.textContent.trim()).filter(t => /^\d{1,2}:\d\d( [AP]M)?$/.test(t)));
  return rows.concat(home);
};
const meSection = (page, title) => page.locator('#v-me section.sec').filter({ has: page.locator('.h2', { hasText: title }) });

test('alertes « Bientôt » : interrupteurs inactifs, choix gardés', async ({ page }) => {
  await boot(page);
  await page.click('#nav [data-act="go"][data-v="me"]');
  const al = meSection(page, 'Alertes');
  await expect(al.locator('.h2 .pill')).toHaveText('Bientôt');
  const sws = al.locator('.sw');
  await expect(sws).toHaveCount(6);
  for (let i = 0; i < 6; i++) await expect(sws.nth(i)).toBeDisabled();
  const before = await page.evaluate(() => ({ ...S.alerts }));
  await sws.first().click({ force: true });
  expect(await page.evaluate(() => S.alerts)).toEqual(before);
  await expect(page.locator('#v-me .prefl', { hasText: 'Langue' })).toHaveCount(0);
});

test('format de l\'heure : 24 h par défaut, 12 h partout après un toucher, gardé à la relance', async ({ page }) => {
  await boot(page);
  await homeReady(page);
  const t24 = await homeTimes(page);
  expect(t24.length, 'matchs à venir dans les données figées').toBeGreaterThan(0);
  t24.forEach(t => expect(t).toMatch(H24));

  await page.click('#nav [data-act="go"][data-v="me"]');
  const pr = meSection(page, 'Préférences');
  await expect(pr.locator('.seg .pf.on')).toHaveText('24 h');
  await pr.locator('[data-act="h12"][data-k="12"]').click();
  await expect(pr.locator('.seg .pf.on')).toHaveText('12 h');
  await expect(page.locator('#v-me .sw[data-k="night"] small')).toContainText('11:00 PM et 7:00 AM');

  await page.reload(); await homeReady(page);
  expect(await page.evaluate(() => S.h12)).toBe(true);
  const t12 = await homeTimes(page);
  expect(t12.length).toBe(t24.length);
  t12.forEach(t => expect(t).toMatch(H12));
  // centre de match d'un match à venir
  const id = await page.evaluate(() => D.days[ymd(dayOf(0))].games.find(g => g.state === 'pre').id);
  await page.evaluate(id => openMatch(id), id);
  await expect(page.locator('#match .score')).toContainText(/\d{1,2}:\d\d (AM|PM)/);

  // retour en 24 h
  await page.evaluate(() => closeMatch());
  await page.click('#nav [data-act="go"][data-v="me"]');
  await meSection(page, 'Préférences').locator('[data-act="h12"][data-k="24"]').click();
  await page.click('#nav [data-act="go"][data-v="home"]');
  (await homeTimes(page)).forEach(t => expect(t).toMatch(H24));
});

// Depuis le 21 décembre 2026 : mode clair et mode sombre. Automatique (par défaut) suit le réglage de l'appareil ;
// Sombre ou Clair, choisis dans Mon espace, le forcent et sont gardés à la relance.
const theme = page => page.evaluate(() => ({ t: document.documentElement.getAttribute('data-theme'), m: document.querySelector('meta[name="theme-color"]').content, bg: getComputedStyle(document.body).backgroundColor }));
test('apparence : Automatique suit l\'appareil, Clair et Sombre le forcent, gardés à la relance', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await boot(page);
  expect(await theme(page)).toEqual({ t: 'light', m: '#f4f4f5', bg: 'rgb(244, 244, 245)' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => theme(page)).toEqual({ t: null, m: '#121315', bg: 'rgb(18, 19, 21)' }); // le changement de l'appareil est suivi aussitôt
  await page.click('#nav [data-act="go"][data-v="me"]');
  const sel = meSection(page, 'Préférences').locator('#ctheme');
  await expect(sel).toHaveValue('auto');
  await sel.selectOption('light');
  await expect.poll(() => theme(page)).toMatchObject({ t: 'light', m: '#f4f4f5' });
  await page.reload(); await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  expect(await page.evaluate(() => S.theme)).toBe('light');
  expect((await theme(page)).t).toBe('light'); // posé avant le premier affichage, malgré l'appareil en sombre
  await page.emulateMedia({ colorScheme: 'light' });
  await page.click('#nav [data-act="go"][data-v="me"]');
  await meSection(page, 'Préférences').locator('#ctheme').selectOption('dark');
  await expect.poll(() => theme(page)).toMatchObject({ t: null, m: '#121315' });
});

// Depuis le 23 décembre 2026 : l'accent est Golden Rose en sombre (à la place du citron) et Rose Red en clair ;
// le splash et le lecteur, sur fond noir, gardent Golden Rose dans les deux thèmes
const accents = page => page.evaluate(() => { const v = (el, k) => getComputedStyle(el).getPropertyValue(k).trim();
  return { root: v(document.documentElement, '--acx'), nav: getComputedStyle(document.querySelector('nav.main button.on svg')).stroke, play: v(document.getElementById('lhplay') || document.documentElement, '--acx') }; });
test('accent : Golden Rose en sombre, Rose Red en clair, Golden Rose sur le noir du lecteur', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await boot(page);
  expect(await accents(page)).toMatchObject({ root: '#ffcc32', nav: 'rgb(255, 204, 50)' });
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => accents(page)).toMatchObject({ root: '#d8213f', nav: 'rgb(216, 33, 63)' });
  if (await page.locator('#lhplay').count()) expect((await accents(page)).play).toBe('#ffcc32');
});
