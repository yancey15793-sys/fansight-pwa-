import { test, expect, boot, homeReady } from '../support/fixtures.js';

// coupe le réseau des données (ESPN, Worker) et fait croire à l'app qu'elle est hors ligne
async function cut(page, context) {
  const st = { down: true };
  await context.route(/^https:\/\/(site\.api\.espn\.com|fansight-pwa\.yancey15793\.workers\.dev)\//, r => st.down ? r.abort('internetdisconnected') : r.fallback());
  await page.addInitScript(() => { window.__on = false; Object.defineProperty(Navigator.prototype, 'onLine', { get: () => window.__on, configurable: true }); });
  return st;
}

test('sans réseau et sans rien de gardé : « Scores indisponibles » dans Aujourd’hui, jamais la démo', async ({ page, context }) => {
  const st = await cut(page, context);
  await boot(page);
  const msg = page.locator('#v-home .ptday .hfmsg'); await expect(msg).toContainText('Scores indisponibles', { timeout: 15000 }); await expect(msg).toContainText('Pas de connexion'); await expect(msg.locator('[data-act="off-retry"]')).toBeVisible();
  await expect(page.locator('#v-home .brand .pill')).toHaveCount(0);
  await page.locator('#nav [data-v="news"]').click();
  await expect(page.locator('#v-news .empty')).toContainText('Hors ligne', { timeout: 15000 });
  await expect(page.locator('#v-news .brand .pill')).toHaveCount(0);
  // le réseau revient : l'app recharge seule
  st.down = false;
  await page.evaluate(() => { window.__on = true; dispatchEvent(new Event('online')); });
  await page.locator('#nav [data-v="home"]').click();
  await homeReady(page);
  await expect(page.locator('#v-home .hfmsg')).toHaveCount(0);
  expect(await page.locator('#v-home [data-act="match"]').count()).toBeGreaterThan(3);
});
