import { test, expect, boot } from '../support/fixtures.js';

// Le fil d'Actus. Depuis le 19 décembre 2026 : une liste avec vignettes ; depuis le 1er janvier 2027 (prototype « au fil » validé) :
// l'heure dans la marge, le titre en entier, une vignette carrée de 84 px (68 px sous 360 px) quand il y a une photo.
// Liquid Glass : en-têtes fixes en verre, barre du bas en capsule flottante.
const thumbs = (page, v) => page.$$eval(`${v} .nfr>img`, is => is.filter(i => i.complete && i.naturalWidth).map(i => Math.round(i.getBoundingClientRect().width)));
const eager = page => page.evaluate(() => document.querySelectorAll('.view.on img').forEach(i => { i.loading = 'eager'; }));
const settle = page => page.waitForFunction(() => [...document.querySelectorAll('.view.on img')].every(i => i.complete), null, { timeout: 10000 }).then(() => page.waitForTimeout(200));

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Le fil : heure dans la marge, titre en entier, vignette carrée', async ({ page }) => {
      await boot(page);
      await page.evaluate(() => syncNews(true));
      await page.waitForFunction(() => !D.syncing && D.news.length > 0, null, { timeout: 20000 });
      await page.locator('#nav [data-v="news"]').click();
      await page.locator('#v-news .tabs [data-k="rc"]').click();
      await eager(page); await settle(page);
      const r = await page.$$eval('#v-news .nfr', rs => rs.map(r => { const b = r.querySelector('.bd b'), h = r.querySelector('.h b'); return { h: h.textContent, hx: Math.round(h.getBoundingClientRect().left), x: Math.round(b.getBoundingClientRect().left), w: b.getBoundingClientRect().width, coupe: getComputedStyle(b).webkitLineClamp !== 'none' || b.scrollWidth > b.clientWidth + 1 }; }));
      expect(r.length, 'actus').toBeGreaterThan(3);
      expect(r.filter(x => x.coupe), 'titres coupés').toEqual([]);
      expect(r.filter(x => !/^\d\d:\d\d$|^\d+ \S+$/.test(x.h)), 'heure ou jour').toEqual([]);
      expect([...new Set(r.map(x => x.hx))], 'même marge').toEqual([20]); expect([...new Set(r.map(x => x.x))], 'titres alignés').toHaveLength(1);
      r.forEach(x => expect(x.w, 'largeur du titre').toBeGreaterThanOrEqual(140));
      const th = await thumbs(page, '#v-news');
      expect(th.length, 'vignettes chargées').toBeGreaterThan(2); expect([...new Set(th)], 'taille des vignettes').toEqual([width < 360 ? 68 : 84]);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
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
