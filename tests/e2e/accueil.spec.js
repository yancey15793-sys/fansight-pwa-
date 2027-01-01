import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// « Pour toi » en boîtes (demande n° 31, 22 décembre 2026) : le rail Tes clubs, puis Aujourd'hui (ou Prochainement),
// Pendant ta nuit (ou Depuis ta visite), À la une, une boîte par club suivi (trois au plus), Vidéos et Classement.
// Retirés : histoires, tickets « À suivre », briefing, cartes à retourner, Tendance actuelle et Statistiques.
// Heure figée : 17 décembre 2026, 22:18 UTC (18:18 en Guadeloupe).
const T0 = Date.parse('2026-12-17T22:18:00Z');
// les actus sont posées dans le cache (sifflet.news) : trois médias sur Salah (Liverpool), deux sur les Knicks,
// un article seul sur le Real Madrid et deux articles des Knicks sans photo
const it = (id, title, src, hAgo, extra = {}) => ({ id, title, link: 'https://www.lequipe.fr/' + id, date: T0 - hAgo * 3600e3, desc: title, img: `https://a.espncdn.com/photo/2026/1217/${id}.jpg`, src, sid: 'x-' + src, sport: 'soccer', lgKey: null, teamKey: null, ...extra });
const NEWS = { 'sifflet.news': { at: T0 - 600e3, src: {}, items: [
  it('a1', 'Liverpool : Mohamed Salah prolonge son contrat jusqu’en 2028', 'L’Équipe', 1),
  it('a2', 'Mohamed Salah prolonge son contrat avec Liverpool jusqu’en 2028', 'RMC Sport', 2),
  it('a3', 'Officiel : Salah prolonge à Liverpool jusqu’en 2028', 'Foot Mercato', 9),
  it('a4', 'Liverpool : Arne Slot fait le point sur l’infirmerie avant Arsenal', 'L’Équipe', 6),
  it('b1', 'Les Knicks enchaînent une cinquième victoire de suite face à Boston', 'Basket USA', 8, { sport: 'basketball' }),
  it('b2', 'Cinquième victoire de suite pour les Knicks contre Boston', 'Basket Session', 10, { sport: 'basketball' }),
  it('c1', 'Un article isolé sur le Real Madrid et son nouveau stade', 'L’Équipe', 3),
  it('e1', 'Les Knicks recrutent un nouvel entraîneur adjoint venu de Miami', 'Basket USA', 4, { sport: 'basketball', img: '' }),
  it('e2', 'Jalen Brunson incertain pour le prochain match des Knicks', 'Basket Session', 5, { sport: 'basketball', img: '' })] } };
// seules ces actus comptent : les flux (par le Worker) et ESPN News des données figées sont coupés
const onlyCache = page => page.route(u => /[?&]url=|\/news(\?|$)|\.rss|\/feed|\/rss/.test(u.href), r => r.abort());
const ready = async page => { await homeReady(page); await page.waitForFunction(() => !D.nxP && !D.ptStP && !D.hvP, null, { timeout: 15000 }); await page.waitForTimeout(200); };
const titles = page => page.$$eval('#v-home .lh.pt .lbx', a => a.map(e => (e.querySelector('.bxh h2') || {}).textContent));
// les résumés ESPN des matchs ne sont pas dans les données figées : chaque match terminé répond ici quatre vidéos
const VIDS = page => page.route(/\/summary\?event=/, r => { const ev = new URL(r.request().url()).searchParams.get('event');
  const v = (n, h, d, x = '') => ({ id: `${ev}-${n}`, headline: h, thumbnail: `https://a.espncdn.com/media/${ev}-${n}.jpg`, duration: d, originalPublishDate: `2026-12-17T1${n}:00:00Z`, links: { source: { href: `https://media.video-cdn.espn.com/${ev}-${n}${x}.mp4` } } });
  return r.fulfill({ json: { videos: [v(1, 'Full highlights of the game', 192), v(2, 'Buzzer-beater three to win it', 27), v(3, 'Coach reacts after the win', 95), v(4, 'Mitchell Robinson stuffs the shot', 20, '_US_ONLY')] } }); });
const NIGHT = { onboarded: true, fav: FAVS, lastVisit: Date.parse('2026-12-17T00:18:00Z') };

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Pour toi : une colonne de boîtes dans l’ordre, Aujourd’hui en lignes de match, rien ne déborde', async ({ page }) => {
      await onlyCache(page); await VIDS(page); await boot(page, { ls: NEWS });
      await ready(page);
      const T = await titles(page);
      const at = t => T.indexOf(t);
      expect(T[0]).toBe('Aujourd’hui');
      expect(at('À la une')).toBeGreaterThan(at('Aujourd’hui'));
      expect(at('Vidéos')).toBeGreaterThan(at('À la une'));
      expect(at('Classement')).toBe(T.length - 1);
      // rien de l'ancienne page
      await expect(page.locator('#v-home .tix, #v-home .brief, #v-home .night, #v-home .trd, #v-home .hvd, #v-home .stx, #story, #v-home .ring.sn, #v-home .ring.ss')).toHaveCount(0);
      // un seul modèle de boîte : même rayon et même marge intérieure partout
      // (le carrousel des clubs porte sa marge sur chaque panneau)
      const st = await page.$$eval('#v-home .lh.pt .lbx', a => [...new Set(a.map(e => getComputedStyle(e).borderRadius))]);
      expect(st).toHaveLength(1);
      const pd = await page.$$eval('#v-home .lh.pt .lbx:not(.ptcar), #v-home .ptpn', a => [...new Set(a.map(e => getComputedStyle(e).paddingLeft))]);
      expect(pd).toHaveLength(1);
      // Aujourd'hui : cinq matchs des suivis au plus, le direct d'abord, puis à venir, puis terminés
      const box = page.locator('#v-home .ptday');
      const rows = await box.locator('.mln').evaluateAll(a => a.filter(b => !b.matches('.pth3 ~ * .mln, .pth3 ~ .mln')).map(b => { const g = findGame(b.dataset.id); return { f: isMine(g) || S.leagues.includes(g.lk), s: g.state }; }));
      expect(rows.length).toBeGreaterThan(0); expect(rows.length).toBeLessThanOrEqual(5);
      rows.forEach(r => expect(r.f, 'match d\'un suivi').toBe(true));
      const rk = { in: 0, pre: 1, post: 2 }; for (let i = 1; i < rows.length; i++) expect(rk[rows[i].s]).toBeGreaterThanOrEqual(rk[rows[i - 1].s]);
      await expect(box.locator('.bxsub')).toHaveText(/\d+ matchs? de tes suivis$/);
      // dessous, « Tes clubs, ensuite » : le prochain match des clubs qui ne jouent pas aujourd'hui, trois au plus, à venir seulement
      await expect(box.locator('.pth3')).toHaveText('Tes clubs, ensuite');
      const soon = await box.locator('.pth3 ~ * .mln, .pth3 ~ .mln').evaluateAll(a => a.map(b => { const g = findGame(b.dataset.id); return isMine(g) && g.state; }));
      expect(soon.length).toBeGreaterThan(0); expect(soon.length).toBeLessThanOrEqual(3); expect([...new Set(soon)]).toEqual(['pre']);
      // aucun nom coupé, rien qui déborde
      expect(await page.$$eval('#v-home .mln .nm', a => a.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.textContent))).toEqual([]);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      // « Tous les matchs » mène à l'onglet Matchs
      await box.locator('[data-act="go"][data-v="games"]').click();
      await expect(page.locator('#v-games h1')).toHaveText('Matchs');
    });

    test('À la une : le sujet repris par le plus de médias, en Inter ; puis une boîte par club suivi, sans doublon', async ({ page }) => {
      await onlyCache(page); await boot(page, { ls: NEWS });
      await ready(page);
      const une = page.locator('#v-home .lbx.news');
      await expect(une.locator('.lhhero .tt')).toContainText('Salah');
      await expect(une.locator('.lhhero .ptk')).toHaveText('3 médias');
      expect(await une.locator('.lhhero .tt').evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^Inter/);
      const lines = une.locator('.lht2 .dzr');
      expect(await lines.count()).toBeLessThanOrEqual(3);
      await expect(lines.filter({ hasText: 'Salah' })).toHaveCount(0); // le sujet de la une n'est pas répété
      // les clubs : une seule boîte en carrousel, 5 panneaux au plus, les clubs suivis à l'actu la plus récente d'abord (demande n° 34)
      await expect(page.locator('#v-home .lbx.ptclub')).toHaveCount(1);
      const car = page.locator('#v-home .ptcar'); const panes = car.locator('.ptpn');
      const names = await panes.locator('.bxh h2').allTextContents();
      expect(names.length).toBeGreaterThan(0); expect(names.length).toBeLessThanOrEqual(5);
      const fresh = await panes.evaluateAll(a => a.map(pn => Math.max(...[...pn.querySelectorAll('[data-act="read"]')].map(b => findNews(b.dataset.id).date || 0))));
      expect(fresh).toEqual([...fresh].sort((x, y) => y - x));
      const fol = await page.evaluate(() => S.clubs.map(k => TEAMS[k].name)); expect(names.every(n => fol.includes(n))).toBe(true);
      for (let i = 0; i < names.length; i++) { expect(await panes.nth(i).locator('.dzr').count()).toBeLessThanOrEqual(3); await expect(panes.nth(i).locator('.bxh .lg')).toHaveCount(1); }
      await expect(car.locator('.ptdots button')).toHaveCount(names.length > 1 ? names.length : 0);
      await expect(page.locator('#v-home .ptclub', { hasText: 'Brunson' })).toHaveCount(1);
      // un panneau prend toute la largeur de la boîte ; un point amène son club
      const bw = await car.evaluate(e => e.querySelector('.ptrk').clientWidth);
      expect(await panes.first().evaluate(e => e.getBoundingClientRect().width)).toBeCloseTo(bw, 0);
      if (names.length > 1) {
        await car.locator('.ptdots button').nth(1).click();
        await expect.poll(() => car.evaluate(e => Math.round(e.querySelector('.ptrk').scrollLeft))).toBe(Math.round(bw));
        await expect(car.locator('.ptdots button').nth(1)).toHaveClass(/\bon\b/);
        await car.locator('.ptdots button').first().click();
        await expect.poll(() => car.evaluate(e => e.querySelector('.ptrk').scrollLeft)).toBe(0);
      }
      const clubs = panes;
      // aucune actu deux fois sur la page
      const ids = await page.$$eval('#v-home [data-act="read"]', a => a.map(e => e.dataset.id));
      expect(new Set(ids).size).toBe(ids.length);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      // « Tout voir » d'un club ouvre sa page sur Actus ; celui de la une, l'onglet Actus
      await clubs.first().locator('[data-act="pt-club"]').click();
      await expect(page.locator('#page')).toHaveClass(/\bon\b/);
      await expect(page.locator('#page .tabs [data-k="news"]')).toHaveClass(/\bon\b/);
      await page.locator('#page [data-act="pg-back"]').click();
      await une.locator('[data-act="go"][data-v="news"]').click();
      await expect(page.locator('#v-news')).toBeVisible();
    });

    test('Classement : tes clubs et leurs voisins, un segment par ligue, « Tout voir » vers le tableau complet', async ({ page }) => {
      await onlyCache(page); await boot(page, { ls: NEWS });
      await ready(page);
      const box = page.locator('#v-home .pttab');
      await expect(box.locator('.bxh h2')).toHaveText('Classement');
      const lks = await page.evaluate(() => ptLeagues().filter(lk => D.stand[lk] && D.stand[lk].groups.length));
      await expect(box.locator('.lhseg button')).toHaveCount(lks.length > 1 ? lks.length : 0);
      // la première ligue : le club suivi en évidence, avec au plus deux voisins par club
      const me = box.locator('.lhr.me');
      await expect(me).toHaveCount(await page.evaluate(lk => S.clubs.filter(k => TEAMS[k].l === lk).length, lks[0]));
      const n = await box.locator('.lhr:not(.hd)').count();
      expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(3 * await me.count());
      // la NBA : conférence du club en sur-titre
      if (lks.includes('nba')) {
        await box.locator('.lhseg [data-k="nba"]').click();
        await expect(page.locator('#v-home .pttab .lhseg [data-k="nba"]')).toHaveClass(/\bon\b/);
        await expect(page.locator('#v-home .pttab .lhr.me')).toContainText('Knicks');
        await expect(page.locator('#v-home .pttab .ptgh').first()).toHaveText(/^Conférence/i);
      }
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.locator('#v-home .pttab [data-act="lh-table"]').click();
      await expect(page.locator('#page')).toHaveClass(/\bon\b/);
    });
  });
}

test('Le moment : le résultat de ton club en tête, absent d’Aujourd’hui ; en mode sans spoiler, « Révéler » ; les autres dans Pendant ta nuit', async ({ page }) => {
  await onlyCache(page); await boot(page, { store: NIGHT, ls: NEWS });
  await ready(page);
  const ld = page.locator('#v-home .ldx'), card = ld.locator('.ldm');
  await expect(ld.locator('h2')).toHaveText('Le moment');
  expect(await page.evaluate(() => document.querySelector('#v-home .lbx') === document.querySelector('#v-home .ldx'))).toBe(true);
  await expect(card).toContainText('Pelicans'); await expect(card).toContainText('Knicks');
  const id = await card.getAttribute('data-id');
  const g = await page.evaluate(id => { const g = findGame(id); return [g.away.score, g.home.score]; }, id);
  const sc = ld.locator('.big, .trs'); await expect(sc).toHaveText(`${g[0]}-${g[1]}`);
  await expect(page.locator(`#v-home .ptday [data-id="${id}"]`)).toHaveCount(0);
  await expect(page.locator('#v-home .ptnight')).toHaveCount(0); // le seul résultat n'est pas répété
  await expect(ld.locator('[data-act="reveal"]')).toHaveCount(0);
  // sans spoiler : ni score, ni courbe, ni titre, ni marqueurs, même pour un lecteur d'écran ; « Révéler » les montre
  await page.evaluate(() => { S.spoiler.nyk = true; renderHome(); });
  await expect(ld.locator('.vsb')).toHaveText('– : –'); await expect(ld.locator('.big, .trs, .trc, .nwt, .fsc')).toHaveCount(0);
  expect(await card.getAttribute('aria-label')).not.toContain(g[1]);
  await ld.locator('[data-act="reveal"]').click();
  await expect(sc).toHaveText(`${g[0]}-${g[1]}`); await expect(ld.locator('[data-act="reveal"]')).toHaveCount(0);
  // un autre résultat de la nuit : sa boîte, en lignes
  const o = await page.evaluate(id => { S.spoiler.nyk = false; const g = findGame(id), x = Object.assign({}, g, { id: '910078', date: g.date - 36e5 }); (D.nx.nyk = D.nx.nyk || { at: now(), gs: [] }).gs.push(x); nsStore(); renderHome(); return [x.id, x.away.score, x.home.score]; }, id);
  const box = page.locator('#v-home .ptnight'); await expect(box.locator('.bxh h2')).toHaveText('Pendant ta nuit'); await expect(box.locator('.bxsub')).toHaveText('1 autre résultat de tes clubs');
  await expect(box.locator('.mln')).toHaveAttribute('data-id', o[0]); await expect(box.locator('.mln .sc')).toHaveText(`${o[1]} – ${o[2]}`);
  // toucher la carte ouvre le centre de match
  await card.click();
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
});

test('sans résultat depuis la dernière visite, pas de Pendant ta nuit ; sans match des suivis aujourd’hui, Prochainement', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: NEWS });
  await ready(page);
  await expect(page.locator('#v-home .ptnight')).toHaveCount(0);
  await page.evaluate(() => { const d = D.days[TODAY()]; d.games = d.games.filter(g => !isMine(g) && !S.leagues.includes(g.lk)); renderHome(); });
  const box = page.locator('#v-home .ptday');
  await expect(box.locator('.bxh h2')).toHaveText('Prochainement');
  const r = await box.locator('.mln').evaluateAll(a => a.map(b => { const g = findGame(b.dataset.id); return { pre: g.state === 'pre' && g.date > now(), mine: isMine(g) }; }));
  expect(r.length).toBeGreaterThan(0); expect(r.length).toBeLessThanOrEqual(5);
  r.forEach(x => { expect(x.pre).toBe(true); expect(x.mine).toBe(true); });
});

test('Vidéos : une grande vignette puis trois lignes, lues dans l’app ; rien en mode sans spoiler', async ({ page }) => {
  await onlyCache(page); await VIDS(page); await boot(page, { ls: NEWS });
  await ready(page);
  const box = page.locator('#v-home .ptvid');
  await expect(box.locator('.bxh h2')).toHaveText('Vidéos');
  await expect(box.locator('.ptvh')).toHaveCount(1);
  expect(await box.locator('.ptvr').count()).toBeLessThanOrEqual(3);
  await expect(box).not.toContainText('stuffs the shot'); // la vidéo réservée aux États-Unis est écartée
  await expect(box.locator('.ptvh .mt')).toHaveText(/^(Résumé|Action|Réaction|Vidéo) · /);
  await box.locator('.ptvh').click();
  await expect(page.locator('#lhplay')).toHaveClass(/\bon\b/);
  await expect(page.locator('#lhplay video')).toHaveAttribute('src', /\.mp4$/);
  await page.locator('#lhplay [data-act="lh-vclose"]').click();
  await page.evaluate(() => { S.clubs.forEach(k => { S.spoiler[k] = true; }); renderHome(); });
  await expect(page.locator('#v-home .ptvid')).toHaveCount(0);
});

test('sans classement, pas de Classement ; sans actu de tes suivis, ni À la une ni boîte de club', async ({ page }) => {
  await page.route(/\/standings(\?|$)/, r => r.abort()); await onlyCache(page);
  // une seule actu, sans rapport avec les suivis (un cache vide ferait passer l'app sur ses actus de démonstration)
  await boot(page, { ls: { 'sifflet.news': { ...NEWS['sifflet.news'], items: [it('z1', 'Roland-Garros : le tirage au sort du tableau est connu', 'L’Équipe', 2, { sport: 'tennis' })] } } });
  await ready(page);
  await expect(page.locator('#v-home .pttab')).toHaveCount(0);
  await expect(page.locator('#v-home .lbx.news, #v-home .ptclub')).toHaveCount(0);
});

test('une recherche montre les matchs qui correspondent, en lignes', async ({ page }) => {
  await boot(page);
  await homeReady(page);
  const nm = await page.evaluate(() => D.days[TODAY()].games[0].home.name);
  await page.locator('#v-home [data-act="search"]').click();
  await page.locator('#q').fill(nm);
  const box = page.locator('#v-home .ptday');
  await expect(box.locator('.bxh h2')).toHaveText('Les matchs');
  await expect(box.locator('.mln').first()).toContainText(await page.evaluate(() => D.days[TODAY()].games[0].home.short));
  await expect(page.locator('#v-home .lbx.news')).toHaveCount(0);
});

// Depuis le 23 décembre 2026 (demande de Yancey) : le rail des clubs est dans l'en-tête fixe de « Pour toi » et ne disparaît
// jamais au défilement ; il se resserre (tuiles de 36 px, noms masqués). La boîte « Tes clubs » n'existe plus.
test('le rail des clubs reste visible en haut de Pour toi au défilement, et pas sur une page de compétition', async ({ page }) => {
  await onlyCache(page); await VIDS(page); await boot(page, { ls: NEWS });
  await ready(page);
  await expect(page.locator('#v-home .hclubs')).toHaveCount(0);
  const rail = page.locator('#v-home .vfix .rail');
  await expect(rail).toHaveCount(1);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator('body')).toHaveClass(/\bcmp\b/);
  await page.waitForTimeout(400);
  const r = await rail.evaluate(e => { const b = e.getBoundingClientRect(); const t = e.querySelector('.ring, .lg.rt'); return { top: b.top, bottom: b.bottom, tile: t && t.getBoundingClientRect().width, lb: getComputedStyle(e.querySelector('.lb')).opacity }; });
  expect(r.top).toBeGreaterThanOrEqual(0); expect(r.bottom).toBeLessThan(260);
  expect(r.tile).toBe(36); expect(r.lb).toBe('0');
  // toucher une tuile ouvre toujours la page du club
  await rail.locator('[data-act="filter"]').first().click();
  await expect(page.locator('#page.on')).toHaveCount(1);
  await page.evaluate(() => pgBack());
  await page.evaluate(() => pickComp('nba')); await page.waitForTimeout(300);
  await expect(page.locator('#v-home .rail')).toHaveCount(0);
});
