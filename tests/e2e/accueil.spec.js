import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Depuis le 21 décembre 2026 (demande n° 25) : « Pour toi » montre les affiches de tes clubs en carrousel
// (une par club : le direct, sinon le match du jour, sinon le prochain dans la semaine), sur fond du stade
// du club qui reçoit, puis les tickets « À suivre » des matchs des suivis. « Tes matchs » et « Tous les matchs »
// sont passés dans l'onglet Matchs.
const wordsSplit = (page, sel) => page.$$eval(sel, els => els.filter(e => e.offsetParent).filter(e => {
  const lh = parseFloat(getComputedStyle(e).lineHeight) || 18; return Math.round(e.getBoundingClientRect().height / lh) > e.textContent.trim().split(/\s+/).length;
}).map(e => e.textContent.trim()));

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('affiches de tes clubs : une par club, noms entiers, stade en bas', async ({ page }) => {
      await boot(page);
      await homeReady(page);
      const cards = page.locator('#v-home .acar .acard');
      await expect(cards.first()).toBeVisible({ timeout: 15000 });
      await page.waitForFunction(() => !D.nxP && !D.vphP, null, { timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      const r = await page.evaluate(() => [...document.querySelectorAll('#v-home .acard')].map(c => {
        const g = findGame(c.dataset.id), ns = [...c.querySelectorAll('.tt .n')];
        return { mine: !!g && isMine(g), clubs: g ? gameClubs(g) : [], names: ns.length, mid: !!c.querySelector('.tt .vs, .tt .sc'),
          cut: ns.filter(n => n.scrollWidth > n.clientWidth + 1 || [...n.children].some(w => w.offsetWidth > n.clientWidth + 1)).map(n => n.textContent),
          stade: !!c.querySelector('.fr2 > .st'), date: (c.querySelector('.tt .dt') || {}).textContent || '', pied: (c.querySelector('.pft') || {}).textContent || '' };
      }));
      expect(r.length, 'au moins une affiche').toBeGreaterThan(0);
      expect(r.length, 'au plus une affiche par club suivi').toBeLessThanOrEqual(await page.evaluate(() => S.clubs.length));
      r.forEach(c => {
        expect(c.mine, 'affiche d\'un club suivi').toBe(true);
        expect(c.names).toBe(2); expect(c.mid, '« Versus », « chez » ou le score').toBe(true);
        expect(c.cut, 'noms coupés').toEqual([]);
        expect(c.stade, 'le stade en bas de l\'affiche').toBe(true);
        expect(c.date.trim().length).toBeGreaterThan(0);
        expect(c.pied).toContain('Voir le match');
      });
      // un club n'a qu'une affiche
      const seen = r.flatMap(c => c.clubs); expect(new Set(seen).size).toBe(seen.length);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      // les pastilles suivent l'affiche choisie
      if (r.length > 1) {
        await page.locator('#v-home .adots button').nth(1).click();
        await expect(page.locator('#v-home .adots button').nth(1)).toHaveAttribute('aria-current', 'true', { timeout: 5000 });
      }
      // toucher une affiche ouvre le centre de match
      await page.locator('#v-home .acard:not(.off)').first().click();
      await expect(page.locator('#match')).toHaveClass(/\bon\b/);
    });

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

test('affiche sans photo du stade : stade dessiné aux couleurs du club qui reçoit ; photo ESPN pour une salle NBA', async ({ page }) => {
  await boot(page);
  await homeReady(page);
  // Wikipédia n'est pas joignable dans les tests : au football, le stade est dessiné
  const r = await page.evaluate(async () => {
    const all = Object.values(D.days).flatMap(d => (d && d.games) || []).concat(Object.values(D.extra || {})); const g = all.find(x => x && x.sport === 'soccer' && x.venue);
    await venuePhoto(g); const box = document.createElement('div'); box.innerHTML = aCard({ g, k: '' }, 0);
    const nba = Object.values(D.days).flatMap(d => d.games).find(x => x.lk === 'nba' && x.venue && x.home.id === '27');
    let espn = null; if (nba) { await venuePhoto(nba); espn = vphOf(nba); }
    return { svg: !!box.querySelector('svg.st'), img: !!box.querySelector('img.st'), wiki: vphOf(g), espn, nba: !!nba };
  });
  expect(r.svg).toBe(true); expect(r.img).toBe(false); expect(r.wiki).toBe('');
  if (r.nba) expect(r.espn).toMatch(/^https:\/\/a\.espncdn\.com\/combiner\/i\?img=\/i\/venues\/nba\//);
});
