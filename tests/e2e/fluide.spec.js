import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Le démarrage (30 décembre 2026) : l'accueil se redessinait une trentaine de fois de suite et l'app répondait mal au doigt
const FAV = ['C:liv', 'C:nyk', 'C:rma', 'L:pl', 'L:ll', 'L:l1', 'L:nba', 'L:nfl', 'L:nhl', 'L:mlb', 'L:f1', 'L:atp', 'L:ufc'];

test('au démarrage, les réponses rapprochées ne redessinent pas l’accueil une par une', async ({ page }) => {
  await page.addInitScript(() => { addEventListener('DOMContentLoaded', () => { const f = window.renderHome; window.__n = 0; window.renderHome = function () { window.__n++; return f.apply(this, arguments); }; }); });
  await boot(page, { store: { onboarded: true, fav: FAV } }); await homeReady(page); await page.waitForTimeout(3000);
  expect(await page.locator('#v-home .pfr.af').count(), 'les affiches, arrivées en dernier, sont là').toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__n)).toBeLessThanOrEqual(14); // une trentaine avant la correction
});

test('homeSoon : vingt demandes, un seul dessin ; un geste dessine tout de suite et remplace le dessin en attente ; rien hors de l’accueil', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: FAV } }); await homeReady(page); await page.waitForTimeout(2500);
  const r = await page.evaluate(async () => {
    const z = ms => new Promise(f => setTimeout(f, ms)), f = window.renderHome; let n = 0; window.renderHome = function () { n++; return f.apply(this, arguments); }; const o = {};
    for (let i = 0; i < 20; i++) homeSoon(); o.tout = n; await z(1100); o.un = n;
    n = 0; homeSoon(); renderHome(); o.geste = n; await z(1100); o.apres = n;
    n = 0; homeSoon(); go('games'); await z(1100); o.ailleurs = n; window.renderHome = f; return o;
  });
  expect(r).toEqual({ tout: 0, un: 1, geste: 1, apres: 1, ailleurs: 0 });
});

test('le texte gardé est le même que le texte nettoyé, et la réserve ne grossit pas sans fin', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const l = ['Kylian Mbappé, l’Équipe & Cie', '', null, undefined, 42, 'ÇA VA ? 2-1']; const pareil = l.every(s => norm(s) === normOf(String(s || '')) && norm(s) === norm(s));
    for (let i = 0; i < NORM_MAX * 2; i++) norm('titre ' + i); return { pareil, ex: norm('Kylian Mbappé'), max: NORM.size <= NORM_MAX };
  });
  expect(r).toEqual({ pareil: true, ex: ' kylian mbappe ', max: true });
});
