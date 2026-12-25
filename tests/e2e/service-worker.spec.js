import { test, expect, boot, homeReady, skipSplash } from '../support/fixtures.js';
import { readFileSync } from 'node:fs';

const V = /const V = '([^']+)'/.exec(readFileSync(new URL('../../sw.js', import.meta.url), 'utf8'))[1];
test.use({ serviceWorkers: 'allow' });

test('le service worker s\'installe, garde l\'app et ses icônes, puis rouvre l\'app hors ligne', async ({ page, context }) => {
  await boot(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // la page est maintenant servie par le service worker : les scores du jour passent par lui
  await page.evaluate(() => Promise.all([0, -1, 1].map(o => loadDay(ymd(dayOf(o)), true))));
  await homeReady(page);
  await page.waitForTimeout(1500);
  const c = await page.evaluate(async () => {
    const keys = await caches.keys(); const shell = keys.find(k => k.startsWith('fs-shell-'));
    const files = shell ? (await (await caches.open(shell)).keys()).map(r => new URL(r.url).pathname.split('/').pop() || './') : [];
    const espn = keys.includes('fs-espn-v1') ? (await (await caches.open('fs-espn-v1')).keys()).length : 0;
    return { keys, shell, files, espn };
  });
  expect(c.shell).toBe('fs-shell-' + V);
  expect(c.files).toEqual(expect.arrayContaining(['./', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png']));
  expect(c.espn).toBeGreaterThan(3);
  // plus aucun réseau, même pour l'app elle-même
  await context.route(/.*/, r => r.abort('internetdisconnected'));
  await context.setOffline(true);
  await page.reload();
  await skipSplash(page, 15000);
  await expect(page.locator('#v-home h1')).toHaveText('FanSight');
  await page.waitForFunction(() => { const d = D.days[ymd(dayOf(0))]; return d && d.games.length; }, null, { timeout: 20000 });
  await expect(page.locator('#v-home .brand .pill')).toHaveCount(0); // pas de démo : le dernier état connu
  expect(await page.locator('#v-home [data-act="match"]').count()).toBeGreaterThan(3);
});
