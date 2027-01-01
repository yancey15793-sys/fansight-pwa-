import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Demande n° 72, partie 3 (prototype validé le 26 décembre 2026) : neuf championnats (Ligue 2, Championship, LaLiga 2,
// Serie B, 2. Bundesliga, Keuken Kampioen Divisie, MLS, Brasileirão, Saudi Pro League) et dix coupes (MLS, Brésil,
// Arabie saoudite). Données d'ESPN enregistrées le 26 décembre 2026 (horloge des tests : 17 décembre).
const store = (x = {}) => ({ onboarded: true, spo0: 1, fav: ['L:l2', 'L:chp', 'L:mls', 'L:bsa', 'L:spl', 'L:ll2', 'L:sb', 'L:bl2', 'L:kkd', 'L:cdb', 'L:lib', 'L:sud', 'L:acl', 'L:kc'], ...x });
const pick = async (page, k) => {
  const b = page.locator(`#v-home .comps .spt[data-k="${k}"]`);
  if (await b.count()) await b.click();
  await expect(page.locator('#v-home .lhh h1')).toBeVisible();
};
const table = page => page.locator('section[aria-labelledby="lht"]');
const zones = page => table(page).locator('.cgz'); // les zones, en toutes lettres au-dessus des clubs qu'elles concernent

test('feuille des compétitions : les neuf championnats après la Liga Portugal, les coupes après la Coupe d’Italie, la Recopa avec les supercoupes', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await page.locator('#v-home .comps .spt.add').click();
  const foot = await page.locator('#sheet .cpsp').filter({ has: page.locator('.eyebrow', { hasText: /^Football$/ }) }).locator('.cprow b').allTextContents();
  const i = foot.indexOf('Liga Portugal');
  expect(foot.slice(i + 1, i + 10)).toEqual(['Ligue 2', 'Championship', 'LaLiga 2', 'Serie B', '2. Bundesliga', 'Keuken Kampioen Divisie', 'Brasileirão', 'MLS', 'Saudi Pro League']);
  const all = await page.locator('#sheet .cprow b').allTextContents();
  const j = all.indexOf('Coupe d’Italie');
  expect(all.slice(j + 1, j + 10)).toEqual(['US Open Cup', 'Leagues Cup', 'Coupe des champions de la Concacaf', 'Coupe du Brésil', 'Copa Libertadores', 'Copa Sudamericana', 'Coupe du Roi saoudienne', 'Ligue des champions de l’AFC', 'AFC Champions League Two']);
  expect(all.indexOf('Recopa Sudamericana')).toBe(all.indexOf('Coupe intercontinentale') + 1);
});

test('coupes du calendrier d’un club : nationales pour une 2e division, les siennes seulement hors d’Europe', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  const k = await page.evaluate(() => Object.fromEntries(['l2', 'chp', 'll2', 'sb', 'bl2', 'kkd', 'mls', 'bsa', 'spl', 'l1', 'pl'].map(lk => [lk, tcupKeys(lk).slice().sort()])));
  expect(k.l2).toEqual(['cdf', 'fci', 'sue', 'ucl', 'uecl', 'uel']); // la Coupe de France, pas le Trophée des champions
  expect(k.chp).toEqual(['efl', 'fac', 'fci', 'sue', 'ucl', 'uecl', 'uel']); // pas le Community Shield
  expect(k.ll2).toContain('cdr'); expect(k.ll2).not.toContain('sce');
  expect(k.sb).toContain('cit'); expect(k.sb).not.toContain('sci');
  expect(k.bl2).toContain('dfb'); expect(k.bl2).not.toContain('sca');
  expect(k.mls).toEqual(['ccc', 'fci', 'lgc', 'usoc']);
  expect(k.bsa).toEqual(['cdb', 'fci', 'lib', 'rec', 'sud']);
  expect(k.spl).toEqual(['acl', 'acl2', 'fci', 'kc']);
  for (const lk of ['l1', 'pl']) for (const c of ['usoc', 'lgc', 'ccc', 'cdb', 'lib', 'sud', 'rec', 'kc', 'acl', 'acl2']) expect(k[lk]).not.toContain(c);
});

test('MLS : tours des playoffs lus dans le nom de la saison d’ESPN', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  const r = await page.evaluate(() => ['mls-cup', 'eastern-conference-playoffs---wild-card', 'western-conference-playoffs---round-one', 'eastern-conference-playoffs---semifinals', 'western-conference-playoffs---final', 'regular-season', ''].map(mlsRd));
  expect(r).toEqual(['Finale de la MLS Cup', 'Playoffs, wild card · Conférence Est', 'Playoffs, 1er tour · Conférence Ouest', 'Playoffs, demi-finale de conférence · Conférence Est', 'Finale de la Conférence Ouest', '', '']);
});

test('Ligue 2 : journée et classement avec la montée et le barrage de montée', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'l2');
  await expect(page.locator('#lhm')).toHaveText(/journée/, { timeout: 15000 });
  await expect(table(page).locator('.lcrw:not(.hd)').first()).toBeVisible({ timeout: 15000 });
  await expect(zones(page).filter({ hasText: /\S/ })).toHaveText(['Montée', 'Barrage de montée']);
});

test('MLS : la finale de la MLS Cup en titre, le classement une conférence à la fois', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'mls');
  await expect(page.locator('#lhm')).toHaveText(/Finale de la MLS Cup/, { timeout: 15000 });
  const tb = table(page);
  await expect(tb.locator('.lcsg button')).toHaveText(['Est', 'Ouest'], { timeout: 15000 });
  const est = await tb.locator('.lcrw:not(.hd) b').allTextContents();
  await tb.locator('.lcsg button', { hasText: 'Ouest' }).click();
  await expect(tb.locator('.lcsg button[aria-pressed="true"]')).toHaveText('Ouest');
  expect(await tb.locator('.lcrw:not(.hd) b').allTextContents()).not.toEqual(est);
  await expect(zones(page).first()).toHaveText('Playoffs, 1er tour');
});

for (const [lk, from, n] of [['bsa', 17, 20], ['spl', 16, 18]]) {
  test(`${lk === 'bsa' ? 'Brasileirão' : 'Saudi Pro League'} : relégation par la règle, du ${from}e au ${n}e`, async ({ page }) => {
    await boot(page, { store: store() }); await homeReady(page);
    await page.evaluate(lk => openLeague(lk, 'table'), lk);
    const rows = page.locator('#page-in .strow');
    await expect(rows).toHaveCount(n, { timeout: 15000 });
    const rel = await rows.evaluateAll(r => r.map((e, i) => e.classList.contains('zc-rel') ? i + 1 : 0).filter(Boolean));
    expect(rel).toEqual(Array.from({ length: n - from + 1 }, (_, i) => from + i));
    await expect(page.locator('#page-in .lhleg')).toContainText('Relégation');
  });
}

test('bulle du Brasileirão : ses coupes dedans, les coupes continentales dites comme telles', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'bsa');
  await page.locator('#v-home .comps .spt.mg.on .chv').click();
  const it = page.locator('#cmenu [data-act="comp-go"]');
  await expect(it.locator('b')).toHaveText(['Brasileirão', 'Coupe du Brésil', 'Copa Libertadores', 'Copa Sudamericana']);
  await expect(it.locator('small')).toHaveText(['Championnat', 'Coupe nationale', 'Coupe continentale', 'Coupe continentale']);
});

test('Al Nassr : la Ligue des champions de l’AFC dans le mois du club', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await page.evaluate(() => openTeam('spl', '817'));
  await page.locator('#page-in [data-act="pg-tab"]', { hasText: 'Matchs' }).click();
  await expect(page.locator('#page-in')).toContainText('Ligue des champions de l’AFC', { timeout: 20000 });
  await expect(page.locator('#page-in')).toContainText('Saudi Pro League');
});

test('diffuseurs : beIN Sports pour la Ligue 2, Apple TV pour la MLS', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  expect(await page.evaluate(() => [TV_FR.l2, TV_FR.mls])).toEqual(['beIN Sports', 'Apple TV']);
});
