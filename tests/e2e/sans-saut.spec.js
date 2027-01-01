import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';
import { unfold } from '../support/match.js';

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
  await unfold(page, 'La forme');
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
  expect(m.gap).toBeLessThan(25); // le début de l'onglet est juste dessous
  expect(m.back).toBe(m.deep);
});

test('page club : déplier « Sa semaine » ne fait pas bouger la page, un onglet s\'ouvre sous les onglets collés', async ({ page }) => {
  await prep(page);
  await page.evaluate(() => openTeam('pl', '364'));
  await expect(page.locator('#page .cgwk button.cgl')).toBeVisible();
  await page.waitForTimeout(1500); // les calendriers et les coupes du club sont arrivés
  const r = await tap(page, '#page', '#page .cgwk button.cgl'); await expect(page.locator('#page .cgwk button.cgl')).toHaveAttribute('aria-expanded', 'true');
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

// accueil, Actus et Matchs : la fenêtre défile ; changer de contenu amène à son début sous l'en-tête replié, jamais tout en haut
const viewAct = (page, sel, y = 1200) => page.evaluate(async ([sel, y]) => {
  // la première boîte visible sous l'en-tête : son titre et sa place à l'écran (pour vérifier qu'au retour, rien n'a sauté)
  const box = () => { const v = document.querySelector('.view.on') || document.body; const s = document.body.style; const top = parseFloat(s.getPropertyValue(document.body.classList.contains('cmp') ? '--fixc' : '--fixh')) || 0; // l'en-tête, replié ou non
    const b = [...v.querySelectorAll(FS_BOX)].find(e => { const r = e.getBoundingClientRect(); return r.height && r.bottom > top + 1; }); return b ? { k: fsBid(b), t: Math.round(b.getBoundingClientRect().top) } : null; };
  window.scrollTo(0, y); await new Promise(f => setTimeout(f, 250)); const y0 = scrollY; const a0 = box();
  document.querySelector(sel).click(); await new Promise(f => setTimeout(f, 400));
  const s = document.body.style; const st = Math.round(parseFloat(s.getPropertyValue('--fixh')) - parseFloat(s.getPropertyValue('--fixc')));
  return { y0, y: Math.round(scrollY), st, cmp: document.body.classList.contains('cmp'), a0, a1: box() };
}, [sel, y]);

// la page glisse de 6 px en 0,18 s quand on change de compétition ; des données arrivées pendant ce temps la redessinaient, et elle remontait d'autant
test('Pour toi redessiné pendant l’animation du retour : la page ne bouge pas d’un pixel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page); await homeReady(page); await page.addStyleTag({ content: '*{overflow-anchor:none!important}#v-home .swap{animation-duration:2s!important}' }); await page.waitForTimeout(1000);
  await viewAct(page, '#v-home [data-act="comp"][data-k="pl"]', 900);
  const r = await page.evaluate(async () => {
    document.querySelector('#v-home [data-act="comp"][data-k="all"]').click(); await new Promise(requestAnimationFrame);
    const an = document.getAnimations().some(a => a.animationName === 'spswap' && a.playState === 'running'), y = scrollY;
    // ce qu'on voit : la boîte en haut de l'écran reste à sa place. Pas le défilement : une boîte arrivée au-dessus entre les deux dessins (Vidéos) le décale à raison
    const haut = parseFloat(document.body.style.getPropertyValue(document.body.classList.contains('cmp') ? '--fixc' : '--fixh')) || 0;
    const L = () => [...$('#v-home').querySelectorAll(FS_BOX)], b = L().find(e => { const r = e.getBoundingClientRect(); return r.height && r.bottom > haut + 1; }), k = fsBid(b), t = fsTop(b);
    renderHome(); return { an, y, k, bouge: Math.abs(Math.round(fsTop(L().find(e => fsBid(e) === k)) - t)) };
  });
  expect(r.an, 'l’animation était en cours').toBe(true); expect(r.y).toBeGreaterThan(800); expect(r.k).toBeTruthy(); expect(r.bouge, r.k).toBe(0);
});

test('accueil, Actus et Matchs : compétition, onglet, suivi et jour sans retour tout en haut', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page); await homeReady(page);
  await page.addStyleTag({ content: '*{overflow-anchor:none!important}' });
  await page.waitForTimeout(1000);
  const pl = await viewAct(page, '#v-home [data-act="comp"][data-k="pl"]', 900);
  expect(Math.abs(pl.y - pl.st)).toBeLessThan(10); expect(pl.y).toBeGreaterThan(0); // l’en-tête de la compétition peut changer de quelques px à l’arrivée de ses données expect(pl.cmp).toBe(true);
  const back = await viewAct(page, '#v-home [data-act="comp"][data-k="all"]');
  // Pour toi retrouve sa place : la même boîte en haut de l'écran, à quelques px près (sur la CI, le retour a pu se faire 2 à 4 px plus haut, sur main aussi)
  // « Depuis ta visite » est arrivée entre-temps en tête du fil : la page descend d'autant, la boîte qu'on lisait ne bouge pas
  expect(pl.y0).toBe(900); await expect(page.locator('#v-home [data-g="nuit"]')).toBeVisible(); expect(back.y).toBeGreaterThan(950);
  expect(back.a1 && back.a1.k).toBe(pl.a0 && pl.a0.k); expect(Math.abs(back.a1.t - pl.a0.t)).toBeLessThanOrEqual(4);
  // pareil en passant par un autre onglet : la boîte partie d'au-dessus ne fait pas remonter la page
  const tab = await page.evaluate(async () => { const attend = () => new Promise(r => setTimeout(r, 400)); await attend(); const m = fsMark($('#v-home')), top = () => Math.round([...$('#v-home').querySelectorAll(FS_BOX)].find(e => fsBid(e) === m.b).getBoundingClientRect().top);
    const a = top(), y = scrollY, f = nightGames; go('games'); nightGames = () => []; await attend(); go('home'); await attend(); const r = [Math.abs(a - top()) <= 4, document.querySelectorAll('#v-home [data-g="nuit"]').length, scrollY < y - 100]; nightGames = f; return r; });
  expect(tab).toEqual([true, 0, true]);
  await page.evaluate(() => go('news')); await expect(page.locator('#v-news .tabs [data-act="ntab"][data-k="rc"]')).toBeVisible();
  const rc = await viewAct(page, '#v-news .tabs [data-act="ntab"][data-k="rc"]');
  expect(rc.y).toBe(rc.st); expect(rc.y).toBeGreaterThan(0); expect(rc.cmp).toBe(true);
  const ed = await viewAct(page, '#v-news .tabs [data-act="ntab"][data-k="ed"]');
  expect(rc.y0).toBe(1200); expect(Math.abs(ed.y - rc.y0)).toBeLessThanOrEqual(4); // L'édition retrouve sa place, à quelques px près
  await page.evaluate(() => go('games')); await expect(page.locator('#v-games [data-act="day"][data-o="1"]')).toBeVisible();
  const d = await viewAct(page, '#v-games [data-act="day"][data-o="1"]');
  expect(d.y).toBe(d.st); expect(d.cmp).toBe(true);
});
