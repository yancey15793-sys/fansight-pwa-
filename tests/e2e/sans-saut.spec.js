import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Demande n° 61 : aucun saut de page au toucher dans le centre de match et la page club.
// Conditions de Safari sur iPhone : pas d'ancrage du défilement (overflow-anchor), que Chromium ferait à notre place.
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const FT = rd('espn.json'), CX = rd('contexte.json');
const BHA = '401878739';

async function prep(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/\/summary\?event=/, r => { const id = new URL(r.request().url()).searchParams.get('event'); return id === BHA ? r.fulfill({ json: { ...FT.sum[BHA], ...CX.sum[BHA] } }) : r.fallback(); });
  await boot(page); await homeReady(page);
  await page.addStyleTag({ content: '*{overflow-anchor:none!important}' });
  await page.evaluate(ev => { const g = normGame(ev, 'pl'); D.extra[g.id] = g; const f = findGame; window.findGame = id => D.extra[id] || f(id); }, FT.ev[BHA]);
}
// amène la commande à y px de l'écran, la touche, et rend sa place après le rendu et les images gardées
const tap = (page, sc, sel, y = 520) => page.evaluate(async ([sc, sel, y]) => {
  const box = document.querySelector(sc);
  box.scrollTop += document.querySelector(sel).getBoundingClientRect().top - y; await new Promise(f => setTimeout(f, 200));
  const el = document.querySelector(sel); const t0 = el.getBoundingClientRect().top; box.querySelectorAll('img').forEach(i => { i._old = 1; });
  el.click(); await new Promise(f => setTimeout(f, 300));
  const now = el.isConnected ? el : document.querySelector(sel); const im = [...box.querySelectorAll('img')];
  return { dy: Math.round((now ? now.getBoundingClientRect().top : 9999) - t0), kept: im.filter(i => i._old).length, all: im.length, st: box.scrollTop };
}, [sc, sel, y]);

test('centre de match : un segment ne fait pas bouger la page, les images restent', async ({ page }) => {
  await prep(page);
  await page.evaluate(id => openMatch(id), BHA);
  await expect(page.locator('#match [data-act="cx-f"][data-k="1"]')).toBeVisible();
  const r = await tap(page, '#match', '#match [data-act="cx-f"][data-k="1"]');
  expect(Math.abs(r.dy)).toBeLessThan(2);
  expect(r.kept).toBeGreaterThan(r.all / 2); // seuls les logos de la forme changent
  await expect(page.locator('#match [data-act="cx-f"][data-k="1"]')).toHaveClass(/on/);
});

test('centre de match : un onglet s\'ouvre sous les onglets, et le retour retrouve sa place', async ({ page }) => {
  await prep(page);
  await page.evaluate(id => openMatch(id), BHA);
  await expect(page.locator('#match .amb').first()).toBeVisible();
  const m = await page.evaluate(async () => {
    const m = $('#match'); m.scrollTop = 2000; await new Promise(f => setTimeout(f, 200)); const deep = m.scrollTop;
    document.querySelector('#match [data-act="mtab"][data-k="stats"]').click(); await new Promise(f => setTimeout(f, 200));
    const bar = m.querySelector('.mtabs').getBoundingClientRect(), hd = m.querySelector('.mhead').getBoundingClientRect();
    const first = m.querySelector('.mtabs').nextElementSibling.getBoundingClientRect();
    const st = m.scrollTop;
    document.querySelector('#match [data-act="mtab"][data-k="res"]').click(); await new Promise(f => setTimeout(f, 200));
    return { deep, st, stuck: Math.round(bar.top - hd.bottom), gap: Math.round(first.top - bar.bottom), back: m.scrollTop };
  });
  expect(m.st).toBeGreaterThan(0); // l'en-tête reste replié
  expect(m.st).toBeLessThan(m.deep); // pas au milieu des stats
  expect(Math.abs(m.stuck)).toBeLessThan(2); // les onglets restent collés sous l'en-tête
  expect(m.gap).toBeLessThan(20); // le début de l'onglet est juste dessous
  expect(m.back).toBe(m.deep);
});

test('page club : la Forme ne fait pas bouger la page, un onglet s\'ouvre sous les onglets collés', async ({ page }) => {
  await prep(page);
  await page.evaluate(() => openTeam('pl', '364'));
  await expect(page.locator('#page [data-act="tf-seg"]').first()).toBeVisible();
  await page.waitForTimeout(1500); // les calendriers et les coupes du club sont arrivés
  const r = await tap(page, '#page', '#page [data-act="tf-seg"]:not(.on)');
  expect(Math.abs(r.dy)).toBeLessThan(2);
  const t = await page.evaluate(async () => {
    const pg = $('#page'); pg.scrollTop = 900; await new Promise(f => setTimeout(f, 200));
    document.querySelector('#page [data-act="pg-tab"][data-k="news"]').click(); await new Promise(f => setTimeout(f, 300));
    const bar = pg.querySelector('#page-in nav.tabs').getBoundingClientRect(), hd = pg.querySelector('.pgbar').getBoundingClientRect();
    return { st: pg.scrollTop, stuck: Math.round(bar.top - hd.bottom) };
  });
  expect(t.st).toBeGreaterThan(0);
  expect(Math.abs(t.stuck)).toBeLessThan(2);
});
