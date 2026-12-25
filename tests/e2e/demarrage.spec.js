import { test, expect, boot, homeReady } from '../support/fixtures.js';

test('le splash affiche le logo seul (disque FS), puis le trait et la signature', async ({ page }) => {
  await page.goto('/', { waitUntil: 'commit' });
  const lg = page.locator('#splash svg.logo');
  await expect(lg).toHaveAttribute('aria-label', 'FanSight');
  await expect(lg.locator('path')).toHaveCount(2);
  await expect(page.locator('#splash .mono, #splash .word')).toHaveCount(0);
  await expect(page.locator('#splash .tag')).toHaveText('Scores · Actus · Direct');
  await expect(page).toHaveTitle('FanSight');
});

test('le splash est sur le vert sapin et dure 5 s, le manifeste aussi (demande n° 66)', async ({ page, request }) => {
  const t0 = Date.now();
  await page.goto('/', { waitUntil: 'commit' });
  const sp = page.locator('#splash');
  await expect(sp).toHaveCSS('background-color', 'rgb(21, 48, 42)');
  await page.waitForTimeout(Math.max(0, 4200 - (Date.now() - t0)));
  await expect(sp).not.toHaveClass(/out/);
  await expect(sp).toHaveCount(0, { timeout: 8000 });
  expect(Date.now() - t0).toBeGreaterThan(4900);
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect(m.background_color).toBe('#15302a');
});

test('l\'accueil démarre avec les vrais matchs du jour, sans badge Démo', async ({ page }) => {
  await boot(page);
  await homeReady(page);
  await expect(page.locator('#v-home h1')).toHaveText('FanSight');
  await expect(page.locator('#v-home .brand .pill')).toHaveCount(0);
  expect(await page.locator('#v-home [data-act="match"]').count()).toBeGreaterThan(3);
  const day = await page.evaluate(() => { const d = D.days[ymd(dayOf(0))]; return { demo: d.demo, off: d.off, ko: d.ko, n: d.games.length }; });
  expect(day.demo).toBeFalsy();
  expect(day.off).toBeFalsy();
  expect(day.ko).toEqual([]);
});

test('« Tes clubs » montre les clubs suivis dans l\'ordre choisi (les ligues sont dans le sélecteur)', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: ['L:nba', 'C:nyk', 'L:pl', 'C:liv'] } });
  const order = await page.locator('#v-home [data-act="filter"]').evaluateAll(b => b.map(x => x.dataset.fi));
  expect(order.slice(0, 2)).toEqual(['C:nyk', 'C:liv']);
  await expect(page.locator('#v-home .comps .spt[data-act="comp"]')).toHaveText(['Pour toi', 'NBA', 'Premier League']);
});

test('les actus arrivent par le Worker, sans démo', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => syncNews(true));
  await page.waitForFunction(() => !D.syncing && D.news.length > 0, null, { timeout: 20000 });
  const r = await page.evaluate(() => ({ n: D.news.length, demo: D.newsDemo, src: Object.values(D.src).filter(x => x && x.state === 'ok').length }));
  expect(r.demo).toBeFalsy();
  expect(r.n).toBeGreaterThan(20);
  expect(r.src).toBeGreaterThan(3);
  await page.locator('#nav [data-v="news"]').click();
  await expect(page.locator('#v-news h1')).toHaveText('Actus');
  await expect(page.locator('#v-news .brand .pill')).toHaveCount(0);
});
