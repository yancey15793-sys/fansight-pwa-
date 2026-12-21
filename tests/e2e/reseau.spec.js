import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Phase 4a de l'audit (20 décembre 2026) : réseau et intégrité.
// Une synchronisation des actus a un budget et se termine toujours, même si toutes les sources traînent
// ou si une erreur survient. Les scripts du lecteur (jsdelivr) ne s'exécutent que s'ils sont identiques
// à ceux qui ont été vérifiés (attribut integrity).
const LIB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'lib');
const READABILITY = 'https://cdn.jsdelivr.net/npm/@mozilla/readability@0.5.0/Readability.js';
const PURIFY = 'https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.min.js';
const js = body => ({ status: 200, headers: { 'content-type': 'application/javascript; charset=utf-8', 'access-control-allow-origin': '*' }, body });

// tout ce qui sert aux actus : flux en direct, Worker, proxies gratuits, ESPN News
const isSource = u => !/^http:\/\/localhost/.test(u) && !/a\.espncdn\.com|fonts\.(googleapis|gstatic)\.com/.test(u) && (!/site\.api\.espn\.com/.test(u) || /\/news(\?|$)/.test(u));

test('synchronisation : toutes les sources traînent, elle se termine en moins de 30 s', async ({ page }) => {
  test.setTimeout(120000);
  await page.route(isSource, () => { }); // aucune réponse, jamais
  const t0 = Date.now();
  await boot(page);
  await page.waitForFunction(() => D.syncing, null, { timeout: 10000 });
  await page.waitForFunction(() => !D.syncing, null, { timeout: 40000, polling: 250 });
  const took = Date.now() - t0;
  expect(took, `synchronisation terminée en ${Math.round(took / 1000)} s`).toBeLessThan(30000);
  const st = await page.evaluate(() => ({ wait: Object.values(D.src).filter(s => s.state === 'wait').length, spin: document.querySelectorAll('[data-sync] .spin').length }));
  expect(st.wait, 'sources encore marquées « en cours »').toBe(0);
  expect(st.spin, 'ligne « Synchronisation des sources… » encore affichée').toBe(0);
});

test('synchronisation : une actu gardée au titre illisible ne bloque plus les suivantes', async ({ page }) => {
  const t = Date.parse(JSON.parse(fs.readFileSync(path.join(LIB, '..', 'meta.json'), 'utf8')).time);
  // (pas une actu ESPN de football : celles-là sont écartées du cache depuis le 21 décembre 2026)
  const items = [
    { id: 'bad1', title: 42, link: 'https://www.lequipe.fr/a', date: t - 3600000, src: 'L’Équipe', sid: 'x', sport: 'soccer' },
    { id: 'ok1', title: 'Une actu gardée', link: 'https://www.lequipe.fr/b', date: t - 3600000, src: 'L’Équipe', sid: 'x', sport: 'soccer' }
  ];
  await boot(page);
  // cache écrit juste avant le script de l'app, au redémarrage
  await page.addInitScript(v => { if (!sessionStorage.getItem('fs-news-init')) { sessionStorage.setItem('fs-news-init', '1'); localStorage.setItem('sifflet.news', v); } }, JSON.stringify({ items, at: 0, src: {} }));
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  await page.waitForFunction(() => D.newsAt > 0 && !D.syncing, null, { timeout: 20000 });
  const r = await page.evaluate(() => ({ bad: D.news.filter(n => typeof n.title !== 'string').length, kept: D.news.some(n => n.id === 'ok1'), n: D.news.length }));
  expect(r.bad).toBe(0);
  expect(r.kept).toBe(true);
  expect(r.n).toBeGreaterThan(10);
});

test('synchronisation : une erreur imprévue libère la synchronisation suivante', async ({ page }) => {
  await boot(page);
  await page.waitForFunction(() => D.newsAt > 0 && !D.syncing, null, { timeout: 20000 });
  const r = await page.evaluate(async () => {
    const real = allSources; allSources = () => { throw new Error('panne simulée'); };
    let err = '';
    try { await syncNews(true); } catch (e) { err = e.message; } finally { allSources = real; }
    const stuck = D.syncing;
    const at = D.newsAt; await new Promise(res => setTimeout(res, 5)); await syncNews(true);
    return { err, stuck, again: !D.syncing && D.newsAt >= at };
  });
  expect(r.err).toBe('panne simulée');
  expect(r.stuck, 'synchronisation restée bloquée après l\'erreur').toBe(false);
  expect(r.again).toBe(true);
});

// article servi par le Worker pour l'actu ouverte
async function routeArticle(page, link) {
  const para = 'Le match s’est joué sur un rythme élevé, avec deux équipes qui ont pressé haut dès les premières minutes et multiplié les occasions. ';
  const html = `<!doctype html><html><head><title>Article</title></head><body><article><h1>Titre</h1>${Array.from({ length: 6 }, () => `<p>${para.repeat(3)}</p>`).join('')}</article></body></html>`;
  await page.route(u => u.href.startsWith('https://fansight-pwa.yancey15793.workers.dev/?url=' + encodeURIComponent(link)), r => r.fulfill({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'access-control-allow-origin': '*' }, body: html }));
}

test('lecteur : les scripts vérifiés s\'exécutent et l\'article s\'affiche en mode lecture', async ({ page }) => {
  await page.route(READABILITY, r => r.fulfill(js(fs.readFileSync(path.join(LIB, 'readability-0.5.0.js')))));
  await page.route(PURIFY, r => r.fulfill(js(fs.readFileSync(path.join(LIB, 'dompurify-3.1.6.min.js')))));
  await boot(page);
  await homeReady(page);
  await page.waitForFunction(() => D.news.some(n => n.link), null, { timeout: 20000 });
  const link = await page.evaluate(() => D.news.find(n => n.link).link);
  await routeArticle(page, link);
  await page.evaluate(() => openReader(D.news.find(n => n.link).id));
  await expect(page.locator('#r-body')).toContainText('affiché en mode lecture', { timeout: 15000 });
  await expect(page.locator('#r-body')).toContainText('pressé haut');
  const libs = await page.evaluate(() => [...document.querySelectorAll('script[src*="jsdelivr"]')].map(s => ({ i: s.integrity, c: s.crossOrigin })));
  expect(libs).toHaveLength(2);
  for (const l of libs) { expect(l.i).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/); expect(l.c).toBe('anonymous'); }
});

test('lecteur : un script modifié chez jsdelivr est refusé, le résumé s\'affiche', async ({ page }) => {
  await page.route(READABILITY, r => r.fulfill(js(fs.readFileSync(path.join(LIB, 'readability-0.5.0.js')))));
  await page.route(PURIFY, r => r.fulfill(js(fs.readFileSync(path.join(LIB, 'dompurify-3.1.6.min.js'), 'utf8') + '\n;window.__fsPwned = 1;')));
  await boot(page);
  await homeReady(page);
  await page.waitForFunction(() => D.news.some(n => n.link), null, { timeout: 20000 });
  const link = await page.evaluate(() => D.news.find(n => n.link).link);
  await routeArticle(page, link);
  await page.evaluate(() => openReader(D.news.find(n => n.link).id));
  await expect(page.locator('#r-body')).toContainText('Le texte complet n’a pas pu être chargé ici', { timeout: 15000 });
  await expect(page.locator('#r-body a.btn')).toBeVisible();
  expect(await page.evaluate(() => ({ pwned: window.__fsPwned, purify: typeof window.DOMPurify }))).toEqual({ pwned: undefined, purify: 'undefined' });
});
