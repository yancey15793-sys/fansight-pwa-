import { test, expect, boot, skipSplash } from '../support/fixtures.js';
import { readFileSync } from 'node:fs';
import { stamp } from '../csp.mjs';

const ORIG = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const NEW_CODE = stamp(ORIG.replace('const APP_SIG = codeSig(document);', 'const APP_SIG = codeSig(document); // version de test')); // avec l'empreinte du nouveau code
const NEW_TEXT = ORIG.replace('<title>FanSight</title>', '<title>FanSight</title><!-- texte seul -->');

// sert une autre version d'index.html à la vérification (?fs-check) et, si demandé, aux rechargements
async function serveVersion(page, html, { reload = false } = {}) {
  await page.route(/\/index\.html\?fs-check=/, r => r.fulfill({ status: 200, contentType: 'text/html', body: html }));
  if (reload) await page.route(/localhost:8790\/(index\.html)?(\?(?!fs-check).*)?$/, r => r.fulfill({ status: 200, contentType: 'text/html', body: html }));
}

test('même version, ou seul le texte du HTML change : aucune barre', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => checkUpdate(true));
  await expect(page.locator('#upd.on')).toHaveCount(0);
  await serveVersion(page, NEW_TEXT);
  await page.evaluate(() => checkUpdate(true));
  await page.waitForTimeout(300);
  await expect(page.locator('#upd.on')).toHaveCount(0);
});

test('nouveau code : la barre apparaît, « Plus tard » la masque, « Mettre à jour » recharge sur l\'accueil', async ({ page }) => {
  await boot(page);
  await serveVersion(page, NEW_CODE);
  await page.evaluate(() => checkUpdate(true));
  await expect(page.locator('#upd.on')).toBeVisible();
  await expect(page.locator('#upd')).toContainText('Nouvelle version disponible');
  await page.locator('[data-act="upd-later"]').click();
  await expect(page.locator('#upd')).toHaveCount(0); // retirée après son animation de sortie
  await page.evaluate(() => { UPD.at = 0; return checkUpdate(false); });
  await expect(page.locator('#upd.on')).toBeVisible();
  await serveVersion(page, NEW_CODE, { reload: true });
  await page.evaluate(() => openLeague('nba'));
  await Promise.all([page.waitForEvent('load'), page.locator('[data-act="upd-go"]').click()]);
  await skipSplash(page);
  expect(await page.evaluate(() => document.documentElement.innerHTML.includes('// version de test'))).toBe(true);
  expect(await page.evaluate(() => ({ v: UI.view, layers: UI.layers.length }))).toEqual({ v: 'home', layers: 0 });
  await page.evaluate(() => checkUpdate(true));
  await page.waitForTimeout(300);
  await expect(page.locator('#upd.on')).toHaveCount(0);
});
