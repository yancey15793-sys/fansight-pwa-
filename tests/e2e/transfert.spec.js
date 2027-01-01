import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test, expect, boot, STORE, meGo, skipSplash } from '../support/fixtures.js';

// N° 10 de la liste du 29 décembre 2026 au soir : copier ses suivis et ses réglages vers un autre appareil par un code de huit
// caractères, valable dix minutes (fonctions `xf…`). Le vrai Worker et son Durable Object tournent dans le test, avec un faux stockage :
// un « iPhone » et un « iPad », chacun avec son stockage, passent par lui.
const f = join(mkdtempSync(join(tmpdir(), 'fs-xfer-')), 'worker.mjs'); writeFileSync(f, readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../worker.js'), 'utf8'));
const { default: W, Alerts } = await import(pathToFileURL(f).href);
function serveur() {
  const m = new Map(), storage = { async get(k) { return structuredClone(m.get(k)); }, async put(k, v) { m.set(k, structuredClone(v)); }, async delete(k) { return m.delete(k); }, async list() { return new Map(); }, async getAlarm() { return null; }, async setAlarm() { } };
  const d = new Alerts({ storage }, {}), x = { m, lus: [], plus: 0, brancher: page => page.route(/workers\.dev\/xfer\//, async r => { const q = r.request(); x.lus.push([new URL(q.url()).pathname, q.postData()]); if (x.panne) return r.abort();
    const o = await W.fetch(new Request(q.url(), { method: q.method(), headers: { Origin: 'https://yancey15793-sys.github.io', 'Content-Type': q.headers()['content-type'] || '' }, body: q.postData() }), { ALERTS: { idFromName: () => 'main', get: () => ({ fetch: (u, i) => d.fetch(new Request(u, i)) }) } });
    return r.fulfill({ status: o.status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: await o.text() }); }) };
  d.now = () => Date.now() + x.plus; return x;
}
const sec = page => page.locator('#v-me #me-xf'), blocs = page => sec(page).locator('.xfb');
const A = { onboarded: true, spo0: 1, fav: ['C:psg', 'L:ucl', 'C:bay', 'L:f1'], clubs: ['psg', 'bay'], leagues: ['ucl', 'f1'], spoiler: { psg: true }, theme: 'light', h12: true, push: { ep: 'https://push.example.test/abc', k: 'cle' }, cal: { id: 'AAAAAAAAAAAAAAAAAAAAAA', sig: 'x', at: 1 } };
const B = { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl'], clubs: ['liv'], leagues: ['pl'], spoiler: {}, theme: 'dark', cal: { id: 'BBBBBBBBBBBBBBBBBBBBBB', sig: 'y', at: 2 } };
const codeDe = async page => { await sec(page).locator('[data-act="xf-make"]').click(); await expect(sec(page).locator('.xfc')).toBeVisible({ timeout: 10000 }); return (await sec(page).locator('.xfc').innerText()).replace(/\s+/g, ' ').trim(); };

test('de l’iPhone à l’iPad : suivis et réglages copiés, alertes et calendrier de chacun gardés ; le serveur ne voit ni le code ni les réglages', async ({ page, browser }) => {
  const srv = serveur(); await srv.brancher(page); await page.route(/\/cal\/set/, r => r.fulfill({ json: { ok: true } })); await boot(page, { store: A }); await meGo(page, 'xf'); await expect(blocs(page).first().locator('small')).toHaveText('2 suivis et 2 compétitions');
  const code = await codeDe(page); expect(code).toMatch(/^[2-9A-HJKMNP-Z]{4} [2-9A-HJKMNP-Z]{4}$/); await expect(sec(page).locator('#xf-t')).toHaveText(/^(10 min 00|9 min 5\d) s$/);
  const depot = srv.lus[0][1]; expect(srv.lus[0][0]).toBe('/xfer/put'); expect(depot).not.toContain(code.replace(' ', '')); expect(depot).not.toContain('FANSIGHT1'); for (const v of srv.m.values()) expect(JSON.stringify(v)).not.toMatch(/C:psg|L:ucl/); // avec les deux-points : le dépôt chiffré est une suite de lettres au hasard, « psg » peut s'y trouver
  // l'iPad, avec ses propres réglages ; le code tapé en minuscules, avec une espace, puis Entrée
  const ctx = await browser.newContext({ viewport: { width: 1194, height: 834 }, serviceWorkers: 'block', baseURL: new URL(page.url()).origin }); const pad = await ctx.newPage(); await srv.brancher(pad); await pad.route(/^https?:\/\/(?!localhost|fansight-pwa)/, r => r.abort()); await boot(pad, { store: B }); await meGo(pad, 'xf');
  await pad.locator('#xf-in').fill(code.toLowerCase()); await pad.locator('#xf-in').press('Enter'); await expect(sec(pad).locator('.svmsg')).toContainText('Code reconnu2 suivis et 2 compétitions.', { timeout: 10000 }); expect(await pad.evaluate(() => S.clubs)).toEqual(['liv']); // rien n'est remplacé sans accord
  await Promise.all([pad.waitForEvent('load'), sec(pad).locator('[data-act="xf-apply"]').click()]); await skipSplash(pad);
  const s = await pad.evaluate(k => JSON.parse(localStorage.getItem(k)), STORE); expect([s.clubs, s.leagues, s.fav, s.spoiler, s.theme, s.h12]).toEqual([['psg', 'bay'], ['ucl', 'f1'], A.fav, { psg: true }, 'light', true]); expect(s.cal.id).toBe(B.cal.id); expect(s.push).toBeFalsy(); await ctx.close();
  // l'iPhone n'a pas bougé ; annulé, le code n'est plus lu
  expect(await page.evaluate(() => S.cal.id)).toBe(A.cal.id); await sec(page).locator('[data-act="xf-off"]').click(); await expect(sec(page).locator('.xfc')).toHaveCount(0); await expect.poll(() => [...srv.m.keys()].some(k => k.startsWith('tr:'))).toBe(false);
});

test('codes refusés : trop court, inconnu, expiré ; annuler ; serveur injoignable ; le compte à rebours', async ({ page }) => {
  const srv = serveur(); await srv.brancher(page); await boot(page, { store: B }); await meGo(page, 'xf'); const bas = blocs(page).nth(1), lire = async c => { await page.locator('#xf-in').fill(c); await bas.locator('[data-act="xf-read"]').click(); };
  await lire('K7Q'); await expect(bas.locator('.svmsg.ko')).toHaveText('Le code a huit caractères, sans 0, O, 1, I ni L : relis-le sur l’autre appareil.'); await lire('K7QM 4XT0'); await expect(bas.locator('.svmsg.ko')).toContainText('sans 0, O, 1'); expect(srv.lus.length).toBe(0);
  await lire('K7QM 4XTP'); await expect(bas.locator('.svmsg.ko')).toHaveText('Aucun code de ce nom, ou il a expiré : crées-en un autre sur l’autre appareil.', { timeout: 10000 }); await expect(page.locator('#xf-in')).toHaveValue('K7QM 4XTP');
  const code = await codeDe(page); await lire(code); await expect(bas.locator('.svmsg')).toContainText('Code reconnu', { timeout: 10000 }); await bas.locator('[data-act="xf-no"]').click(); await expect(bas.locator('.svmsg')).toHaveCount(0); expect(await page.evaluate(() => S.clubs)).toEqual(['liv']);
  srv.plus = 601e3; await lire(code); await expect(bas.locator('.svmsg.ko')).toContainText('il a expiré', { timeout: 10000 });
  await page.evaluate(() => { UI.xf.end = now() - 1; }); await expect(blocs(page).first().locator('.svmsg.ko')).toHaveText('Ce code a expiré : crées-en un autre.', { timeout: 5000 }); await expect(sec(page).locator('.xfc')).toHaveCount(0);
  srv.panne = true; await sec(page).locator('[data-act="xf-make"]').click(); await expect(blocs(page).first().locator('.svmsg.ko')).toContainText('n’a pas pu joindre son serveur', { timeout: 10000 });
});

test('pendant qu’on tape, une synchronisation finie ne redessine pas la page : ni le champ, ni le curseur, ni une lettre ne se perdent', async ({ page }) => {
  await boot(page, { store: B }); await meGo(page, 'xf'); const champ = page.locator('#xf-in'); await champ.click(); await page.keyboard.type('K7Q');
  await page.evaluate(() => { window.xf0 = document.querySelector('#xf-in'); renderAll(); }); await page.keyboard.type('M 4X'); await page.evaluate(() => renderAll()); await page.keyboard.type('T0');
  await expect(champ).toHaveValue('K7QM 4XT0'); expect(await page.evaluate(() => document.activeElement === window.xf0 && window.xf0.isConnected)).toBe(true);
  await page.keyboard.press('Enter'); await expect(blocs(page).nth(1).locator('.svmsg.ko')).toContainText('sans 0, O, 1'); await expect(champ).toHaveValue('K7QM 4XT0'); // la réponse, elle, s'affiche
});

test('aux premiers pas : « J’ai un code d’un autre appareil » mène à la bonne page', async ({ page }) => {
  await boot(page, { store: null }); await page.locator('#onb [data-act="ob-xf"]').click(); await expect(page.locator('#onb')).toBeHidden(); await expect(page.locator('#v-me .mett')).toHaveText('Autre appareil'); await expect(page.locator('#xf-in')).toBeVisible();
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : rien de coupé ni de débordant`, async ({ page }) => {
  const srv = serveur(); await srv.brancher(page); await page.setViewportSize({ width: w, height: 844 }); await boot(page, { store: { ...B, theme } }); await meGo(page, 'xf'); await page.evaluate(() => { xfNew = () => 'WWWMWWWM'; }); await codeDe(page); // le code le plus large
  expect(await sec(page).evaluate(b => [document.documentElement.scrollWidth <= innerWidth, [...b.querySelectorAll('*')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline' && !x.closest('svg')).map(x => x.className + ' ' + x.textContent.slice(0, 40))])).toEqual([true, []]); expect(await page.locator('.xfc span').evaluateAll(l => new Set(l.map(x => x.offsetTop)).size)).toBe(1);
});
