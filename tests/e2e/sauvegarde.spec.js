import { test, expect, boot, STORE, meGo } from '../support/fixtures.js';

// Sauvegarde des réglages dans Mon espace (25 décembre 2026) : sur iPhone, supprimer l'app de l'écran d'accueil efface
// son stockage. Un code « FANSIGHT1. » à copier rend ensuite les suivis et les réglages, sans l'abonnement aux alertes.
const sec = page => page.locator('#v-me #me-sv');
const openMe = async page => { await meGo(page, 'sv'); await expect(sec(page)).toBeVisible(); };
const START = { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl', 'C:nyk', 'L:nba'], clubs: ['liv', 'nyk'], leagues: ['pl', 'nba'], spoiler: { liv: true }, theme: 'dark', h12: true,
  push: { ep: 'https://push.example.test/abc', k: 'cle' }, read: { n1: 1 }, lastVisit: 1798000000000 };

test('copier : le code contient les suivis et réglages, sans abonnement, actus lues ni dernière visite ; la date est gardée', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await boot(page, { store: START });
  // dans la liste de Mon espace, juste avant l'archive des actus
  await page.click('#nav [data-act="go"][data-v="me"]');
  const ks = await page.locator('#v-me .mer').evaluateAll(b => b.map(x => x.dataset.k));
  expect(ks.indexOf('sv')).toBe(ks.indexOf('arc') - 1);
  await expect(page.locator('#v-me .mer[data-k="sv"] small')).toHaveText('Jamais');
  await openMe(page);
  await expect(sec(page).locator('.prefl').first()).toContainText('2 suivis et 2 compétitions');
  await expect(sec(page).locator('.prefl').nth(1)).toContainText('Jamais');
  await sec(page).locator('[data-act="sv-copy"]').click();
  await expect(page.locator('#toast')).toContainText('Code copié');
  const code = await page.evaluate(() => navigator.clipboard.readText());
  expect(code.startsWith('FANSIGHT1.')).toBe(true);
  const o = await page.evaluate(c => JSON.parse(svUn64(c.slice(10))), code);
  expect(o.v).toBe(1);
  expect(o.s.clubs).toEqual(['liv', 'nyk']); expect(o.s.spoiler).toEqual({ liv: true }); expect(o.s.h12).toBe(true);
  for (const k of ['push', 'read', 'lastVisit', 'svAt']) expect(o.s[k], k).toBeUndefined();
  await expect(sec(page).locator('.prefl').nth(1)).not.toContainText('Jamais');
  expect(await page.evaluate(k => Number.isFinite(JSON.parse(localStorage.getItem(k)).svAt), STORE)).toBe(true);
});

test('restaurer : un code abîmé ou étranger est refusé sans rien toucher ; un bon code remplace les réglages, garde l’abonnement de l’appareil et relance l’app', async ({ page }) => {
  // sans accord aux notifications, l'app oublie l'abonnement au démarrage : accord simulé, comme dans alertes.spec.js
  await page.addInitScript(() => { window.Notification = function () { }; Object.defineProperty(window.Notification, 'permission', { get: () => 'granted' }); });
  await boot(page, { store: START });
  // le code d'une autre installation : d'autres clubs, le thème clair, sans spoiler
  const code = await page.evaluate(() => { const s = JSON.parse(JSON.stringify(S)); Object.assign(s, { clubs: ['psg', 'bay'], leagues: ['ucl', 'f1'], fav: ['C:psg', 'L:ucl', 'C:bay', 'L:f1'], spoiler: {}, theme: 'light' });
    delete s.push; return SV_PRE + svB64(JSON.stringify({ v: 1, at: Date.now() - 86400e3, s })); });
  await openMe(page);
  const fill = async v => { await sec(page).locator('#sv-in').fill(v); await sec(page).locator('[data-act="sv-check"]').click(); };
  await fill('bonjour');
  await expect(sec(page).locator('.svmsg.ko')).toContainText('doit commencer par FANSIGHT1');
  await fill(code.slice(0, 60));
  await expect(sec(page).locator('.svmsg.ko')).toContainText('incomplet ou abîmé');
  await fill('FANSIGHT1.' + btoa(JSON.stringify({ v: 9, s: {} })));
  await expect(sec(page).locator('.svmsg.ko')).toContainText('ne vient pas de cette version');
  expect(await page.evaluate(() => S.clubs)).toEqual(['liv', 'nyk']);
  // bon code, coupé en deux lignes comme après un passage dans Notes
  await fill(code.slice(0, 40) + '\n' + code.slice(40));
  await expect(sec(page).locator('.svmsg:not(.ko)')).toContainText('2 suivis et 2 compétitions, sauvegardé le');
  await expect(sec(page).locator('[data-act="sv-apply"]')).toBeVisible();
  // annuler laisse tout en place
  await sec(page).locator('[data-act="sv-cancel"]').click();
  await expect(sec(page).locator('[data-act="sv-apply"]')).toHaveCount(0);
  expect(await page.evaluate(() => S.clubs)).toEqual(['liv', 'nyk']);
  await fill(code);
  await Promise.all([page.waitForEvent('load'), sec(page).locator('[data-act="sv-apply"]').click()]);
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  const s = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), STORE);
  expect(s.clubs).toEqual(['psg', 'bay']); expect(s.leagues).toEqual(['ucl', 'f1']); expect(s.theme).toBe('light'); expect(s.onboarded).toBe(true);
  expect(s.push).toEqual(START.push); // l'abonnement de cet appareil reste le sien
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('#ob')).toBeHidden();
});

test('sans presse-papiers, le code s’affiche à copier à la main ; à 320 px rien ne déborde', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addInitScript(() => { try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('refusé')) }, configurable: true }); } catch (e) { } });
  await boot(page, { store: START });
  await openMe(page);
  await sec(page).locator('[data-act="sv-copy"]').click();
  await expect(sec(page).locator('#sv-out')).toHaveValue(/^FANSIGHT1\./);
  await expect(sec(page)).toContainText('La copie n’a pas marché');
  await expect(sec(page).locator('.prefl').nth(1)).toContainText('Jamais');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
