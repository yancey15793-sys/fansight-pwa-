import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Classement FanSight de l'UFC (demande n° 71) : calculé sur les combats de l'UFC des 24 derniers mois chez ESPN. Une victoire
// rapporte 10 points, 4 de plus par KO/TKO ou soumission, 6 de plus en cinq rounds, et la moitié des points de l'adversaire battu ;
// un nul 3 points ; un combat de plus d'un an compte pour moitié. Données des deux années enregistrées (horloge : 17 décembre 2026).
const XT = { xmm4895362: { name: 'Benoît Saint Denis', abbr: 'SAI', short: 'Saint Denis', l: 'ufc', espn: '4895362', m: [], kw: [], logo: '', col: '#2a2b2e', x: true, mm: 1 } };
const store = (extra = {}) => ({ onboarded: true, spo0: 1, fav: ['L:ufc', 'C:xmm4895362', 'L:pl'], xteams: XT, ...extra });
const mrReady = page => page.waitForFunction(() => MR.b && !MR.p, null, { timeout: 20000 });
const start = async (page, extra) => { await boot(page, { store: store(extra) }); await homeReady(page); await page.evaluate(() => mrLoad()); await mrReady(page); };
const rankTab = async page => { await page.evaluate(() => openLeague('ufc', 'rank')); await expect(page.locator('#page section[aria-labelledby="mrp"]')).toBeVisible(); };
const rows = page => page.locator('#page section[aria-labelledby="mrp"] .lhr.mrr');
const seg = (page, i) => page.locator('#page section[aria-labelledby="mrp"] .lhseg').nth(i).locator('button');

test('le barème : 10 points la victoire, +4 avant la limite, +6 en cinq rounds, la moitié des points du battu, un nul 3, moitié après un an', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const t = now(), D = 864e5;
    const bs = [[t - 100 * D, 'e1', 'Lightweight', 'ko', '1', '2', '1', 'w', 0], // A bat B par KO : 14
      [t - 50 * D, 'e2', 'Catch Weight', 'dec', '3', '1', '3', 'w', 1], // C bat A en cinq rounds : 10 + 6 + 14 / 2
      [t - 400 * D, 'e3', 'Welterweight', 'dec', '4', '5', '', 'd', 0], // nul il y a plus d'un an : 1,5 chacun
      [t - 500 * D, 'e4', 'W Strawweight', 'sub', '6', '7', '6', 'w', 0]]; // soumission il y a plus d'un an : 7
    const c = mrCalc(bs, t); return { S: c.S, dv: c.dv, m: c.L.m, f: c.L.f, lw: c.L.Lightweight };
  });
  expect(r.S).toEqual({ 1: 14, 3: 23, 4: 1.5, 5: 1.5, 6: 7 });
  expect(r.m).toEqual(['3', '1', '4', '5']); // un vaincu sans point n'est pas classé
  expect(r.f).toEqual(['6']);
  expect(r.dv['1']).toBe('Lightweight'); // le poids de compromis ne change pas la catégorie
  expect(r.dv['3']).toBeUndefined();
  expect(r.lw).toEqual(['1']);
});

test('l’onglet Classement : hommes, toutes catégories, 15 premiers, photo, pays, bilan, points, méthode signée FanSight', async ({ page }) => {
  await start(page); await rankTab(page);
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Calendrier', 'Classement', 'Actus']);
  await expect(seg(page, 0)).toHaveText(['Hommes', 'Femmes']);
  await expect(seg(page, 1)).toHaveText(['Toutes catégories', 'Lourds', 'Mi-lourds', 'Moyens', 'Mi-moyens', 'Légers', 'Plumes', 'Coqs', 'Mouches']);
  await expect(rows(page)).toHaveCount(16); // les 15 premiers, puis le combattant suivi (59e)
  await expect(rows(page).last()).toHaveClass(/\bme\b/);
  await expect(rows(page).last().locator('.p')).toHaveText('59');
  const r1 = rows(page).first();
  await expect(r1.locator('b')).toHaveText('Alexander Volkanovski');
  await expect(r1.locator('small')).toHaveText(/^Poids plumes · Australie · \d+-\d+-\d+$/);
  await expect(r1.locator('.c')).toHaveText('141');
  await expect(r1.locator('.mrfl')).toHaveCount(1);
  await expect(rows(page).nth(1).locator('b')).toHaveText('Joshua Van');
  const note = page.locator('#page section[aria-labelledby="mrp"] .zlnote');
  await expect(note).toContainText('Calcul FanSight, ce n’est pas le classement officiel de l’UFC.');
  await expect(note).toContainText('24 derniers mois');
  await expect(note).not.toContainText('mode sans spoiler');
  // femmes : la catégorie sans combattante classée n'a pas de puce
  await seg(page, 0).nth(1).click();
  await expect(seg(page, 1)).toHaveText(['Toutes catégories', 'Coqs', 'Mouches', 'Pailles']);
  await expect(rows(page).first().locator('b')).toHaveText('Joselyne Edwards');
  await expect(rows(page).first().locator('small')).toContainText('Poids coqs féminins');
  // une catégorie : le combattant suivi en évidence, sans la catégorie dans la ligne
  await seg(page, 0).first().click(); await seg(page, 1).filter({ hasText: 'Légers' }).click();
  await expect(page.locator('#page section[aria-labelledby="mrp"] .bxsub')).toHaveText('Poids légers · 15 premiers');
  await expect(rows(page).first().locator('b')).toHaveText('Quillan Salkilld');
  await expect(rows(page).first().locator('small')).not.toContainText('Poids');
  await expect(rows(page).nth(10)).toHaveClass(/\bme\b/);
  await expect(rows(page).nth(10).locator('b')).toHaveText('Benoît Saint Denis');
  await rows(page).first().click();
  await expect(page.locator('#page h1').first()).toHaveText(/Quillan Salkilld/i);
});

test('la page de l’UFC et la page d’un combattant : les cinq premiers et tes combattants, son rang dans sa catégorie', async ({ page }) => {
  await start(page); await page.evaluate(() => pickComp('ufc'));
  const b = page.locator('#v-home section[aria-labelledby="mmr"]');
  await expect(b.locator('.lhr.mrr')).toHaveCount(6);
  await expect(b.locator('.lhr.mrr.me b')).toHaveText('Benoît Saint Denis');
  await expect(b.locator('.lhr.mrr.me .p')).toHaveText('59');
  await expect(b.locator('.lhgap')).toHaveCount(1);
  await b.locator('.bxp').click();
  await expect(page.locator('#page section[aria-labelledby="mrp"]')).toBeVisible();
  await page.evaluate(() => { while (PG.stack.length) pgBack(); });
  await page.evaluate(() => openTeam('ufc', '4895362'));
  const m = page.locator('#page section[aria-labelledby="mmrk"]');
  await expect(m.locator('.f1sts b')).toHaveText(['11e', '59e', '64']);
  await expect(m.locator('.f1sts small')).toHaveText(['poids légers', 'toutes catégories', 'points']);
  await expect(m).toContainText('ce n’est pas le classement officiel');
  await m.locator('.bxp').click();
  await expect(page.locator('#page section[aria-labelledby="mrp"] .bxsub')).toHaveText('Poids légers · 15 premiers');
});

test('les flèches : places gagnées ou perdues au dernier gala, dites aussi pour les lecteurs d’écran', async ({ page }) => {
  await start(page); await rankTab(page);
  const r = await page.evaluate(() => { const R = mrRank(); const id = R.cur.L.m[0]; return { prev: R.prev.L.m.indexOf(id) }; });
  expect(r.prev).toBeGreaterThan(0); // Volkanovski n'était pas premier avant le dernier gala
  await expect(rows(page).first().locator('.mv')).toHaveClass(/\bup\b/);
  await expect(rows(page).first().locator('.mv')).toHaveAttribute('aria-label', `Gagne ${r.prev} place${r.prev > 1 ? 's' : ''}`);
});

test('mode sans spoiler : sans les galas des 7 derniers jours, et c’est écrit', async ({ page }) => {
  await start(page, { spoiler: { ufc: true } }); await rankTab(page);
  await expect(rows(page).first().locator('b')).toHaveText('Brendan Allen');
  await expect(page.locator('#page section[aria-labelledby="mrp"] .zlnote')).toContainText('sans les galas des 7 derniers jours (mode sans spoiler)');
});

test('gardé sur l’appareil : relu sans confiance, puis seuls les galas nouveaux sont demandés', async ({ page }) => {
  await start(page);
  const c = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.mmr')));
  expect(c.v).toBe(1); expect(c.b).toHaveLength(1066); expect(Object.keys(c.f)).toHaveLength(802);
  expect(new Date(c.to).toISOString()).toBe('2026-12-14T22:18:00.000Z');
  // le cache relu : la requête ne porte que sur la dernière semaine
  const urls = []; page.on('request', q => { if (/mma\/ufc\/scoreboard\?dates=/.test(q.url())) urls.push(q.url().split('dates=')[1]); });
  await page.evaluate(() => { MR.b = null; MR.f = null; MR.at = 0; MR.memo = null; return mrLoad(); });
  expect([...new Set(urls)]).toEqual(['20261207-20261214']); // la même adresse peut partir plus d'une fois quand elle est refusée
  expect(await page.evaluate(() => MR.b.length)).toBe(1066);
  // un cache mal formé est écarté sans erreur
  const bad = await page.evaluate(() => { localStorage.setItem('sifflet.mmr', JSON.stringify({ v: 1, to: 1, b: [['x'], [1, '2', 'Lightweight', 'ko', '3', '4', '3', 'w', 0]], f: { '<img>': ['a'], 3: ['<b>A</b>', 'javascript:alert(1)', 'x', '1-0-0', 1] } })); const s = mrStore();
    localStorage.setItem('sifflet.mmr', '{pas du json'); return { b: s.b.length, f: Object.keys(s.f), url: s.f[3][1], none: mrStore() }; });
  expect(bad).toEqual({ b: 1, f: ['3'], url: '', none: null });
});

test('à 320 px : aucun nom rogné, rien ne déborde', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await start(page); await rankTab(page);
  const over = await page.evaluate(() => [...document.querySelectorAll('#page .lhr.mrr .n b, #page .lhr.mrr .n small')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
  expect(over).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
