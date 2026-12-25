/* Base commune des tests : réseau et horloge figés, erreurs JS relevées, démarrage de l'app. */
import { test as base, expect } from '@playwright/test';
import { setupNet, missingUrls, resetMissing } from './net.js';

export const STORE = 'sifflet.v1';
// suivis de départ des tests : des clubs et des ligues des cinq sports
export const FAVS = ['C:liv', 'C:nyk', 'L:pl', 'L:nba', 'L:nfl', 'L:nhl', 'C:rma', 'L:ll'];

export const test = base.extend({
  offline: [false, { option: true }],
  context: async ({ context, offline }, use) => { await setupNet(context, { offline }); await use(context); },
  errors: [async ({ page }, use, info) => {
    const errs = []; resetMissing();
    page.on('pageerror', e => errs.push(e.message));
    await use(errs);
    const miss = missingUrls();
    if (miss.length) info.annotations.push({ type: 'réponses absentes des données figées', description: miss.slice(0, 20).join('\n') });
    expect(errs, 'erreurs JavaScript dans l\'app').toEqual([]);
  }, { auto: true }]
});

/* Ouvre l'app avec un stockage donné (null : premier lancement) et attend la fin du splash.
   ls : d'autres clés de localStorage à poser avant le démarrage (par exemple sifflet.news). */
export async function boot(page, { store = { onboarded: true, fav: FAVS }, path = '/', ls = {} } = {}) {
  await page.addInitScript(([k, v, ls]) => {
    if (sessionStorage.getItem('fs-test-init')) return; // une seule fois : les rechargements gardent l'état
    sessionStorage.setItem('fs-test-init', '1');
    localStorage.clear();
    if (v) localStorage.setItem(k, JSON.stringify(v));
    for (const x in ls) localStorage.setItem(x, JSON.stringify(ls[x]));
  }, [STORE, store, ls]);
  await page.goto(path);
  await skipSplash(page);
}

/* Passe le splash (5 s depuis la demande n° 66) d'un toucher, comme l'utilisateur, une fois les matchs du jour chargés
   (avant, le splash partait de lui-même à ce moment-là). Le test du splash, dans demarrage.spec.js, le laisse durer. */
export async function skipSplash(page, timeout = 8000) {
  try { await page.waitForFunction(() => !document.getElementById('splash') || (typeof D !== 'undefined' && D.days && D.days[ymd(dayOf(0))] && !D.loading[ymd(dayOf(0))]), null, { timeout: 6000 }); } catch (e) { } // sans matchs (réseau coupé) : le toucher tout de même
  await page.evaluate(() => { const s = document.getElementById('splash'); if (s && !s.classList.contains('out')) s.click(); });
  await expect(page.locator('#splash')).toHaveCount(0, { timeout });
}

/* Attend que les matchs du jour soient chargés et affichés. */
export async function homeReady(page) {
  await page.waitForFunction(() => { const d = D.days[ymd(dayOf(UI.day))]; return d && !D.loading[ymd(dayOf(UI.day))]; }, null, { timeout: 15000 });
  await page.waitForTimeout(300);
}

// Mon espace (demande n° 65) : la liste, puis la page d'un réglage (fav, al, spo, pref, src, sv, arc, info)
export async function meGo(page, k) {
  await page.click('#nav [data-act="go"][data-v="me"]'); // depuis une page de réglage, ramène à la liste
  await page.locator(`#v-me .mer[data-k="${k}"]`).click();
  await expect(page.locator('#v-me .mehd .mett')).toBeVisible();
}
export { expect };
