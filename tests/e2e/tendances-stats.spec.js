import { test, expect, boot, homeReady } from '../support/fixtures.js';

// « Tendance actuelle », « Vidéos » et « Statistiques » sur « Pour toi » (22 décembre 2026), après les tickets « À suivre ». Heure figée : 17 décembre 2026, 22:18 UTC.
// Les tendances sont posées dans le cache des actus (sifflet.news) : trois médias sur un même sujet de Liverpool (dont deux dans
// les 6 dernières heures : « En hausse »), deux médias sur les Knicks, un article seul (jamais une tendance), un sujet vieux de
// 30 h, et un sujet repris par deux médias mais sans photo (gardé hors du carrousel : une tendance a toujours sa photo).
const T0 = Date.parse('2026-12-17T22:18:00Z');
const it = (id, title, src, hAgo, extra = {}) => ({ id, title, link: 'https://www.lequipe.fr/' + id, date: T0 - hAgo * 3600e3, desc: title, img: `https://a.espncdn.com/photo/2026/1217/${id}.jpg`, src, sid: 'x-' + src, sport: 'soccer', lgKey: null, teamKey: null, ...extra });
const NEWS = { 'sifflet.news': { at: T0 - 600e3, src: {}, items: [
  it('a1', 'Liverpool : Mohamed Salah prolonge son contrat jusqu’en 2028', 'L’Équipe', 1),
  it('a2', 'Mohamed Salah prolonge son contrat avec Liverpool jusqu’en 2028', 'RMC Sport', 2),
  it('a3', 'Officiel : Salah prolonge à Liverpool jusqu’en 2028', 'Foot Mercato', 9),
  it('b1', 'Les Knicks enchaînent une cinquième victoire de suite face à Boston', 'Basket USA', 8, { sport: 'basketball' }),
  it('b2', 'Cinquième victoire de suite pour les Knicks contre Boston', 'Basket Session', 10, { sport: 'basketball' }),
  it('c1', 'Un article isolé sur le Real Madrid et son nouveau stade', 'L’Équipe', 3),
  it('d1', 'Le Barça renverse le Betis dans un match fou au Camp Nou', 'L’Équipe', 30),
  it('d2', 'Match fou au Camp Nou : le Barça renverse le Betis', 'RMC Sport', 31),
  it('e1', 'Les Knicks recrutent un nouvel entraîneur adjoint venu de Miami', 'Basket USA', 4, { sport: 'basketball', img: '' }),
  it('e2', 'Un nouvel entraîneur adjoint venu de Miami chez les Knicks', 'Basket Session', 5, { sport: 'basketball', img: '' })] } };
// seules ces actus comptent : les flux (par le Worker) et ESPN News des données figées sont coupés
const onlyCache = page => page.route(u => /[?&]url=|\/news(\?|$)|\.rss|\/feed|\/rss/.test(u.href), r => r.abort());
const ready = async page => { await homeReady(page); await page.waitForFunction(() => !D.nxP && !D.stP && !D.hvP, null, { timeout: 15000 }); await page.waitForTimeout(200); };

// les résumés ESPN des matchs ne sont pas dans les données figées : chaque match terminé répond ici trois vidéos
const VIDS = page => page.route(/\/summary\?event=/, r => { const ev = new URL(r.request().url()).searchParams.get('event');
  const v = (n, h, d, x = '') => ({ id: `${ev}-${n}`, headline: h, thumbnail: `https://a.espncdn.com/media/${ev}-${n}.jpg`, duration: d, originalPublishDate: '2026-12-17T12:00:00Z', links: { source: { href: `https://media.video-cdn.espn.com/${ev}-${n}${x}.mp4` } } });
  return r.fulfill({ json: { videos: [v(1, 'Full highlights of the game', 192), v(2, 'Buzzer-beater three to win it', 27), v(3, 'Coach reacts after the win', 95), v(4, 'Mitchell Robinson stuffs the shot', 20, '_US_ONLY')] } }); });

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Tendance actuelle : les articles qui font du bruit en carrousel numéroté, avec leur photo et leur club, titres en Anton', async ({ page }) => {
      await onlyCache(page); await boot(page, { ls: NEWS });
      await ready(page);
      const sec = page.locator('#v-home .trd');
      await expect(sec.locator('.h2')).toHaveText('Tendance actuelle');
      // deux sujets : Liverpool (3 médias) puis les Knicks (2) ; ni l'article seul, ni le sujet de plus de 24 h, ni celui sans photo
      const cards = sec.locator('.trl .trc');
      await expect(cards).toHaveCount(2);
      await expect(sec.locator('.count')).toHaveText('2 sujets');
      const one = cards.nth(0), two = cards.nth(1);
      await expect(one).toHaveClass(/\bone\b/);
      await expect(one.locator('.trcn')).toHaveText('01');
      await expect(two.locator('.trcn')).toHaveText('02');
      await expect(one.locator('.tt')).toContainText('Salah');
      await expect(one.locator('.trw')).toHaveText('Liverpool');
      await expect(one.locator('.trm')).toHaveText(/^3 médias · /);
      await expect(one.locator('.trup')).toHaveText('En hausse');
      await expect(two.locator('.tt')).toContainText('Knicks');
      await expect(two.locator('.trw')).toContainText('Knicks');
      await expect(two.locator('.tt')).not.toContainText('entraîneur');
      await expect(cards.locator('img.im')).toHaveCount(2);
      await expect(sec).not.toContainText('Real Madrid');
      await expect(sec).not.toContainText('Betis');
      // la première carte est inversée, les chiffres et les titres en Anton
      const [b1, b2] = await Promise.all([one, two].map(c => c.evaluate(e => getComputedStyle(e).backgroundColor)));
      expect(b1).not.toBe(b2);
      expect(await one.locator('.trcn').evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^Anton/);
      expect(await one.locator('.tt').evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^Anton/);
      // le carrousel défile seul : la page ne déborde pas
      expect(await sec.locator('.trl').evaluate(e => getComputedStyle(e).overflowX)).toBe('auto');
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      // toucher une carte ouvre son article
      await one.click();
      await expect(page.locator('#reader')).toHaveClass(/\bon\b/);
    });

    test('Vidéos : résumés, actions et réactions des derniers matchs de tes clubs, filtrables et lues dans l’app ; À suivre avant les tendances', async ({ page }) => {
      await onlyCache(page); await VIDS(page); await boot(page, { ls: NEWS });
      await ready(page);
      // l'ordre de « Pour toi » : À suivre, puis Tendance actuelle, Vidéos et Statistiques
      const order = await page.$$eval('#v-home .hmain>.sec', a => a.map(e => ['tix', 'trd', 'hvd', 'stx'].find(c => e.classList.contains(c))).filter(Boolean));
      expect(order).toEqual(['tix', 'trd', 'hvd', 'stx']);
      // de l'air entre deux sections
      expect(await page.locator('#v-home .trd').evaluate(e => parseFloat(getComputedStyle(e).paddingTop))).toBeGreaterThanOrEqual(56);
      const sec = page.locator('#v-home .hvd');
      await expect(sec.locator('.h2')).toHaveText('Vidéos');
      const cards = sec.locator('.hvc'); const n = await cards.count();
      expect(n).toBeGreaterThanOrEqual(3); expect(n).toBeLessThanOrEqual(16);
      await expect(sec).not.toContainText('stuffs the shot'); // la vidéo réservée aux États-Unis est écartée
      const nRes = await page.evaluate(() => D.hv.filter(x => x.c === 'res').length); expect(nRes).toBeGreaterThanOrEqual(1);
      await expect(sec.locator('.hvf .pf')).toHaveText([/^Tout/, /^Résumés/, /^Actions/, /^Réactions/]);
      await expect(cards.first().locator('.du')).toBeVisible();
      await expect(cards.first().locator('.mt .lg')).toHaveCount(1);
      // filtrer : seuls les résumés restent
      await sec.locator('.hvf .pf', { hasText: 'Résumés' }).click();
      const vis = page.locator('#v-home .hvd .hvc:visible');
      await expect(vis).toHaveCount(nRes);
      await expect(vis.locator('.hvt')).toHaveText(Array(nRes).fill('Résumé'));
      await expect(page.locator('#v-home .hvd .hvf .pf.on')).toContainText('Résumés');
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      // toucher une vidéo la lit dans l'app
      await vis.first().click();
      await expect(page.locator('#lhplay')).toHaveClass(/\bon\b/);
      await expect(page.locator('#lhplay video')).toHaveAttribute('src', /\.mp4$/);
      await expect(page.locator('#lhplay b')).toHaveText(await page.evaluate(() => D.hv.find(x => x.c === 'res').h));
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

test('Vidéos : un match masqué par le mode sans spoiler n’en donne aucune ; sans vidéo, pas de section', async ({ page }) => {
  await onlyCache(page); await VIDS(page); await boot(page, { ls: NEWS });
  await ready(page);
  await expect(page.locator('#v-home .hvd')).toHaveCount(1);
  await page.evaluate(() => { S.clubs.forEach(k => { S.spoiler[k] = true; }); renderHome(); });
  await expect(page.locator('#v-home .hvd')).toHaveCount(0);
});

test('sans sujet repris par deux médias, pas de Tendance actuelle ; sans classement, pas de Statistiques', async ({ page }) => {
  await page.route(/\/standings(\?|$)/, r => r.abort()); await onlyCache(page);
  await boot(page, { ls: { 'sifflet.news': { ...NEWS['sifflet.news'], items: NEWS['sifflet.news'].items.filter(n => n.id === 'c1') } } });
  await ready(page);
  await expect(page.locator('#v-home .trd')).toHaveCount(0);
  await expect(page.locator('#v-home .stx')).toHaveCount(0);
});
