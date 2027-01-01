import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// « Revivre le match » (1er janvier 2027, fonctions `trc…`) : le score géant, la courbe de l'écart et le titre en haut d'un match terminé,
// le doigt sur la courbe, puis le match rejoué en défilant. Vrais résumés ESPN des fixtures du centre de match, et un match fabriqué (tirs au but).
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const FT = rd('espn.json'), BK = rd('basket.json'), CX = rd('contexte.json');
const BHA = '401878739', NY = '401910178';
const SUM = { [BHA]: { ...FT.sum[BHA], ...CX.sum[BHA] }, [NY]: { ...BK.sum[NY], ...CX.sum[NY] } };
async function open(page, id, { width = 390, height = 844, spoiler, clubs } = {}) {
  await page.setViewportSize({ width, height });
  await page.route(/\/summary\?event=/, r => r.fulfill({ json: SUM[new URL(r.request().url()).searchParams.get('event')] || {} }));
  await boot(page, { store: { onboarded: true, spo0: 1, fav: clubs || ['L:pl', 'L:nba'], spoiler: spoiler || {} } }); await homeReady(page);
  await page.evaluate(evs => { for (const [lk, ev] of evs) { const g = normGame(ev, lk); D.extra[g.id] = g; } const f = findGame; window.findGame = id => D.extra[id] || f(id); }, [['pl', FT.ev[BHA]], ['nba', BK.ev[NY]]]);
  await page.evaluate(id => openMatch(id), id); await page.waitForFunction(id => D.summary[id] && D.summary[id].j, id); await expect(page.locator('#match .skel')).toHaveCount(0);
}
const T = (page, s) => page.locator('#match .trh ' + s), P = (page, s) => page.locator('#page .trg ' + s);
// amène le défilement à l'écran u du match rejoué, puis attend que le dessin l'ait rejoint
const to = async (page, u) => { await page.evaluate(u => { document.querySelector('#page').scrollTop = u * innerHeight; }, u); await expect.poll(() => page.evaluate(u => Math.abs(TRC.s - u) < .01 && !TRC.raf, u)).toBe(true); await page.waitForTimeout(150); };
const keys = page => page.evaluate(() => { const g = findGame(document.querySelector('.trl').dataset.id); return trcKeys(g, trcFilm(g)).filter((k, i, a) => k.x && a[i + 1] && a[i + 1].x === k.x).map(k => ({ u: k.u + .1, h: k.x.e.h, a: k.x.e.a, k: k.x.e.m.k })); });

test('le haut de la page : le score, les noms, la courbe, le titre tiré d’un fait, les buteurs, et tous les onglets', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, BHA); const g = await page.evaluate(id => { const g = findGame(id); return [g.home.score, g.away.score, g.home.short, g.away.short]; }, BHA);
  await expect(T(page, '.trs')).toHaveText(`${g[0]}-${g[1]}`); await expect(T(page, '.trn')).toContainText(g[2]); await expect(T(page, '.trn')).toContainText(g[3]);
  await expect(T(page, 'h2')).toContainText('Brighton'); await expect(T(page, '.fsc li').first()).toBeVisible();
  await expect(T(page, '.trc')).toHaveAttribute('role', 'img'); await expect(page.locator('#match .mnbt')).toHaveCount(0); // « Revivre le match » le remplace
  await expect(page.locator('#match .mtabs button')).toHaveText(['Match', 'Stats', 'Minute par minute', 'Compos', 'Classement']);
  // l'équipe d'en haut : le vainqueur, sinon ton club
  expect(await page.evaluate(id => trcUp(findGame(id)), BHA)).toBe('h');
  expect(errs).toEqual([]);
});

test('le doigt sur la courbe rejoue le score et rend le résultat en se levant', async ({ page }) => {
  await open(page, NY); const end = await T(page, '.trs').innerText(), ti = await T(page, 'h2').innerText(), st = await T(page, '.stl').innerText();
  await T(page, '.trc').scrollIntoViewIfNeeded(); const b = await T(page, '.trc').boundingBox(); const y = b.y + b.height / 2;
  await page.mouse.move(b.x + 2, y); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, y, { steps: 4 });
  const mid = await page.evaluate(id => { const f = trcFilm(findGame(id)), T = f.E.at(-1).t, e = f.E.filter(x => x.t <= T / 2 + .004).at(-1); return [e.h, e.a]; }, NY);
  const now = (await T(page, '.trs').innerText()).split(/\s*-\s*/).map(Number); expect(Math.abs(now[1] - mid[0]) + Math.abs(now[0] - mid[1])).toBeLessThanOrEqual(6); // l'équipe qui se déplace à gauche
  await expect(T(page, '.stl')).toContainText(/quart-temps|Mi-temps/); await expect(T(page, '.trc')).toHaveClass(/\bon\b/);
  await page.mouse.up(); expect([await T(page, '.trs').innerText(), await T(page, 'h2').innerText(), await T(page, '.stl').innerText()]).toEqual([end, ti, st]);
});

test('Revivre le match : au fil du défilement, chaque moment montre son score et sa phrase, puis la liste ; retour au match', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, BHA); const end = await T(page, '.trs').innerText(); await T(page, '[data-act="mn-open"]').click();
  await expect(P(page, '.trs')).toHaveText(end.replace(/\s/g, '')); await expect(P(page, 'h2')).not.toHaveText('');
  const K = await keys(page); expect(K.length).toBeGreaterThan(1);
  for (const k of K) { await to(page, k.u); await expect(P(page, '.trs')).toHaveText(`${k.h}-${k.a}`); await expect(P(page, 'h2')).not.toHaveText(''); }
  await to(page, .6); await expect(P(page, '.trs')).toHaveText('0-0'); await expect(P(page, '.stl')).toHaveText('Coup d’envoi');
  await page.evaluate(() => { const p = document.querySelector('#page'); p.scrollTop = p.scrollHeight; }); await expect(page.locator('#page .trz h2')).toHaveText('Les moments'); await expect(page.locator('#page .trz li').first()).toContainText('Brighton');
  await expect(P(page, '.trs')).toHaveText(end.replace(/\s/g, ''));
  await page.locator('#page [data-act="pg-back"]').click(); await expect(page.locator('#match')).toHaveClass(/\bon\b/); await expect(T(page, '.trs')).toHaveText(end.replace(/\s/g, '')); expect(errs).toEqual([]);
});

test('« Lecture » fait défiler seul ; la toucher, ou toucher l’écran, l’arrête', async ({ page }) => {
  await open(page, BHA); await T(page, '[data-act="mn-open"]').click(); const b = page.locator('#page [data-act="trc-play"]'), y = () => page.evaluate(() => document.querySelector('#page').scrollTop);
  await expect(b).toHaveText('Lecture'); expect(await y()).toBe(0); // rien ne part sans qu'on le demande
  await b.click(); await expect(b).toHaveText('Pause'); await expect.poll(y).toBeGreaterThan(60); await b.click(); await expect(b).toHaveText('Lecture'); const s = await y(); await page.waitForTimeout(250); expect(await y()).toBe(s);
  await b.click(); await expect(b).toHaveText('Pause'); await page.mouse.move(195, 300); await page.mouse.down(); await page.mouse.up(); await expect(b).toHaveText('Lecture');
});

test('sans spoiler : ni courbe, ni titre, ni bouton ; l’ancien film reste', async ({ page }) => {
  await open(page, BHA, { spoiler: { pl: true } }); await expect(page.locator('#match .vsb')).toHaveText('– : –');
  await expect(page.locator('#match .trc, #match .trs, #match .trh, #match .nwt, #match .fsc')).toHaveCount(0); await expect(page.locator('#match .mnbt')).toBeVisible();
  await page.locator('#match .mnbt').click(); await expect(page.locator('#page .mnct')).toBeVisible(); await expect(page.locator('#page .trl')).toHaveCount(0);
});

test('animations réduites : un seul écran, sans défilement ni « Lecture », avec la liste des moments', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page, BHA); await T(page, '[data-act="mn-open"]').click();
  await expect(page.locator('#page .trz li').first()).toBeVisible(); await expect(page.locator('#page [data-act="trc-play"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelector('.trl').offsetHeight <= innerHeight)).toBe(true);
});

test('à 320 px, rien ne déborde ; une couleur trop proche du fond ou de l’autre équipe change', async ({ page }) => {
  await open(page, NY, { width: 320, height: 568 }); const wide = s => page.evaluate(s => { const e = document.querySelector(s); return e.scrollWidth - e.clientWidth; }, s);
  expect(await wide('#match')).toBe(0); await T(page, '[data-act="mn-open"]').click(); await expect(P(page, '.trs')).toBeVisible(); expect(await wide('#page')).toBe(0);
  const c = await page.evaluate(() => { const v = (s, k) => new RegExp('--' + k + ':(#[0-9a-f]{6})').exec(s)[1]; const s = trcCol({ col: '#000000', ac: '#d11317' }, { col: '#d01216', ac: '#1d428a' }); return [tcCr(v(s, 'ud'), '#000000'), tcCr(v(s, 'ul'), '#ffffff'), tcDist(v(s, 'ud'), v(s, 'wd')), tcDist(v(s, 'ul'), v(s, 'wl'))]; });
  expect(c[0]).toBeGreaterThan(2); expect(c[1]).toBeGreaterThan(1.6); expect(c[2]).toBeGreaterThan(100); expect(c[3]).toBeGreaterThan(100);
});

test('un match gagné aux tirs au but : le titre nomme le vainqueur ; un déroulé absent garde l’ancien en-tête', async ({ page }) => {
  await open(page, BHA);
  const t = await page.evaluate(id => { const g = Object.assign({}, findGame(id), { stName: 'STATUS_FINAL_PEN' }); g.home = Object.assign({}, g.home, { score: '1', winner: false }); g.away = Object.assign({}, g.away, { score: '1', winner: true }); return [finTitle(g, mnJ(id)).t, finTitle(Object.assign({}, g, { stName: 'STATUS_FULL_TIME' }), mnJ(id)).t]; }, BHA);
  expect(t[0]).toBe('Ipswich passe aux tirs au but'); expect(t[1]).toBe('Brighton et Ipswich ne se départagent pas');
  await page.evaluate(id => { D.summary[id] = { j: { header: {}, keyEvents: [] } }; renderMatch(); }, BHA); await expect(page.locator('#match .trh')).toHaveCount(0); await expect(page.locator('#match .score .big')).toBeVisible();
});
