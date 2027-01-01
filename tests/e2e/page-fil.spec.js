import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// La page d'un club et d'un joueur, au fil (prototype validé par Yancey le 31 décembre 2026, « Oui ») : fonctions `cg…`.
// Les pages elles-mêmes sont vérifiées dans page-club, joueur-range, page-joueur et semaine ; ici, les cas que l'œil a trouvés.
// Horloge des tests : jeudi 17 décembre 2026.
const box = (page, id) => page.locator(`#page section[aria-labelledby="${id}"]`);
const T0 = Date.parse('2026-12-17T22:18:00Z'), DAY = 864e5;
const ouvre = async (page, lk, id) => { await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]); await expect(box(page, 'plb')).toBeVisible({ timeout: 15000 }); };
// un match à venir fabriqué, au format de l'app, contre un club du même championnat
const match = (page, o) => page.evaluate(o => { const p = pgTop(), d = { games: [] }, t = (id, n) => ({ id, name: n, short: n, abbr: n.slice(0, 3).toUpperCase(), logo: '', score: '' }), g = Object.assign({ id: '99001', lk: 'pl', sport: 'soccer', state: 'pre', stName: 'STATUS_SCHEDULED', date: o.date, home: t('364', 'Liverpool'), away: t('359', 'Arsenal'), venue: 'Anfield' }, o.g || {});
  const e = document.createElement('div'); e.innerHTML = cgNext(p, d.games.concat(g), [g]); return e.textContent.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' '); }, o);

test('l’heure pas encore fixée se lit en entier, en grand comme en petit', async ({ page }) => {
  await boot(page); await homeReady(page); await ouvre(page, 'pl', '364');
  const w = await page.evaluate(() => { const p = document.querySelector('#page .pfr.big .pfh'); p.className = 'pfh mot'; p.textContent = 'À fixer'; const q = document.querySelector('#page .pfg.sm .pfh'); q.className = 'pfh mot'; q.textContent = 'À fixer'; return [p, q].map(e => { const r = document.createRange(); r.selectNodeContents(e); return [e.getBoundingClientRect().width >= r.getBoundingClientRect().width - 1, r.getBoundingClientRect().height > 15, getComputedStyle(e).borderRadius]; }); });
  expect(w).toEqual([[true, true, '0px'], [true, true, '0px']]);
});

test('un match de la saison prochaine ne parle ni du rang ni de l’écart de la saison finie ; terrain neutre dit', async ({ page }) => {
  await boot(page); await homeReady(page); await ouvre(page, 'pl', '364');
  const pres = await match(page, { date: T0 + 5 * DAY }); expect(pres).toContain('Liverpool est à'); expect(pres).toMatch(/Arsenal ?1er/);
  const loin = await match(page, { date: T0 + 60 * DAY }); expect(loin).toContain('Arsenal'); expect(loin).toContain('À domicile, Anfield.'); expect(loin).not.toMatch(/Liverpool est|1er/);
  expect(await match(page, { date: T0 + 5 * DAY, g: { neu: 1 } })).toContain('Sur terrain neutre, Anfield.');
});

test('une photo ou un portrait qui ne répond pas : la page se refait sans trou', async ({ page }) => {
  await boot(page); await homeReady(page); await page.evaluate(() => openAth('nba', '3112335')); await expect(box(page, 'pasu')).toBeVisible({ timeout: 15000 });
  const po = page.locator('#page .pgpo'); await expect(po).toHaveCount(1); await po.evaluate(e => { e.dispatchEvent(new Event('error')); }); await expect(po).toHaveCount(0);
  await expect(page.locator('#page h1')).toContainText('Jokić'.slice(0, 4)); await expect(box(page, 'pasu')).toBeVisible();
});

test('« Je le regarde plus tard » : la page d’un club garde son prochain match et ses liens, sans rang ni forme', async ({ page }) => {
  const at = T0 - 2 * 36e5, eq = (i, n, b) => ({ i, n, f: n, b, l: '' });
  await boot(page, { store: { onboarded: true, spo0: 1, fav: FAVS, later: { 99002: { d: at, at: at - 36e5, lk: 'pl', h: eq('364', 'Liverpool', 'LIV'), a: eq('359', 'Arsenal', 'ARS') } } } }); await homeReady(page);
  await page.evaluate(() => openTeam('pl', '364')); await expect(box(page, 'rgg')).toBeVisible({ timeout: 15000 }); await expect(box(page, 'tnx')).toBeVisible();
  for (const b of ['tfm', 'wkb', 'tcl', 'knb', 'tkp']) await expect(box(page, b)).toHaveCount(0); await expect(box(page, 'tnx')).not.toContainText('Liverpool est');
});

test('320 px : ni un nom ni un rang coupé au milieu', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 }); await boot(page); await homeReady(page); await ouvre(page, 'pl', '364');
  // chaque mot tient sur une seule ligne
  expect(await page.evaluate(() => { const bad = []; document.querySelectorAll('#page .pft .nm, #page .cgln b, #page .pfl0 b').forEach(e => { const w = document.createTreeWalker(e, 4); let n; while ((n = w.nextNode())) for (const m of n.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (r.getClientRects().length > 1) bad.push(m[0]); } }); return bad; })).toEqual([]);
  expect(await page.evaluate(() => $('#page').scrollWidth - $('#page').clientWidth)).toBeLessThanOrEqual(0);
});
