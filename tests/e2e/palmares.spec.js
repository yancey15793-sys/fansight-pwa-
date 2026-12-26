import { test, expect, boot } from '../support/fixtures.js';

/* Demande n° 70 (25 décembre 2026) : le palmarès d'une équipe a son onglet. Chaque trophée porte son logo (celui d'ESPN quand
   la compétition est dans le catalogue, sinon celui de Wikidata, sinon une coupe dessinée) et ses saisons gagnées en pastilles.
   L'ordre : la Ligue des champions, le championnat, les coupes internationales, les coupes nationales, les supercoupes après les coupes. */

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
// les compétitions servies par le test : [nom français, nom anglais, logo Wikidata (P154)]
const C = {
  Q18756: ['Ligue des champions de l’UEFA', 'UEFA Champions League'], Q9448: ['Premier League', 'Premier League'],
  Q193263: ['Football League First Division', 'Football League First Division', 'Football League First Division logo.svg'],
  Q18760: ['Ligue Europa', 'UEFA Europa League'], Q220806: ['Supercoupe de l’UEFA', 'UEFA Super Cup'],
  Q19570: ['Coupe d’Angleterre de football', 'FA Cup'], Q179875: ['FA Community Shield', 'FA Community Shield', 'Absent.png'],
  Q190370: ['Coupe du monde des clubs de la FIFA', 'FIFA Club World Cup'] };
// les saisons gagnées : [début, fin] pour une saison, [année] pour un match unique
const S2 = (...e) => e.map(y => [y - 1, y]);
const W = { Q18756: S2(1977, 1978, 1981, 1984, 2005, 2019, 1979), Q9448: S2(2020), Q193263: S2(1988, 1990), Q18760: S2(2001), Q190370: [[2019]],
  Q220806: [[2001], [2019], [2005]], Q19570: S2(2006, 2022), Q179875: [[2001], [2006], [2022], [1990], [1989]] };
const route = async (page, calls = []) => {
  await page.route(/\/summary\?event=/, r => r.fulfill({ json: {} }));
  await page.route(/a\.espncdn\.com\/i\/leaguelogos\//, r => r.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route(/commons\.wikimedia\.org/, r => { calls.push(r.request().url()); return /Absent/.test(r.request().url()) ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ body: PNG, contentType: 'image/png' }); });
  await page.route(/wikidata\.org/, r => { const u = new URL(r.request().url());
    if (u.hostname === 'query.wikidata.org') { const b = []; Object.entries(W).forEach(([c, L]) => L.forEach((y, i) => { const o = { s: { value: 'http://www.wikidata.org/entity/S' + c + i }, c: { value: 'http://www.wikidata.org/entity/' + c } };
      if (y.length > 1) { o.b1 = { value: String(y[0]) }; o.e1 = { value: String(y[1]) }; } else o.t1 = { value: String(y[0]) }; b.push(o); }));
      return r.fulfill({ json: { results: { bindings: b } } }); }
    if (u.searchParams.get('action') === 'wbsearchentities') return r.fulfill({ json: { search: [{ id: 'Q1130849', description: 'association football club in Liverpool, England' }] } });
    const entities = {}; (u.searchParams.get('ids') || '').split('|').forEach(q => { const c = C[q];
      entities[q] = c ? { labels: { fr: { value: c[0] }, en: { value: c[1] } }, claims: c[2] ? { P154: [{ rank: 'normal', mainsnak: { datavalue: { value: c[2] } } }] } : {} } : { claims: {} }; });
    return r.fulfill({ json: { entities } }); });
};
const box = page => page.locator('#page .lbx', { has: page.locator('.bxh h2', { hasText: 'Palmarès' }) });
const openPalm = async page => {
  await page.evaluate(() => openTeam('pl', '364'));
  await page.locator('#page .tabs [data-k="palm"]').click({ timeout: 15000 });
  await expect(box(page)).toHaveCount(1, { timeout: 15000 });
};

test('l’onglet Palmarès : le dernier onglet, l’Aperçu sans palmarès, l’ordre des compétitions et les logos', async ({ page }) => {
  const calls = []; await route(page, calls); await boot(page); await openPalm(page);
  const tabs = await page.locator('#page .tabs [data-act="pg-tab"]').allTextContents();
  expect(tabs).toEqual(['Aperçu', 'Actus', 'Matchs', 'Saisons', 'Stats', 'Classement', 'Effectif', 'Palmarès']);
  await expect(page.locator('#page .tabs [data-k="palm"]')).toHaveAttribute('aria-pressed', 'true');
  const pm = box(page);
  await expect(pm.locator('.pmr b')).toHaveText(['Ligue des champions de l’UEFA', 'Football League First Division', 'Premier League', 'Coupe du monde des clubs de la FIFA',
    'Ligue Europa', 'Supercoupe de l’UEFA', 'Coupe d’Angleterre de football', 'FA Community Shield']);
  await expect(pm.locator('.pmn')).toHaveText(['7', '2', '1', '1', '1', '3', '2', '5']);
  await expect(pm.locator('.xifm')).toHaveText('22 titres');
  // les logos : ESPN pour la Ligue des champions, Wikidata (Wikimedia Commons) pour l'ancienne First Division, une coupe sinon
  const src = i => pm.locator('.pmr').nth(i).locator('.pmlg img').getAttribute('src');
  expect(await src(0)).toBe('https://a.espncdn.com/i/leaguelogos/soccer/500/2.png');
  expect(await src(1)).toBe('https://commons.wikimedia.org/wiki/Special:FilePath/Football_League_First_Division_logo.svg?width=96');
  expect(await src(6)).toBe('https://a.espncdn.com/i/leaguelogos/soccer/500/40.png'); // la FA Cup, d'après son nom anglais
  await expect(pm.locator('.pmr').nth(3).locator('.pmlg img')).toHaveCount(0); // ni ESPN ni Wikidata : la coupe
  await expect(pm.locator('.pmr').nth(3).locator('.pmlg svg')).toHaveCount(1);
  // une image qui ne se charge pas s'efface et laisse la coupe
  await expect(pm.locator('.pmr').nth(7).locator('.pmlg img')).toHaveCount(0);
  await expect(pm.locator('.pmr').nth(7).locator('.pmlg svg')).toHaveCount(1);
  expect(calls.some(u => /Absent\.png/.test(u))).toBe(true);
  // l'Aperçu n'a plus la boîte
  await page.locator('#page .tabs [data-k="res"]').click();
  await expect(page.locator('#page .lbx .bxh h2').first()).toBeVisible({ timeout: 15000 });
  await expect(box(page)).toHaveCount(0);
  // le cache garde de quoi retrouver le logo et les saisons
  const e = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.palm'))['pl:364']);
  expect(e.v).toBe(3);
  expect(e.rows.find(x => x.q === 'Q193263')).toMatchObject({ en: 'Football League First Division', lg: 'Football League First Division logo.svg', ys: ['1989-90', '1987-88'] });
});

test('les saisons gagnées en pastilles : la plus récente en tête, six d’abord, puis « + 1 » et « Réduire »', async ({ page }) => {
  await route(page); await boot(page); await openPalm(page);
  const r0 = box(page).locator('.pmr').first();
  await expect(r0.locator('.pmy span')).toHaveText(['2018-19', '2004-05', '1983-84', '1980-81', '1978-79', '1977-78']);
  await expect(r0.locator('.pmy span').first()).toHaveCSS('color', /rgb\(/);
  const more = r0.locator('.pmmo');
  await expect(more).toHaveText('+ 1'); await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await expect(r0.locator('.pmy span')).toHaveCount(7); await expect(r0.locator('.pmy span').last()).toHaveText('1976-77');
  await expect(r0.locator('.pmmo')).toHaveText('Réduire'); await expect(r0.locator('.pmmo')).toHaveAttribute('aria-expanded', 'true');
  await r0.locator('.pmmo').click();
  await expect(r0.locator('.pmy span')).toHaveCount(6);
  // un match unique : l'année seule ; une ligne de moins de six saisons n'a pas de bouton
  const sup = box(page).locator('.pmr', { hasText: 'Supercoupe' });
  await expect(sup.locator('.pmy span')).toHaveText(['2019', '2005', '2001']); await expect(sup.locator('.pmmo')).toHaveCount(0);
  await expect(box(page).locator('.pmr', { hasText: 'Community Shield' }).locator('.pmy span')).toHaveText(['2022', '2006', '2001', '1990', '1989']);
});

test('les groupes du palmarès dans les autres sports et pour une sélection ; l’onglet quitté quand le palmarès disparaît', async ({ page }) => {
  await route(page); await boot(page);
  const g = await page.evaluate(() => [
    { c: 'National Basketball Association', en: 'National Basketball Association' }, { c: 'NBA Cup', en: 'NBA Cup' }, { c: 'Coupe Stanley', en: 'Stanley Cup' },
    { c: 'Coupe du monde de football', en: 'FIFA World Cup' }, { c: 'Coupe des confédérations', en: 'FIFA Confederations Cup' }, { c: 'Coupe de France de football', en: 'Coupe de France' },
    { c: 'Trophée des champions', en: 'Trophée des champions' }].map(x => [palGrp(x), palSup(x)]));
  expect(g).toEqual([[1, 0], [3, 0], [1, 0], [0, 0], [2, 0], [3, 0], [3, 1]]);
  await openPalm(page);
  await page.evaluate(() => { D.palm['pl:364'] = { v: 3, at: Date.now(), miss: 1 }; renderPage(); });
  await expect(page.locator('#page .tabs [data-k="palm"]')).toHaveCount(0);
  await expect(page.locator('#page .tabs [data-k="res"]')).toHaveAttribute('aria-pressed', 'true');
});

test('à 320 px, le palmarès ne déborde pas et aucun nom n’est coupé', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await route(page); await boot(page); await openPalm(page);
  await box(page).locator('.pmr').first().locator('.pmmo').click();
  expect(await page.evaluate(() => ({ o: $('#page').scrollWidth - $('#page').clientWidth,
    c: $$('#page .pmr b, #page .pmy span').filter(e => e.scrollWidth > e.clientWidth + 1).length,
    w: $$('#page .pmy').filter(e => e.getBoundingClientRect().right > $('#page .lbx').getBoundingClientRect().right).length }))).toEqual({ o: 0, c: 0, w: 0 });
});
