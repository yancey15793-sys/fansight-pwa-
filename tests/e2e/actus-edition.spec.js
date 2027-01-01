import { test, expect, boot } from '../support/fixtures.js';

// Actus (23 décembre 2026 ; « au fil » depuis le 1er janvier 2027) : trois onglets, L'édition (les 24 dernières heures en journal
// du matin ou du soir), Mercato (Signé, Piste, Dossier, d'après le titre seulement) et Le fil (l'ancien Récents). Heure figée :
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
const open = async page => { await onlyCache(page); await boot(page, { ls: NEWS }); await page.locator('#nav [data-v="news"]').click(); await expect(page.locator('#v-news .na')).toBeVisible(); };
const ids = page => page.$$eval('#v-news .na [data-act="read"]', bs => bs.map(b => b.dataset.id));

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('L’édition : onglets, une, rubriques, chaque actu une fois, pas de cotes, rien ne déborde', async ({ page }) => {
      await open(page);
      expect(await page.$$eval('#v-news .tabs button', b => b.map(x => x.dataset.k + ':' + x.textContent))).toEqual(['ed:L’édition', 'mc:Mercato', 'rc:Le fil']);
      await expect(page.locator('#v-news .tabs [data-k="ed"]')).toHaveClass(/on/);
      await expect(page.locator('#v-news .nam h2')).toHaveText('L’édition du soir');
      // la une : le sujet que trois médias reprennent (Salah), le nombre de médias écrit dessous
      const une = page.locator('#v-news .nau .pfhe');
      await expect(une).toHaveCount(1);
      await expect(une.locator('.mt')).toContainText('3 médias');
      expect(['a1', 'a2', 'a3']).toContain(await une.getAttribute('data-id'));
      const sec = await page.$$eval('#v-news .na section h2', h => h.map(x => x.textContent));
      expect(sec[0]).toBe('Les titres');
      expect(sec).toContain('Ça brûle'); expect(sec, 'un seul club a des actus : son nom en titre').toContain('Liverpool'); expect(sec).toContain('Mercato');
      const I = await ids(page);
      expect(I.length, 'actus de l’édition').toBeGreaterThan(5);
      expect(new Set(I).size, 'aucune actu deux fois').toBe(I.length);
      expect(I, 'pas de cotes ni de paris').not.toContain('o1');
      expect(I, 'rien de plus de 24 h').not.toContain('z1');
      // une carte Ça brûle : les Knicks, repris par deux médias
      await expect(page.locator('#v-news .na-hot .nac').first().locator('.nai')).toHaveText('2médias');
      // un titre n'est jamais coupé ; Inter partout, Anton seulement pour les grands chiffres
      expect(await page.$$eval('#v-news .na [data-act="read"] :is(b,.tt)', ts => ts.filter(t => t.offsetParent && (t.scrollHeight > t.clientHeight + 2 && getComputedStyle(t).overflow !== 'visible' || getComputedStyle(t).webkitLineClamp !== 'none')).map(t => t.textContent))).toEqual([]);
      for (const s of ['.nau .tt', '.nac .tt', '.pfa b']) expect(await page.locator('#v-news ' + s).first().evaluate(e => getComputedStyle(e).fontFamily), s).toMatch(/^Inter/);
      expect(await page.locator('#v-news .na-hot .nai b').first().evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^Anton/);
      // une actu sans photo n'a pas de cadre vide ; une photo ESPN se charge
      await page.evaluate(() => document.querySelectorAll('#v-news img').forEach(i => { i.loading = 'eager'; }));
      await page.waitForFunction(() => [...document.querySelectorAll('#v-news .na img')].every(i => i.complete), null, { timeout: 10000 });
      expect(await page.$$eval('#v-news .na img', is => is.filter(i => i.naturalWidth).length)).toBeGreaterThan(2);
      await expect(page.locator('#v-news .nae')).toContainText('La prochaine édition arrive à 5 h');
      for (const y of [0, 2000, 9999]) { await page.evaluate(y => window.scrollTo(0, y), y); expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width); }
    });

    test('Mercato : la page compte et classe les sujets d’après leur titre', async ({ page }) => {
      await open(page);
      await page.locator('#v-news .tabs [data-k="mc"]').click();
      await expect(page.locator('#v-news .nam h2')).toHaveText('Le mercato');
      // « Salah prolonge son contrat » (un seul sujet, trois médias) et « Brentford signe » : signés ; les deux « Mercato : … » : pistes
      await expect(page.locator('#v-news .nam p')).toHaveText('4 sujets de transfert sur 48 h : 2 signés, 2 pistes');
      const etat = id => page.locator(`#v-news [data-id="${id}"]`).evaluate(e => (e.querySelector('em') || e.closest('.nan').querySelector('.pfl0 small')).textContent);
      expect(await etat('m3')).toBe('signé'); expect(await etat('m2')).toBe('Piste'); expect(await etat('m1')).toBe('Piste');
      await expect(page.locator('#v-news .nmc .bxs')).toContainText('n’invente rien');
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  });
}

test('Mercato : « prolonge » vaut signé, pas une question ni une série qui se prolonge ; deux transferts d’un même club restent deux sujets', async ({ page }) => {
  const t = { p1: 'Daniel Farke prolonge à Leeds', p2: 'Kvistgaarden prolonge-t-il à Norwich ?', p3: 'Mercato : l’attente se prolonge pour Okonkwo', p4: 'Mercato : Liverpool vise Lindqvist', p5: 'Mercato : Liverpool piste Kowalski' };
  await onlyCache(page); await boot(page, { ls: { 'sifflet.news': { ...NEWS['sifflet.news'], items: Object.entries(t).map(([id, x], i) => it(id, x, 'Foot Mercato', 1 + i)) } } });
  await page.evaluate(() => { UI.newsTab = 'mc'; go('news'); }); await expect(page.locator('#v-news .nam p')).toHaveText('5 sujets de transfert sur 48 h : 1 signé, 3 pistes, 1 dossier');
  await expect(page.locator('#v-news .nan').first()).toContainText('Daniel Farke prolonge à Leeds'); await expect(page.locator('#v-news .nan').first().locator('.pfa')).toHaveCount(1);
});

test('lire une actu de l’édition la marque comme lue et fait avancer la jauge', async ({ page }) => {
  await open(page);
  await expect(page.locator('#v-news .nam i')).toHaveAttribute('aria-label', /^Lu 0 sur/);
  await page.locator('#v-news .nat [data-act="read"]').first().click();
  await expect(page.locator('#reader')).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(page.locator('#v-news .nam i')).toHaveAttribute('aria-label', /^Lu 1 sur/);
});

test('Le fil garde ses vignettes et l’ancien onglet Pour toi revient sur L’édition', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: NEWS });
  await page.evaluate(() => { UI.newsTab = 'pt'; go('news'); });
  await expect(page.locator('#v-news .tabs [data-k="ed"]')).toHaveClass(/on/);
  await page.locator('#v-news .tabs [data-k="rc"]').click();
  await expect(page.locator('#v-news .nafi')).toContainText('Du plus récent au plus ancien');
  expect(await page.locator('#v-news .nfr').count()).toBeGreaterThan(5);
});

test('sans actu des dernières 24 h, l’édition renvoie vers Le fil', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: { 'sifflet.news': { ...NEWS['sifflet.news'], items: [it('z1', 'Un article de la semaine dernière sur le Real Madrid', 'L’Équipe', 40)] } } });
  await page.locator('#nav [data-v="news"]').click();
  await expect(page.locator('#v-news .empty')).toContainText('Rien de neuf depuis 24 h');
  await page.locator('#v-news .empty [data-k="rc"]').click();
  await expect(page.locator('#v-news .tabs [data-k="rc"]')).toHaveClass(/on/);
});
