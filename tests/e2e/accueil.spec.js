import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Depuis le 21 décembre 2026 (demande n° 25) : « Pour toi » montre les tickets « À suivre » des matchs des suivis.
// « Tes matchs » et « Tous les matchs » sont passés dans l'onglet Matchs. Les affiches de tes clubs (carrousel)
// ont été retirées le même jour (demande n° 27) : histoires, direct épinglé et « Pendant ta nuit » sont dans histoires.spec.js.
const wordsSplit = (page, sel) => page.$$eval(sel, els => els.filter(e => e.offsetParent).filter(e => {
  const lh = parseFloat(getComputedStyle(e).lineHeight) || 18; return Math.round(e.getBoundingClientRect().height / lh) > e.textContent.trim().split(/\s+/).length;
}).map(e => e.textContent.trim()));

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('tickets « À suivre » : matchs des suivis, forme ou bilan, talon, rien ne déborde', async ({ page }) => {
      await boot(page);
      await homeReady(page);
      const tk = page.locator('#v-home .tix .tk');
      await expect(tk.first()).toBeVisible();
      const r = await page.evaluate(() => [...document.querySelectorAll('#v-home .tix .tk')].map(t => {
        const g = findGame(t.dataset.id); return { followed: !!g && (isMine(g) || S.leagues.includes(g.lk)), teams: t.querySelectorAll('.tt').length, stub: !!t.querySelector('.tb'), over: [...t.querySelectorAll('.tt')].some(r => r.scrollWidth > r.clientWidth + 1) };
      }));
      expect(r.length).toBeGreaterThan(0); expect(r.length).toBeLessThanOrEqual(6);
      r.forEach(x => { expect(x.followed, 'match d\'un suivi').toBe(true); expect(x.teams).toBe(2); expect(x.stub).toBe(true); expect(x.over).toBe(false); });
      expect(await wordsSplit(page, '#v-home .tk .tn b'), 'noms coupés au milieu d\'un mot').toEqual([]);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      // « Tous les matchs » mène à l'onglet Matchs
      await page.locator('#v-home .tix [data-act="go"][data-v="games"]').click();
      await expect(page.locator('#v-games')).toBeVisible();
      await expect(page.locator('#v-games h1')).toHaveText('Matchs');
    });
  });
}
