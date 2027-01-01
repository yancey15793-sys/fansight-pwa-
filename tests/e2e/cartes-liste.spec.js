import { test, expect, boot } from '../support/fixtures.js';

// Depuis le 19 décembre 2026 (prototype validé) : les actus en liste comme la vue Liste de Carnet, avec une vignette
// carrée de 120 px. Titres sur trois lignes au plus. Depuis le 23 décembre 2026, Pour toi et Ligues sont remplacés par
// L'édition et Mercato (actus-edition.spec.js) : seul Le fil (l'ancien Récents) garde ces lignes. Sous 360 px, Le fil masque le logo
// d'une carte qui a une vignette. Liquid Glass : en-têtes fixes en verre, barre du bas en capsule flottante.
const lines = (page, v) => page.$$eval(`${v} .tt`, ts => ts.filter(t => t.offsetParent).map(t => ({
  t: t.textContent.slice(0, 50), n: t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight) })));
const thumbs = (page, v) => page.$$eval(`${v} .nrow .thumb`, is => is.filter(i => i.complete && i.naturalWidth).map(i => Math.round(i.getBoundingClientRect().width)));
const eager = page => page.evaluate(() => document.querySelectorAll('.view.on img').forEach(i => { i.loading = 'eager'; }));
const settle = page => page.waitForFunction(() => [...document.querySelectorAll('.view.on img')].every(i => i.complete), null, { timeout: 10000 }).then(() => page.waitForTimeout(200));

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('cartes en liste, vignettes de 120 px et titres sur trois lignes', async ({ page }) => {
      await boot(page);
      await page.evaluate(() => syncNews(true));
      await page.waitForFunction(() => !D.syncing && D.news.length > 0, null, { timeout: 20000 });
      await page.locator('#nav [data-v="news"]').click();
      let th = [];
      for (const tab of ['rc']) {
        await page.locator(`#v-news .tabs [data-k="${tab}"]`).click();
        await eager(page); await settle(page);
        const ls = await lines(page, '#v-news');
        expect(ls.length, `titres (${tab})`).toBeGreaterThan(3);
        expect(ls.filter(l => l.n > 3.05), `titres de plus de trois lignes (${tab})`).toEqual([]);
        th = th.concat(await thumbs(page, '#v-news'));
        if (tab === 'rc') {
          const r = await page.$$eval('#v-news .nrow.wl.th', rs => rs.map(r => ({ logo: getComputedStyle(r.querySelector('.lg')).display !== 'none', tw: r.querySelector('.tt').getBoundingClientRect().width })));
          expect(r.length, 'cartes du fil avec vignette').toBeGreaterThan(0);
          r.forEach(x => { expect(x.logo, 'logo du club').toBe(width >= 360); expect(x.tw, 'largeur du titre').toBeGreaterThanOrEqual(140); });
        }
        expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
      expect(th.length, 'vignettes chargées dans Actus').toBeGreaterThan(2);
      expect([...new Set(th)], 'taille des vignettes').toEqual([120]);

    });

    test('Liquid Glass : en-tête en verre et barre du bas en capsule', async ({ page }) => {
      await boot(page);
      const g = await page.evaluate(() => {
        const n = document.querySelector('nav.main'), r = n.getBoundingClientRect(), cs = getComputedStyle(n), f = getComputedStyle(document.querySelector('.view.on .vfix'));
        const bf = x => x.backdropFilter || x.webkitBackdropFilter || '';
        const lgx = document.documentElement.classList.contains('lgx'), h = document.getElementById('lgxc'), hr = h && h.getBoundingClientRect();
        return { left: r.left, right: innerWidth - r.right, bottom: innerHeight - r.bottom, radius: cs.borderRadius, navBlur: bf(cs), fixBlur: bf(f), fixBg: f.backgroundColor,
          lgx, glassAt: !!hr && Math.abs(hr.left - r.left) < 1 && Math.abs(hr.width - r.width) < 1 && getComputedStyle(h).display !== 'none' };
      });
      expect(g.left).toBeGreaterThanOrEqual(12); expect(g.right).toBeGreaterThanOrEqual(12); expect(g.bottom).toBeGreaterThanOrEqual(8);
      expect(g.radius).toBe('28px');
      // la capsule : le verre animé (WebGL, verre.spec.js) posé dessous, ou le verre CSS quand il n'est pas encore dessiné
      if (g.lgx) expect(g.glassAt, 'verre animé sous la capsule').toBe(true); else expect(g.navBlur).toContain('blur');
      expect(g.fixBlur).toContain('blur');
      expect(g.fixBg, 'en-tête translucide').not.toBe('rgb(9, 10, 12)');
    });
  });
}

test('lecteur : le bouton vers l’article d’origine est lisible', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => syncNews(true));
  await page.waitForFunction(() => !D.syncing && D.news.length > 0, null, { timeout: 20000 });
  await page.evaluate(() => openReader(D.news.find(n => n.link).id));
  const b = page.locator('#r-body a.btn');
  await expect(b).toBeVisible({ timeout: 15000 });
  const c = await b.evaluate(e => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
  expect(c[0], 'texte du bouton').not.toBe(c[1]);
});
