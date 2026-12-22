import { test, expect, boot } from '../support/fixtures.js';

/* Demande n° 34, partie 1 : classement par conférence, ligue et division dans les ligues américaines ;
   retour arrière qui ramène là où on s'était arrêté ; images des « Dernières actus » de l'Aperçu. */

const openLeagueTable = async (page, lk) => {
  await boot(page);
  await page.evaluate(lk => openLeague(lk, 'table'), lk);
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page .strow').first()).toBeVisible({ timeout: 15000 });
};
const eyebrows = page => page.locator('#page .pgsec.eyebrow').allTextContents();

test('NBA : Conférence, Ligue et Division, chacun avec ses groupes', async ({ page }) => {
  await openLeagueTable(page, 'nba');
  const seg = page.locator('#page .stlv button');
  await expect(seg).toHaveText(['Conférence', 'Ligue', 'Division']);
  await expect(seg.first()).toHaveClass(/\bon\b/);
  expect(await eyebrows(page)).toEqual(['Conférence Est', 'Conférence Ouest']);
  // toute la ligue : un seul tableau de 30, numéroté de 1 à 30 et rangé par bilan
  await seg.nth(1).click();
  await expect(page.locator('#page .strow')).toHaveCount(30, { timeout: 15000 });
  expect(await eyebrows(page)).toEqual([]);
  const rk = await page.locator('#page .strow > span:first-child').allTextContents();
  expect(rk).toEqual(Array.from({ length: 30 }, (_, i) => String(i + 1)));
  const pct = (await page.locator('#page .strow').evaluateAll(a => a.map(b => parseFloat(b.lastElementChild.textContent))));
  expect(pct).toEqual([...pct].sort((x, y) => y - x));
  // par division : six groupes de cinq, aux noms en français
  await seg.nth(2).click();
  await expect(page.locator('#page .strow')).toHaveCount(30, { timeout: 15000 });
  expect(await eyebrows(page)).toEqual(['Division Atlantique', 'Division Centrale', 'Division Sud-Est', 'Division Nord-Ouest', 'Division Pacifique', 'Division Sud-Ouest']);
  expect(await page.locator('#page .strow > span:first-child').allTextContents()).toEqual(Array(6).fill(['1', '2', '3', '4', '5']).flat());
  // le choix reste sur la page d'un onglet à l'autre
  await page.locator('#page nav.tabs [data-k="news"]').click();
  await page.locator('#page nav.tabs [data-k="table"]').click();
  await expect(page.locator('#page .stlv button').nth(2)).toHaveClass(/\bon\b/);
  // la page d'un club a le même segment
  const id = await page.locator('#page .strow').first().getAttribute('data-id');
  await page.locator('#page .strow').first().click();
  await page.locator('#page nav.tabs [data-k="table"]').click();
  await expect(page.locator('#page .stlv button')).toHaveText(['Conférence', 'Ligue', 'Division']);
  await expect(page.locator(`#page .strow.me[data-id="${id}"]`)).toHaveCount(1);
});

test('NHL : divisions ; football : pas de segment', async ({ page }) => {
  await openLeagueTable(page, 'nhl');
  await page.locator('#page .stlv button', { hasText: 'Division' }).click();
  await expect(page.locator('#page .strow')).toHaveCount(32, { timeout: 15000 });
  expect(await eyebrows(page)).toEqual(['Division Atlantique', 'Division Métropolitaine', 'Division Centrale', 'Division Pacifique']);
  await page.locator('#page [data-act="pg-back"]').click();
  await page.evaluate(() => openLeague('pl', 'table'));
  await expect(page.locator('#page .strow').first()).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#page .stlv')).toHaveCount(0);
});

test('retour arrière : la page précédente, son onglet et sa position ; chaque vue garde la sienne', async ({ page }) => {
  await openLeagueTable(page, 'nba');
  const pg = page.locator('#page');
  await pg.evaluate(e => { e.scrollTop = 900; });
  const y = await pg.evaluate(e => e.scrollTop); expect(y).toBeGreaterThan(400);
  await page.evaluate(() => $$('#page .strow')[20].click()); // sans faire défiler jusqu'à la ligne
  await expect.poll(() => pg.evaluate(e => e.scrollTop)).toBe(0);
  await page.locator('#page [data-act="pg-back"]').click();
  await expect(page.locator('#page nav.tabs [data-k="table"]')).toHaveClass(/\bon\b/);
  expect(await pg.evaluate(e => e.scrollTop)).toBe(y);
  await expect(pg).toHaveClass(/\bcmp\b/);
  // d'un onglet à l'autre, chacun retrouve sa position
  await page.locator('#page nav.tabs [data-k="news"]').click();
  expect(await pg.evaluate(e => e.scrollTop)).toBe(0);
  await page.locator('#page nav.tabs [data-k="table"]').click();
  expect(await pg.evaluate(e => e.scrollTop)).toBe(y);
  await page.locator('#page [data-act="pg-back"]').click();
  await expect(pg).not.toHaveClass(/\bon\b/);
  // la barre du bas : Matchs, puis l'accueil, qui revient où il était
  await page.evaluate(() => window.scrollTo(0, 700));
  const hy = await page.evaluate(() => window.scrollY); expect(hy).toBeGreaterThan(300);
  await page.evaluate(() => go('games'));
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.evaluate(() => go('home'));
  expect(await page.evaluate(() => window.scrollY)).toBe(hy);
});

test('Aperçu du club : les Dernières actus portent l’image de l’article', async ({ page }) => {
  const T0 = Date.parse('2026-12-17T22:18:00Z');
  const n = (id, title, hAgo, img) => ({ id, title, link: 'https://www.lequipe.fr/' + id, date: T0 - hAgo * 3600e3, desc: title, img, src: 'L’Équipe', sid: 'x-eq', sport: 'soccer', lgKey: null, teamKey: null });
  const ls = { 'sifflet.news': { at: T0 - 600e3, src: {}, items: [n('a1', 'Liverpool : Arne Slot prépare la réception d’Arsenal', 1, 'https://a.espncdn.com/photo/2026/1217/a1.jpg'), n('a2', 'Liverpool : Mohamed Salah encore décisif', 3, 'https://a.espncdn.com/photo/2026/1217/a2.jpg')] } };
  await page.route(u => /[?&]url=|\/news(\?|$)|\.rss|\/feed|\/rss/.test(u.href), r => r.abort());
  await boot(page, { ls });
  await page.evaluate(() => openTeam('pl', '364'));
  const box = page.locator('#page .pgsec.eyebrow', { hasText: 'Dernières actus' });
  await expect(box).toHaveCount(1, { timeout: 15000 });
  const rows = page.locator('#page .nrow.th');
  expect(await rows.count()).toBeGreaterThan(0);
  await expect(rows.first().locator('img.thumb')).toHaveAttribute('src', /espncdn\.com\/photo/);
});
