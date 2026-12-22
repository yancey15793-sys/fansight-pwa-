import { test, expect, boot, homeReady } from '../support/fixtures.js';

// « Tendance actuelle » et « Statistiques » sur « Pour toi » (22 décembre 2026). Heure figée : 17 décembre 2026, 22:18 UTC.
// Les tendances sont posées dans le cache des actus (sifflet.news) : trois médias sur un même sujet (dont deux dans les
// 6 dernières heures : « En hausse »), deux médias sur un autre, un article seul (jamais une tendance) et un sujet vieux de 30 h.
const T0 = Date.parse('2026-12-17T22:18:00Z');
const it = (id, title, src, hAgo, extra = {}) => ({ id, title, link: 'https://www.lequipe.fr/' + id, date: T0 - hAgo * 3600e3, desc: title, img: '', src, sid: 'x-' + src, sport: 'soccer', lgKey: null, teamKey: null, ...extra });
const NEWS = { 'sifflet.news': { at: T0 - 600e3, src: {}, items: [
  it('a1', 'Liverpool : Mohamed Salah prolonge son contrat jusqu’en 2028', 'L’Équipe', 1),
  it('a2', 'Mohamed Salah prolonge son contrat avec Liverpool jusqu’en 2028', 'RMC Sport', 2),
  it('a3', 'Officiel : Salah prolonge à Liverpool jusqu’en 2028', 'Foot Mercato', 9),
  it('b1', 'Les Knicks enchaînent une cinquième victoire de suite face à Boston', 'Basket USA', 8, { sport: 'basketball' }),
  it('b2', 'Cinquième victoire de suite pour les Knicks contre Boston', 'Basket Session', 10, { sport: 'basketball' }),
  it('c1', 'Un article isolé sur le Real Madrid et son nouveau stade', 'L’Équipe', 3),
  it('d1', 'Le Barça renverse le Betis dans un match fou au Camp Nou', 'L’Équipe', 30),
  it('d2', 'Match fou au Camp Nou : le Barça renverse le Betis', 'RMC Sport', 31)] } };
// seules ces actus comptent : les flux (par le Worker) et ESPN News des données figées sont coupés
const onlyCache = page => page.route(u => /[?&]url=|\/news(\?|$)|\.rss|\/feed|\/rss/.test(u.href), r => r.abort());
const ready = async page => { await homeReady(page); await page.waitForFunction(() => !D.nxP && !D.stP, null, { timeout: 15000 }); await page.waitForTimeout(200); };

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Tendance actuelle : les sujets repris par plusieurs médias depuis 24 h, le premier en grand, titres en Anton', async ({ page }) => {
      await onlyCache(page); await boot(page, { ls: NEWS });
      await ready(page);
      const sec = page.locator('#v-home .trd');
      await expect(sec.locator('.h2')).toHaveText('Tendance actuelle');
      // deux sujets : Salah (3 médias) puis les Knicks (2) ; ni l'article seul ni le sujet de plus de 24 h
      await expect(sec.locator('.trtop')).toHaveCount(1);
      await expect(sec.locator('.trr')).toHaveCount(1);
      await expect(sec.locator('.trtop .tt')).toContainText('Salah');
      await expect(sec.locator('.trtop .trm')).toHaveText(/^3 articles · /);
      await expect(sec.locator('.trtop .trup')).toHaveText('En hausse');
      await expect(sec.locator('.trtop .trw')).toContainText('Liverpool');
      await expect(sec.locator('.trr .tt')).toContainText('Knicks');
      await expect(sec.locator('.trr .trk')).toHaveText('2');
      await expect(sec).not.toContainText('Real Madrid');
      await expect(sec).not.toContainText('Betis');
      // la jauge : le premier est plein, le second moins
      await expect(sec.locator('.trtop .trg i.on')).toHaveCount(5);
      expect(await sec.locator('.trr .trg i.on').count()).toBeLessThan(5);
      expect(await sec.locator('.trtop .tt').evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^Anton/);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      // toucher un sujet ouvre son article
      await sec.locator('.trtop').click();
      await expect(page.locator('#reader')).toHaveClass(/\bon\b/);
    });

    test('Statistiques : la place de tes clubs au classement et les records entre eux, rien d\'inventé', async ({ page }) => {
      await onlyCache(page); await boot(page, { ls: NEWS });
      await ready(page);
      const sec = page.locator('#v-home .stx');
      await expect(sec.locator('.h2')).toHaveText('Statistiques');
      const C = await page.evaluate(() => statClubs().map(c => ({ k: c.k, pos: c.pos, n: c.n })));
      expect(C.map(c => c.k)).toEqual(expect.arrayContaining(['liv', 'nyk']));
      const rows = sec.locator('.sclr');
      await expect(rows).toHaveCount(C.length);
      // l'échelle va du mieux placé (en proportion) au moins bien placé ; le point est à sa place
      const shown = await rows.evaluateAll(r => r.map(e => ({ nm: e.querySelector('.scln b').textContent, p: e.querySelector('.sclp b').textContent, x: parseFloat(e.querySelector('.sctr b').style.left) })));
      for (let i = 1; i < shown.length; i++) expect(shown[i].x).toBeLessThanOrEqual(shown[i - 1].x + 0.01);
      const liv = C.find(c => c.k === 'liv');
      const lr = shown.find(r => r.nm === 'Liverpool');
      expect(lr.p).toBe(liv.pos === 1 ? '1er' : liv.pos + 'e');
      expect(lr.x).toBeCloseTo((liv.n - liv.pos) / (liv.n - 1) * 100, 0);
      // les records : attaque, défense, bilan (série seulement si ESPN la donne)
      const tiles = await sec.locator('.sct .sctt').allTextContents();
      expect(tiles.slice(0, 3)).toEqual(['Meilleure attaque', 'Meilleure défense', 'Meilleur bilan']);
      await expect(sec.locator('.sct').first().locator('.sctv')).toHaveText(/^\d+,\d$/);
      await expect(sec.locator('.sct').first().locator('.sctc small')).toHaveText(/^1?\d+(re|e) attaque de (la )?/);
      const cut = await page.evaluate(() => [...document.querySelectorAll('.stx .scln b, .stx .sctc b')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
      expect(cut, 'noms coupés').toEqual([]);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      // une tuile ouvre la page du club
      await sec.locator('.sct').first().click();
      await expect(page.locator('#page')).toHaveClass(/\bon\b/);
    });
  });
}

test('sans sujet repris par deux médias, pas de Tendance actuelle ; sans classement, pas de Statistiques', async ({ page }) => {
  await page.route(/\/standings(\?|$)/, r => r.abort()); await onlyCache(page);
  await boot(page, { ls: { 'sifflet.news': { ...NEWS['sifflet.news'], items: NEWS['sifflet.news'].items.filter(n => n.id === 'c1') } } });
  await ready(page);
  await expect(page.locator('#v-home .trd')).toHaveCount(0);
  await expect(page.locator('#v-home .stx')).toHaveCount(0);
});
