import { test, expect, boot } from '../support/fixtures.js';

// Depuis le 18 décembre 2026 : photos des joueurs (versions réduites d'ESPN) dans l'Effectif de la page club
// et dans le centre de match NBA. Depuis le 21 décembre 2026 (demande n° 28), l'Effectif a une boîte par poste et
// des vignettes carrées à coins arrondis sur la couleur du club ; sans photo (presque toujours en football), une silhouette.
const splitWords = (page, sel) => page.$$eval(sel, els => els.filter(e => { const r = document.createRange(); r.selectNodeContents(e); const lines = new Set([...r.getClientRects()].map(x => Math.round(x.top))); return lines.size > 1 && !/[\s-]/.test(e.textContent.trim()); }).map(e => e.textContent));
const squad = async (page, lk, id) => {
  await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]);
  await page.locator('#page .tabs [data-act="pg-tab"][data-k="squad"]').click();
  await expect(page.locator('#page .sqrow').first()).toBeVisible({ timeout: 15000 });
};

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Effectif : une boîte par poste, photo de chaque joueur NBA, silhouette et pays en français en football', async ({ page }) => {
      await boot(page);
      await squad(page, 'nba', '18'); // Knicks : ESPN a une photo pour chaque joueur
      const nba = await page.$$eval('#page .sqrow', rs => rs.map(r => { const im = r.querySelector('.sqt img'); return im ? im.getAttribute('src') : null; }));
      expect(nba.length).toBeGreaterThan(10);
      expect(nba.filter(s => !s), 'joueurs NBA sans photo').toEqual([]);
      nba.forEach(s => expect(s).toMatch(/^https:\/\/a\.espncdn\.com\/combiner\/i\?img=\/i\/headshots\/nba\/players\/full\/\d+\.png&w=96&h=96/));
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await splitWords(page, '#page .sqrow .sqx>b'), 'noms coupés au milieu d\'un mot').toEqual([]);
      // vignette carrée de 60 px, coins arrondis, sur la couleur des Knicks ; numéro et âge dessous
      const t0 = await page.locator('#page .sqt').first().evaluate(e => { const c = getComputedStyle(e); return [e.offsetWidth, e.offsetHeight, c.borderTopLeftRadius, c.backgroundColor]; });
      expect(t0.slice(0, 3)).toEqual([60, 60, '14px']);
      expect(t0[3]).not.toBe('rgba(0, 0, 0, 0)');
      await expect(page.locator('#page .sqrow small').first()).toContainText(/\d+ ans/);
      const boxes = await page.locator('#page .lbx.sqb h2').allTextContents();
      expect(boxes.length).toBeGreaterThan(1);

      await page.evaluate(() => { while (PG.stack.length) PG.stack.pop(); });
      await squad(page, 'pl', '364'); // Liverpool : ESPN n'a presque pas de photos de footballeurs
      const soc = await page.$$eval('#page .sqrow .sqt', ps => ps.map(p => p.querySelector('img') ? 'img' : p.querySelector('svg') ? 'sil' : '?'));
      expect(soc.filter(x => x === 'sil').length, 'silhouette à la place des photos absentes').toBeGreaterThan(soc.length / 2);
      expect(soc.filter(x => x === '?')).toEqual([]);
      expect(await page.locator('#page .lbx.sqb h2').first().textContent()).toBe('Gardiens');
      const metas = await page.locator('#page .sqrow small').allTextContents();
      expect(metas.some(m => /Angleterre/.test(m)), 'pays en français').toBe(true);
      expect(metas.some(m => /\bEngland\b/.test(m))).toBe(false);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await splitWords(page, '#page .sqrow .sqx>b')).toEqual([]);
    });

    test('centre de match NBA : photos et pastille du club chez les meilleurs joueurs, photos dans Joueurs', async ({ page }) => {
      await boot(page);
      const id = await page.evaluate(async () => { const d = await loadDay(ymd(dayOf(-1))); return d.games.find(g => g.lk === 'nba' && g.state === 'post').id; });
      await page.evaluate(id => openMatch(id), id);
      // la ligne du tableau des scores s'affiche d'abord, puis le résumé ESPN la remplace : attendre le résumé
      await page.waitForFunction(id => D.summary[id] && D.summary[id].j, id, { timeout: 15000 });
      await page.waitForTimeout(300);
      // demande n° 59 : les meilleurs joueurs du match présentés comme les Joueurs clés (`.amkp`)
      // depuis le 1er janvier 2027 (C103), d'abord en cartes, puis cette liste au toucher
      const cd = page.locator('#match .mfc .cgp'); await expect(cd.first()).toBeVisible(); await expect(page.locator('#match .mfc .cgp .cgi > img')).toHaveCount(await cd.count()); expect(await splitWords(page, '#match .mfc .cgp>b')).toEqual([]);
      await page.locator('#match .mfc .ptmr').click();
      const ld = page.locator('#match .amkp');
      await expect(ld.first()).toBeVisible();
      const n = await ld.count();
      await expect(page.locator('#match .amkp .ph > img')).toHaveCount(n);
      await expect(page.locator('#match .amkp .ph .lg.bd')).toHaveCount(n);
      expect(await splitWords(page, '#match .amkp .amkt>b')).toEqual([]);
      await page.locator('#match [data-act="mtab"][data-k="players"], #match button', { hasText: /^Joueurs$/ }).first().click();
      const rows = page.locator('#match .ptable tbody tr:not(.bkg):not(.bkt)'); // sans les lignes Cinq de départ, Banc et Équipe (demande n° 59)
      await expect(rows.first()).toBeVisible();
      await expect(page.locator('#match .ptable tbody .pn .ph')).toHaveCount(await rows.count());
      expect(await page.evaluate(() => document.querySelector('#match').scrollWidth)).toBeLessThanOrEqual(width);
      expect(await splitWords(page, '#match .ptable .pn>span:last-child')).toEqual([]);
    });
  });
}
