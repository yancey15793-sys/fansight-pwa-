import { test, expect, boot } from '../support/fixtures.js';

// Actus (23 décembre 2026, prototype https://claude.ai/artifact/AegD71zggP7EWixHAdTzBX) : trois onglets,
// L'édition (les 24 dernières heures en journal du matin ou du soir, en cartes d'articles), Mercato (le tableau :
// Signé, Piste, Le dossier, d'après le titre seulement) et Le fil (l'ancien Récents). Heure figée :
// 17 décembre 2026, 18:18 en Guadeloupe, donc « L'édition du soir ».
const T0 = Date.parse('2026-12-17T22:18:00Z');
const it = (id, title, src, hAgo, extra = {}) => ({ id, title, link: 'https://www.lequipe.fr/' + id, date: T0 - hAgo * 3600e3, desc: title,
  img: `https://a.espncdn.com/photo/2026/1217/${id}.jpg`, src, sid: 'x-' + src, sport: 'soccer', ...extra });
const NEWS = { 'sifflet.news': { at: T0 - 600e3, src: {}, items: [
  it('a1', 'Liverpool : Mohamed Salah prolonge son contrat jusqu’en 2028', 'L’Équipe', 1),
  it('a2', 'Mohamed Salah prolonge son contrat avec Liverpool jusqu’en 2028', 'RMC Sport', 2),
  it('a3', 'Officiel : Salah prolonge à Liverpool jusqu’en 2028', 'Foot Mercato', 9),
  it('a4', 'Liverpool : Arne Slot fait le point sur l’infirmerie avant Arsenal, blessure de Gakpo', 'L’Équipe', 6),
  it('b1', 'Les Knicks enchaînent une cinquième victoire de suite face à Boston', 'Basket USA', 8, { sport: 'basketball' }),
  it('b2', 'Cinquième victoire de suite pour les Knicks contre Boston', 'Basket Session', 10, { sport: 'basketball' }),
  it('m1', 'Mercato : le Real Madrid s’intéresse à un défenseur de Bundesliga', 'Foot Mercato', 3),
  it('m2', 'Mercato : Liverpool pourrait recruter un milieu cet hiver ?', 'Top Mercato', 4),
  it('m3', 'Officiel : Brentford signe un attaquant danois', 'L’Équipe', 5, { img: '' }),
  it('o1', 'NBA Finals odds: Knicks among favorites after win streak', 'ESPN', 2, { sport: 'basketball' }),
  it('v1', 'Défaite de rang pour Nantes, battu à domicile par Lens', 'L’Équipe', 7),
  it('n1', 'Les Chiefs préparent le choc de dimanche contre Buffalo', 'ESPN', 1.5, { sport: 'football' }),
  it('n2', 'Les Rangers dominent Boston au Madison Square Garden', 'ESPN', 2.5, { sport: 'hockey' }),
  it('n3', 'Le calendrier de la Coupe de France dévoilé pour les 16es', 'L’Équipe', 3.5),
  it('z1', 'Un article de la semaine dernière sur le Real Madrid', 'L’Équipe', 40)] } };
const onlyCache = page => page.route(u => /[?&]url=|\/news(\?|$)|\.rss|\/feed|\/rss/.test(u.href), r => r.abort());
const open = async page => { await onlyCache(page); await boot(page, { ls: NEWS }); await page.locator('#nav [data-v="news"]').click(); await expect(page.locator('#v-news .ned')).toBeVisible(); };
const ids = page => page.$$eval('#v-news .ned [data-act="read"]', bs => bs.map(b => b.dataset.id));

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('L’édition : onglets, une, rubriques, chaque actu une fois, pas de cotes, rien ne déborde', async ({ page }) => {
      await open(page);
      expect(await page.$$eval('#v-news .tabs button', b => b.map(x => x.dataset.k + ':' + x.textContent))).toEqual(['ed:L’édition', 'mc:Mercato', 'rc:Le fil']);
      await expect(page.locator('#v-news .tabs [data-k="ed"]')).toHaveClass(/on/);
      await expect(page.locator('#v-news .mast h2')).toHaveText(/L’édition\s*du soir/);
      // la une : le sujet que trois médias reprennent (Salah), avec la jauge
      const une = page.locator('#v-news .ncov');
      await expect(une).toHaveCount(1);
      await expect(une.locator('.nchip')).toHaveText('À la une');
      await expect(une.locator('.heat')).toContainText('3 médias');
      expect(['a1', 'a2', 'a3']).toContain(await une.getAttribute('data-id'));
      const sec = await page.$$eval('#v-news .ned section h2', h => h.map(x => x.textContent));
      expect(sec[0]).toBe('Les titres');
      expect(sec).toContain('Ça brûle'); expect(sec).toContain('Le tour de tes clubs'); expect(sec).toContain('Sur la table');
      const I = await ids(page);
      expect(I.length, 'actus de l’édition').toBeGreaterThan(5);
      expect(new Set(I).size, 'aucune actu deux fois').toBe(I.length);
      expect(I, 'pas de cotes ni de paris').not.toContain('o1');
      expect(I, 'rien de plus de 24 h').not.toContain('z1');
      // une carte Ça brûle : les Knicks, repris par deux médias
      await expect(page.locator('#v-news .nov').first().locator('.heat')).toContainText('2 médias');
      // les titres des cartes en Inter tiennent sur trois lignes au plus, le titre posé sur la photo est en Anton
      const L = await page.$$eval('#v-news .ned :is(.ca,.heads,.nrow) .tt', ts => ts.filter(t => t.offsetParent).map(t => t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight)));
      expect(L.filter(n => n > 3.05)).toEqual([]);
      expect(await une.locator('.tt').evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^Anton/);
      expect(await page.locator('#v-news .ca .tt').first().evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^Inter/);
      // une actu sans photo n'a pas de cadre vide ; une photo ESPN se charge
      await page.evaluate(() => document.querySelectorAll('#v-news img').forEach(i => { i.loading = 'eager'; }));
      await page.waitForFunction(() => [...document.querySelectorAll('#v-news .ned img')].every(i => i.complete), null, { timeout: 10000 });
      expect(await page.$$eval('#v-news .ned img', is => is.filter(i => i.naturalWidth).length)).toBeGreaterThan(2);
      await expect(page.locator('#v-news .endnote')).toContainText('La prochaine édition arrive à 5 h');
      for (const y of [0, 2000, 9999]) { await page.evaluate(y => window.scrollTo(0, y), y); expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width); }
    });

    test('Mercato : le tableau compte et classe les sujets d’après leur titre', async ({ page }) => {
      await open(page);
      await page.locator('#v-news .tabs [data-k="mc"]').click();
      await expect(page.locator('#v-news .mast h2')).toHaveText('Le tableau');
      const n = +(await page.locator('#v-news .mast .dt').textContent()).match(/^(\d+)/)[1];
      const c = await page.$$eval('#v-news .mcnt b', b => b.map(x => +x.textContent));
      expect(c[0] + c[1] + c[2]).toBe(n);
      expect(c[0], 'signé : Brentford (la prolongation de Salah n’est pas un sujet de mercato)').toBe(1);
      const chip = id => page.locator(`#v-news [data-id="${id}"] .nchip`);
      await expect(chip('m3')).toHaveText('Signé');
      await expect(chip('m2')).toHaveText('Piste');
      await expect(page.locator('#v-news .mleg')).toContainText('n’invente rien');
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  });
}

test('lire une actu de l’édition la marque comme lue et fait avancer la jauge', async ({ page }) => {
  await open(page);
  await expect(page.locator('#v-news .mast .prog')).toContainText('Lu 0 sur');
  await page.locator('#v-news .heads [data-act="read"]').first().click();
  await expect(page.locator('#reader')).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(page.locator('#v-news .mast .prog')).toContainText('Lu 1 sur');
});

test('Le fil garde ses vignettes et l’ancien onglet Pour toi revient sur L’édition', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: NEWS });
  await page.evaluate(() => { UI.newsTab = 'pt'; go('news'); });
  await expect(page.locator('#v-news .tabs [data-k="ed"]')).toHaveClass(/on/);
  await page.locator('#v-news .tabs [data-k="rc"]').click();
  await expect(page.locator('#v-news .intro')).toContainText('du plus récent au plus ancien');
  expect(await page.locator('#v-news .nrow').count()).toBeGreaterThan(5);
});

test('sans actu des dernières 24 h, l’édition renvoie vers Le fil', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: { 'sifflet.news': { ...NEWS['sifflet.news'], items: [it('z1', 'Un article de la semaine dernière sur le Real Madrid', 'L’Équipe', 40)] } } });
  await page.locator('#nav [data-v="news"]').click();
  await expect(page.locator('#v-news .empty')).toContainText('Rien de neuf depuis 24 h');
  await page.locator('#v-news .empty [data-k="rc"]').click();
  await expect(page.locator('#v-news .tabs [data-k="rc"]')).toHaveClass(/on/);
});
