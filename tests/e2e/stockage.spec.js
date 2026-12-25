import { test, expect, boot, FAVS, STORE } from '../support/fixtures.js';

// Phase 3 de l'audit (20 décembre 2026) : ce que l'app garde sur l'appareil. Aucun suivi perdu,
// un démarrage sans erreur quel que soit l'état du stockage, une liste des actus lues bornée,
// des actus sans date qui expirent, et une remise à zéro complète qui ne touche qu'aux clés de FanSight.
const DAY = 86400000;

// relance l'app sur un stockage donné : écrit juste avant le script de l'app, une seule fois,
// pour que l'enregistrement fait en quittant la page (markVisit) ne le remplace pas
async function relaunch(page, items) {
  const tag = 'fs-relaunch-' + Math.random().toString(36).slice(2);
  await page.addInitScript(([items, tag]) => {
    if (sessionStorage.getItem(tag)) return; sessionStorage.setItem(tag, '1');
    for (const [k, v] of Object.entries(items)) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
  }, [items, tag]);
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
}

test('stockage actuel : suivis, ordre, clubs ajoutés et sans spoiler gardés tels quels', async ({ page }) => {
  const xteams = { xso367: { name: 'Tottenham Hotspur', abbr: 'TOT', l: 'pl', espn: '367', m: ['tottenham hotspur'], kw: ['Tottenham Hotspur'], logo: '', col: '#132257', x: true } };
  const store = { onboarded: true, spo0: 1, fav: ['C:xso367', ...FAVS], xteams, spoiler: { nyk: true }, h12: true, off: { 'bbc-foot': true } };
  await boot(page, { store });
  const s = await page.evaluate(() => ({ fav: S.fav, clubs: S.clubs, leagues: S.leagues, spoiler: S.spoiler, h12: S.h12, off: S.off, tot: TEAMS.xso367 && TEAMS.xso367.name }));
  expect(s.fav).toEqual(store.fav);
  expect(s.clubs).toEqual(['xso367', 'liv', 'nyk', 'rma']);
  expect(s.leagues).toEqual(['pl', 'nba', 'nfl', 'nhl', 'll']);
  expect(s.spoiler).toEqual({ nyk: true });
  expect(s.h12).toBe(true);
  expect(s.off).toEqual({ 'bbc-foot': true });
  expect(s.tot).toBe('Tottenham Hotspur');
  await expect(page.locator('#v-home [data-fi="C:xso367"]').first()).toBeVisible();
});

test('ancien stockage sans fav : les suivis sont repris, clubs puis ligues', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, clubs: ['liv', 'psg'], leagues: ['nba'] } });
  expect(await page.evaluate(() => S.fav)).toEqual(['C:liv', 'C:psg', 'L:nba']);
});

test('stockage illisible : l\'app démarre sans aucun suivi et rouvre les premiers pas', async ({ page }) => {
  await boot(page);
  await relaunch(page, { [STORE]: '{pas du json' });
  expect(await page.evaluate(() => S.fav)).toEqual([]); // aucun suivi d'office (25 décembre 2026)
  await expect(page.locator('#onb')).toBeVisible();
});

test('stockage aux types faux : l\'app démarre, chaque écran s\'ouvre, rien ne plante', async ({ page }) => {
  await boot(page);
  const bad = { onboarded: true, spo0: 1, fav: 'C:liv', clubs: 'liv', leagues: null, spoiler: null, read: null, off: [], alerts: 'x', lastVisit: 'abc', briefRead: {}, stSeen: 3, flip: 'x', xteams: [] };
  await relaunch(page, { [STORE]: JSON.stringify(bad) });
  const s = await page.evaluate(() => ({ fav: S.fav, types: ['spoiler', 'read', 'off', 'alerts', 'xteams'].map(k => S[k] && typeof S[k] === 'object' && !Array.isArray(S[k])), lv: typeof S.lastVisit, old: ['briefRead', 'stSeen', 'flip'].filter(k => k in S) }));
  expect(s.fav).toEqual([]); // clubs et ligues illisibles : aucun suivi, plus de suivis d'office
  expect(s.types).toEqual([true, true, true, true, true]);
  expect(s.lv).toBe('number');
  expect(s.old, 'briefing, histoires et cartes retirés (demande n° 31)').toEqual([]);
  for (const v of ['news', 'games', 'me', 'home']) {
    await page.locator(`#nav [data-v="${v}"]`).click();
    await expect(page.locator(`#v-${v}`)).toBeVisible();
  }
  // fav avec des valeurs qui ne sont pas des chaînes
  await relaunch(page, { [STORE]: JSON.stringify({ onboarded: true, spo0: 1, fav: [null, 3, 'C:liv', {}, 'L:nba', 'C:liv'] }) });
  expect(await page.evaluate(() => S.fav)).toEqual(['C:liv', 'L:nba']);
});

test('actus lues : seules celles des 7 derniers jours sont gardées', async ({ page }) => {
  await boot(page);
  const t = await page.evaluate(() => now());
  const read = { r1: t - DAY, r2: t - 6 * DAY, r3: t };
  for (let i = 0; i < 5000; i++) read['old' + i] = t - 30 * DAY;
  await relaunch(page, { [STORE]: JSON.stringify({ onboarded: true, spo0: 1, fav: FAVS, read }) });
  const r = await page.evaluate(() => ({ keys: Object.keys(S.read).sort(), size: (localStorage.getItem('sifflet.v1') || '').length }));
  expect(r.keys).toEqual(['r1', 'r2', 'r3']);
  await page.evaluate(() => save());
  expect(await page.evaluate(() => localStorage.getItem('sifflet.v1').length), 'taille de sifflet.v1').toBeLessThan(4000);
});

test('actus sans date : datées à leur première réception, puis expirées après 4 jours', async ({ page }) => {
  await boot(page);
  await page.waitForFunction(() => D.newsAt > 0 && !D.syncing, null, { timeout: 20000 });
  const t = await page.evaluate(() => now());
  const it = (id, extra) => Object.assign({ id, title: 'Sans date ' + id, link: 'https://www.basketusa.com/' + id, date: 0, desc: '', img: '', src: 'Test', sid: 'basketusa', sport: 'basketball', lgKey: null, teamKey: null }, extra);
  await relaunch(page, { 'sifflet.news': JSON.stringify({ items: [it('nd1'), it('nd2', { seen: t - 5 * DAY }), it('nd3', { seen: t - DAY })], at: t, src: {} }) });
  expect(await page.evaluate(() => D.news.find(n => n.id === 'nd1').seen), 'date de première réception').toBe(t);
  await page.waitForFunction(() => !D.syncing, null, { timeout: 20000 });
  await page.evaluate(() => { D.newsAt = 0; return syncNews(true); });
  await page.waitForFunction(() => !D.syncing, null, { timeout: 20000 });
  const ids = await page.evaluate(() => D.news.filter(n => /^nd\d$/.test(n.id)).map(n => n.id).sort());
  expect(ids).toEqual(['nd1', 'nd3']);
});

test('remise à zéro : toutes les clés et tous les caches de FanSight, rien d\'autre', async ({ page }) => {
  await boot(page);
  await page.evaluate(async () => {
    localStorage.setItem('sifflet.proxy', '2'); localStorage.setItem('sifflet.lteams', '{}'); localStorage.setItem('carnet.test', 'garde');
    await (await caches.open('fs-test-1')).put('/x', new Response('x')); await (await caches.open('autre-app')).put('/y', new Response('y'));
  });
  page.once('dialog', d => d.accept());
  await page.locator('#nav [data-v="me"]').click();
  await page.locator('[data-act="reset"]').click();
  await page.waitForLoadState('load');
  await expect(page.locator('#onb')).toBeVisible({ timeout: 10000 }); // premier lancement : les premiers pas reviennent
  const r = await page.evaluate(async () => ({
    keys: Object.keys(localStorage).filter(k => /^sifflet\.(proxy|lteams)$/.test(k)),
    onboarded: S.onboarded, fav: S.fav, carnet: localStorage.getItem('carnet.test'),
    caches: (await caches.keys()).filter(k => k === 'fs-test-1' || k === 'autre-app')
  }));
  expect(r.keys).toEqual([]);
  expect(r.onboarded).toBe(false);
  expect(r.fav).toEqual([]); // aucun suivi d'office après la remise à zéro
  expect(r.carnet).toBe('garde');
  expect(r.caches).toEqual(['autre-app']);
});
