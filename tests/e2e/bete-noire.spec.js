import { test, expect, boot, homeReady, FAVS, method } from '../support/fixtures.js';

// N° 3 de la liste du 29 décembre 2026 au soir : « Sa bête noire » (fonctions `bn…`, `teamNoir`), sous la liste des saisons d'un club.
// Les saisons passées sont posées telles que l'app les garde (`sifflet.histo`) : aucun appel de plus. La saison en cours est celle du
// 17 décembre 2026 ; ses matchs comptent aussi, donc les bilans attendus se lisent avec elle.
const box = page => page.locator('#page section[aria-labelledby="bnb"]');
// n matchs contre un adversaire, répartis sur des saisons : { adversaire: 'VVNDD' }
const pose = async (page, k, B, y0, y1) => { await page.evaluate(([k, B, y0, y1]) => { const H = {}; for (let y = y0; y <= y1; y++) H[y] = ''; let y = y0; Object.entries(B).forEach(([op, r]) => [...r].forEach(c => { H[y] += c + op; y = y === y1 ? y0 : y + 1; })); hsStore()[k] = H; }, [k, B, y0, y1]); };
const ouvre = async (page, lk, id) => { await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]); await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="sea"]').click(); };
// le bilan de la saison en cours contre un adversaire, lu dans l'app
const now26 = (page, id) => page.evaluate(id => { const p = pgTop(), r = { V: 0, N: 0, D: 0 }; ryState(p).ln.forEach(x => { if (String(x.g[wkSide(x.g, p.id) === 'home' ? 'away' : 'home'].id) === id) r[x.r]++; }); return r; }, id);
const R = (v, n, d) => 'V'.repeat(v) + 'N'.repeat(n) + 'D'.repeat(d);

test('Liverpool : le plus dur, le plus facile, tous les autres à déplier, et la rivalité au toucher', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); await boot(page); await homeReady(page);
  // 360 Man Utd, 359 Arsenal, 363 Chelsea, 368 Everton, 349 Bournemouth ; 999 : un club qui n'est plus en Premier League ; 331 Brighton : trop peu de matchs
  await pose(page, 'pl:364', { 360: R(2, 3, 15), 359: R(4, 8, 8), 363: R(8, 4, 8), 368: R(12, 5, 3), 349: R(17, 1, 2), 999: R(0, 0, 20), 331: R(0, 0, 3) }, 2005, 2025); await ouvre(page, 'pl', '364'); const b = box(page);
  await expect(b.locator('h2')).toHaveText('Sa bête noire', { timeout: 15000 }); await expect(b.locator('.bxsub')).toHaveText('Ses adversaires de cette saison, depuis 2005-06');
  const m = await now26(page, '360'), v = 2 + m.V, n = 20 + m.V + m.N + m.D; await expect(b.locator('.ryln')).toHaveText(`Man United : ${v} victoires en ${n} matchs.`.replace('Man United', await page.evaluate(() => bnNm(D.stand.pl.groups[0].entries.find(e => e.team.id === '360').team))));
  await expect(b.locator('.avr')).toHaveCount(2); await expect(b.locator('.avr').first()).toContainText(`${v}‑${3 + m.N}‑${15 + m.D} en ${n} matchs`); await expect(b.locator('.avr .r b').first()).toHaveText(`${Math.round(v / n * 100)} %`); await expect(b.locator('.avr').nth(1)).toContainText('Bournemouth'); await expect(b.locator('.avr .tx>small:first-child')).toHaveText(['Lui réussit le moins', 'Lui réussit le mieux']);
  // la liste : ni l'ancien adversaire, ni celui de trop peu de matchs
  await expect(b.locator('.bnr')).toHaveCount(0); await b.locator('.srh').click(); await expect(b.locator('.bnr')).toHaveCount(5); const pc = await b.locator('.bnr em').allTextContents(); expect(pc.map(x => parseInt(x))).toEqual(pc.map(x => parseInt(x)).sort((x, y) => x - y));
  await method(b); await expect(b.locator('.bxs')).toContainText('Calcul FanSight d’après les résultats d’ESPN, en championnat, avec 8 matchs au moins contre chacun. Bilan : victoires, nuls, défaites. ESPN n’a pas tous les matchs de certaines saisons.');
  expect(await page.locator('#page .lbx h2').allTextContents()).toEqual(expect.arrayContaining(['Les saisons', 'Sa bête noire'])); const t = await page.locator('#page .lbx h2').allTextContents(); expect(t.indexOf('Sa bête noire')).toBe(t.indexOf('Les saisons') + 1);
  await b.locator('.avr').first().click(); await expect.poll(() => page.evaluate(() => { const p = pgTop(); return [p.kind, p.a, p.b]; })).toEqual(['riv', '364', '360']); expect(errs).toEqual([]);
});

test('Knicks : les ex æquo sont tous nommés ; masqué sans spoiler', async ({ page }) => {
  await boot(page); await homeReady(page); await page.evaluate(() => openTeam('nba', '18')); await expect.poll(() => page.evaluate(() => ((ryState(pgTop()) || {}).ln || []).length), { timeout: 15000 }).toBe(27);
  // trois adversaires de l'Ouest pas encore joués cette saison finissent sur le même bilan
  const free = await page.evaluate(() => { const p = pgTop(), S = new Set(ryState(p).ln.map(x => String(x.g[wkSide(x.g, p.id) === 'home' ? 'away' : 'home'].id))); return D.stand.nba.groups.flatMap(g => g.entries).map(e => [String(e.team.id), bnNm(e.team)]).filter(([i]) => i !== '18' && !S.has(i)).slice(0, 5); }); expect(free).toHaveLength(5);
  const [a, b1, c, d, e] = free; await pose(page, 'nba:18', { [a[0]]: R(3, 0, 12), [b1[0]]: R(3, 0, 12), [c[0]]: R(3, 0, 12), [d[0]]: R(9, 0, 6), [e[0]]: R(12, 0, 3) }, 2006, 2026);
  await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="sea"]').click(); const b = box(page); await expect(b.locator('.ryln')).toHaveText(new RegExp(' : 3\\svictoires en 15\\smatchs chacun\\.$'), { timeout: 15000 }); for (const x of [a, b1, c]) await expect(b.locator('.ryln')).toContainText(x[1]);
  await expect(b.locator('.avr')).toHaveCount(4); await expect(b.locator('.avr').last()).toContainText(e[1]); await expect(b.locator('.avr .r b').last()).toHaveText('80 %'); await method(b); await expect(b.locator('.bxs')).toContainText('en saison régulière, avec 12 matchs au moins contre chacun. Touche un adversaire pour voir leur rivalité, playoffs compris.');
  await page.evaluate(() => { S.spoiler = { nba: true }; save(); renderPage(); }); await expect(b).toHaveCount(0);
});

test('un stockage abîmé est écarté ; pas de boîte avec moins de quatre adversaires', async ({ page }) => {
  await boot(page, { ls: { 'sifflet.histo': { 'pl:364': { 2020: 'V360D359', 2021: '<b>', an: 'V1', 2022: 5 }, 'x y:1': { 2020: 'V1' }, 'pl:a': {}, 'nba:18': [] } } }); await homeReady(page);
  expect(await page.evaluate(() => hsStore())).toEqual({ 'pl:364': { 2020: 'V360D359' } });
  await pose(page, 'pl:364', { 360: R(2, 3, 15), 359: R(4, 8, 8), 363: R(8, 4, 8) }, 2005, 2025); await ouvre(page, 'pl', '364'); await expect(page.locator('#page section[aria-labelledby="ssl"]')).toBeVisible(); await expect(box(page)).toHaveCount(0);
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : rien de coupé ni de débordant`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 }); await boot(page, { store: { fav: FAVS, onboarded: true, comp: 'all', spo0: 1, theme } }); await homeReady(page);
  await pose(page, 'pl:364', { 360: R(2, 3, 15), 359: R(4, 8, 8), 363: R(8, 4, 8), 368: R(12, 5, 3), 393: R(10, 1, 9), 349: R(17, 1, 2) }, 2005, 2025); await ouvre(page, 'pl', '364'); const b = box(page); await b.locator('.srh').click({ timeout: 15000 }); await expect(b.locator('.bnr').first()).toBeVisible();
  expect(await b.evaluate(b => [document.documentElement.scrollWidth <= innerWidth, [...b.querySelectorAll('*')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline' && !x.closest('svg')).map(x => x.className + ' ' + x.textContent.slice(0, 40))])).toEqual([true, []]);
});
