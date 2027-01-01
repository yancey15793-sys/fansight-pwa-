import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Pour toi, la une et le fil (31 décembre 2026, prototype validé : « Le classement dans le fil, oui intègre la page à FanSight ») :
// la bande des matchs du jour, le direct de tes clubs, une seule photo, le fil (ta nuit, ce soir, les jours suivants et leurs affiches,
// les derniers résultats), les vidéos et les souvenirs. Le classement n'a plus de section : le rang est à côté du nom.
// Heure figée : 17 décembre 2026, 22:18 UTC (18:18 en Guadeloupe).
const T0 = Date.parse('2026-12-17T22:18:00Z');
// les actus sont posées dans le cache (sifflet.news) : trois médias sur Salah (Liverpool), deux sur les Knicks,
// un article seul sur le Real Madrid et trois articles sans photo, deux des Knicks et un du Real Madrid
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
  it('e2', 'Jalen Brunson incertain pour le prochain match des Knicks', 'Basket Session', 5, { sport: 'basketball', img: '' }),
  it('c2', 'Le Real Madrid dévoile la date de son prochain stage', 'RMC Sport', 7, { img: '' })] } };
// seules ces actus comptent : les flux (par le Worker) et ESPN News des données figées sont coupés
const onlyCache = page => page.route(u => /[?&]url=|\/news(\?|$)|\.rss|\/feed|\/rss/.test(u.href), r => r.abort());
const ready = async page => { await homeReady(page); await page.waitForFunction(() => !D.nxP && !D.ptStP && !D.hvP, null, { timeout: 15000 }); await page.waitForTimeout(200); };
const order = page => page.$$eval('#v-home .lh.pt .lbx', a => a.map(e => e.getAttribute('aria-labelledby')));
// les résumés ESPN des matchs ne sont pas dans les données figées : chaque match terminé répond ici quatre vidéos
const VIDS = page => page.route(/\/summary\?event=/, r => { const ev = new URL(r.request().url()).searchParams.get('event');
  const v = (n, h, d, x = '') => ({ id: `${ev}-${n}`, headline: h, thumbnail: `https://a.espncdn.com/media/${ev}-${n}.jpg`, duration: d, originalPublishDate: `2026-12-17T1${n}:00:00Z`, links: { source: { href: `https://media.video-cdn.espn.com/${ev}-${n}${x}.mp4` } } });
  return r.fulfill({ json: { videos: [v(1, 'Full highlights of the game', 192), v(2, 'Buzzer-beater three to win it', 27), v(3, 'Coach reacts after the win', 95), v(4, 'Mitchell Robinson stuffs the shot', 20, '_US_ONLY')] } }); });
const NIGHT = { onboarded: true, fav: FAVS, lastVisit: Date.parse('2026-12-17T00:18:00Z') };

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Pour toi : la bande, une photo, le fil, les vidéos et les souvenirs, sur une seule surface ; rien ne déborde', async ({ page }) => {
      await onlyCache(page); await VIDS(page); await boot(page, { ls: NEWS });
      await ready(page);
      const O = await order(page), L = ['ptlv', 'ptn', 'ptf', 'ptw', 'ptrdv'];
      expect(O).toEqual(L.filter(k => O.includes(k))); for (const k of ['ptn', 'ptf', 'ptw']) expect(O).toContain(k);
      // ni classement, ni actus par club, ni boîte d'affiches ; et plus de cartes : aucune section n'a de fond ni de contour
      await expect(page.locator('#v-home .pttab, #v-home .ptcar, #v-home [aria-labelledby="afb"], #v-home .tix, #v-home .brief')).toHaveCount(0);
      expect(await page.$$eval('#v-home .lh.pt .lbx', a => [...new Set(a.map(e => { const c = getComputedStyle(e); return [c.backgroundColor, c.boxShadow, c.borderRadius].join(' '); }))])).toEqual(['rgba(0, 0, 0, 0) none 0px']);
      // la bande : les matchs du jour des ligues suivies, sans ceux des clubs suivis (ils sont dans le fil) ; le direct, à venir, terminés
      const band = page.locator('#v-home .pfb');
      const rows = await band.locator('[data-id]').evaluateAll(a => a.map(b => { const g = findGame(b.dataset.id); return { f: S.leagues.includes(g.lk) && !isMine(g), s: g.state }; }));
      expect(rows.length).toBeGreaterThan(0); expect(rows.length).toBeLessThanOrEqual(12); rows.forEach(r => expect(r.f).toBe(true));
      const rk = { in: 0, pre: 1, post: 2 }; for (let i = 1; i < rows.length; i++) expect(rk[rows[i].s]).toBeGreaterThanOrEqual(rk[rows[i - 1].s]);
      // aucun match deux fois, aucun nom coupé, rien qui déborde
      const ids = await page.$$eval('#v-home .lh [data-act="match"], #v-home .pfb [data-act="match"]', a => a.map(e => e.dataset.id)); expect(new Set(ids).size).toBe(ids.length);
      expect(await page.$$eval('#v-home .pft .nm', a => a.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.textContent))).toEqual([]);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      // « Tous les matchs » mène à l'onglet Matchs
      await band.locator('[data-act="go"][data-v="games"]').click();
      await expect(page.locator('#v-games h1')).toHaveText('Matchs');
    });

    test('À lire : deux actus par club suivi, la première en photo, sans répéter la une ni deux fois le même sujet ; le nom du club ouvre ses actus', async ({ page }) => {
      await onlyCache(page); await boot(page, { ls: NEWS }); await ready(page);
      const g = page.locator('#v-home [data-g="lire"]'); await expect(g.locator('.pfl0 b')).toHaveText('À lire');
      const r = await g.evaluate(e => [...e.querySelectorAll('.pfc')].map(c => ({ k: c.querySelector('.pfch').dataset.k, ids: [...c.querySelectorAll('.pfa')].map(a => a.dataset.id), im: c.querySelectorAll('.pfa img').length })));
      expect(r.length).toBeGreaterThan(0); expect(r.length).toBeLessThanOrEqual(3); expect(r.reduce((n, c) => n + c.im, 0)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => { const a = [...document.querySelectorAll('#v-home .pfa')].map(e => e.dataset.id), n = D.news.find(x => x.id === a[0]); n.pv = 1; renderHome(); return [...document.querySelectorAll('#v-home .pfa')].some(e => e.dataset.id === a[0]) || delete n.pv && renderHome(); })).toBeFalsy(); // une annonce automatique d'ESPN n'y est pas
      const top = await page.locator('#v-home .pfhe').getAttribute('data-id'), ids = r.flatMap(c => c.ids); expect(new Set(ids).size).toBe(ids.length); expect(ids).not.toContain(top);
      // chaque actu parle bien de ce club, et un sujet repris par plusieurs médias ne sert qu'une fois
      for (const c of r) { expect(c.ids.length).toBeGreaterThan(0); expect(c.ids.length).toBeLessThanOrEqual(2); expect(await page.evaluate(([k, l]) => l.every(id => newsFor('club', k).some(n => n.id === id)), [c.k, c.ids])).toBe(true); }
      expect(await page.evaluate(l => stories(ptPool()).every(s => s.items.filter(n => l.includes(n.id)).length < 2), ids.concat(top))).toBe(true);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect((await g.locator('.pfch').evaluateAll(a => a.map(b => b.offsetHeight))).every(h => h >= 44)).toBe(true);
      await g.locator('.pfch').first().click(); await expect(page.locator('#page nav.tabs .on')).toHaveText(/Actus/);
    });

    test('À la une : une seule photo, le sujet repris par le plus de médias, en Inter ; les actus d’un club à une touche du rail', async ({ page }) => {
      await onlyCache(page); await boot(page, { ls: NEWS });
      await ready(page);
      const une = page.locator('#v-home .pfu');
      await expect(une.locator('.pfhe .tt')).toContainText('Salah');
      await expect(une.locator('.pfhe .mt')).toHaveText(/^3 médias · /);
      expect(await une.locator('.pfhe .tt').evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^Inter/);
      await expect(page.locator('#v-home .pfu [data-act="read"]')).toHaveCount(1);
      // la photo prend toute la largeur ; « Toutes les actus » ne passe pas sur la source
      const im = await une.locator('.pfhe .im').boundingBox(); expect([Math.round(im.x), Math.round(im.width)]).toEqual([0, width]);
      expect(await une.evaluate(u => { const r = document.createRange(); r.selectNodeContents(u.querySelector('.mt')); return [...r.getClientRects()].every(q => q.right <= u.querySelector('.pfal').getBoundingClientRect().left + 1); })).toBe(true);
      // les actus d'un seul club : sa tuile dans le rail, puis Actus
      await page.locator('#v-home .rail [data-act="filter"]').first().click(); await expect(page.locator('#page')).toHaveClass(/\bon\b/);
      await page.locator('#page .tabs [data-k="news"]').click(); await expect(page.locator('#page')).toContainText('Salah');
      await page.locator('#page [data-act="pg-back"]').click();
      await une.locator('[data-act="go"][data-v="news"]').click();
      await expect(page.locator('#v-news')).toBeVisible();
    });

    test('Le classement dans le fil : le rang à côté de chaque nom, l’écart en une phrase, le tableau complet dans la compétition', async ({ page }) => {
      await onlyCache(page); await boot(page, { ls: NEWS });
      await ready(page); await expect(page.locator('#v-home .pff .pft .nm small').first()).toBeVisible({ timeout: 15000 });
      // chaque rang affiché est la place de l'équipe dans son groupe, d'après le classement d'ESPN
      const r = await page.$$eval('#v-home .pff .pfm[data-id]', a => a.flatMap(b => { const g = findGame(b.dataset.id) || clubGames(S.clubs.find(k => clubGames(k).some(x => x.id === b.dataset.id))).find(x => x.id === b.dataset.id), T = awayFirst(g) ? [g.away, g.home] : [g.home, g.away];
        return [...b.querySelectorAll('.pft')].map((p, i) => { const sm = p.querySelector('.nm small'); if (!sm) return null; const gr = D.stand[g.lk].groups.find(x => x.entries.some(e => String(e.team.id) === String(T[i].id))); return { pre: g.state === 'pre', got: sm.textContent, want: ordFr(sortEntries(gr.entries).findIndex(e => String(e.team.id) === String(T[i].id)) + 1) }; }).filter(Boolean); }));
      expect(r.length).toBeGreaterThan(2); r.forEach(x => { expect(x.pre).toBe(true); expect(x.got).toBe(x.want); });
      const big = page.locator('#v-home .pfr.big'); await expect(big.locator('.pfp')).toHaveText(/(place|avance|égalité)/);
      // les informations du match : le bilan de chaque équipe d'après le classement, et la série de ton club d'après son calendrier
      const inf = () => page.evaluate(() => { const e = document.querySelector('#v-home .pfr.big'), id = e.querySelector('.pfm').dataset.id, g = findGame(id) || S.clubs.flatMap(clubGames).find(x => x.id === id), T = awayFirst(g) ? [g.away, g.home] : [g.home, g.away];
        const want = T.map(t => { const x = D.stand[g.lk].groups.flatMap(q => q.entries).find(q => String(q.team.id) === String(t.id)), v = n => +(x.stats.find(s => s.name === n) || {}).value || 0; return { v: v('wins'), d: v('losses') }; });
        const got = [...e.querySelectorAll('.pft i')].map(i => ({ v: +/(\d+) V/.exec(i.textContent)[1], d: +/(\d+) D/.exec(i.textContent)[1] })); const me = flMe(g), l = srGames(g.lk, me.t.id).gs.map(x => wkRes(x, me.t.id)); let n = 0; while (l[n] && l[n] === l[0]) n++;
        return { want, got, n, r: l[0], say: flSer(g), txt: e.querySelector('.pfp').textContent }; });
      await expect.poll(async () => (await inf()).n, { timeout: 15000 }).toBeGreaterThan(0); const q = await inf(); expect(q.got).toEqual(q.want);
      if (q.n > 1) { expect(q.say.toLowerCase()).toContain(`${['', '', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'][q.n] || q.n} ${{ V: 'victoires', N: 'nuls', D: 'défaites' }[q.r]} de suite`); await expect(big.locator('.pfp')).toContainText(q.say); }
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.evaluate(() => pickComp('nba')); await expect(page.locator('#v-home section[aria-labelledby="lht"] .lcrw:not(.hd)').first()).toBeVisible({ timeout: 15000 });
    });
  });
}

test('la une sans photo : son titre seul, sans cadre vide ; « Toutes les actus » reste dessous', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: { 'sifflet.news': { ...NEWS['sifflet.news'], items: NEWS['sifflet.news'].items.filter(n => n.id === 'e1') } } });
  await ready(page);
  const u = page.locator('#v-home .pfu'); await expect(u.locator('.pfhe .tt')).toHaveText('Les Knicks recrutent un nouvel entraîneur adjoint venu de Miami'); await expect(u.locator('.im')).toHaveCount(0);
  expect((await u.locator('.pfhe').boundingBox()).height).toBeLessThan(260); await expect(u.locator('.pfal')).toBeVisible();
});

test('Pendant ta nuit : les résultats de tes clubs en tête du fil, une seule fois ; en mode sans spoiler, « Révéler »', async ({ page }) => {
  await onlyCache(page); await boot(page, { store: NIGHT, ls: NEWS });
  await ready(page);
  const box = page.locator('#v-home .pfg[data-g="nuit"]'), ln = box.locator('.pfm');
  await expect(page.locator('#v-home .pff .pfg').first()).toHaveAttribute('data-g', 'nuit');
  await expect(box.locator('.pfl0 b')).toHaveText('Pendant ta nuit'); await expect(ln).toHaveCount(1);
  await expect(ln.locator('.nm')).toHaveText(['Knicks', 'Pelicans']); // pas de rang à côté d'un résultat
  const id = await ln.getAttribute('data-id');
  const g = await page.evaluate(id => { const g = findGame(id); return [g.away.score, g.home.score]; }, id);
  await expect(ln.locator('.pft b')).toHaveText(g);
  await expect(page.locator(`#v-home [data-act="match"][data-id="${id}"]`)).toHaveCount(1);
  await expect(box.locator('[data-act="reveal"]')).toHaveCount(0);
  // sans spoiler : score caché, sans le perdant en gris ; « Révéler » le montre
  await page.evaluate(() => { S.spoiler.nyk = true; renderHome(); });
  // ni bilan, ni série : ils diraient le résultat de la nuit
  expect(await page.evaluate(() => clubGames('nyk').filter(g => g.state === 'pre').slice(0, 1).map(g => [flSer(g), flRec(g, flMe(g).t)]))).toEqual([['', '']]);
  await expect(ln.locator('.pft b, .pft.lose')).toHaveCount(0); await expect(ln).toHaveAttribute('aria-label', /score masqué/);
  await box.locator('[data-act="reveal"]').click();
  await expect(ln.locator('.pft b')).toHaveText(g); await expect(box.locator('[data-act="reveal"]')).toHaveCount(0);
  // toucher la ligne ouvre le centre de match
  await ln.click();
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
});

test('un jour sans match de tes clubs : pas de nuit, le prochain match en très grand, puis trois jours et « Toute la semaine »', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: NEWS });
  await ready(page);
  await expect(page.locator('#v-home .pfg[data-g="nuit"]')).toHaveCount(0);
  await page.evaluate(() => { const d = D.days[TODAY()]; d.games = d.games.filter(g => !isMine(g) && !S.leagues.includes(g.lk)); S.clubs.forEach(k => { if (D.nx[k] && D.nx[k].gs) D.nx[k].gs = D.nx[k].gs.filter(g => ymd(new Date(g.date)) !== TODAY()); }); renderHome(); });
  await expect(page.locator('#v-home .pfb')).toHaveCount(0); // rien aujourd'hui dans tes ligues : pas de bande vide
  const days = page.locator('#v-home .pfg[data-g^="j"]'), big = page.locator('#v-home .pfr.big');
  await expect(big).toHaveCount(1); await expect(big.locator('.pfh')).toHaveText(/^\d\d:\d\d$|^À fixer$/);
  expect(await days.locator('.pfr:not(.af) .pfm').evaluateAll(a => a.every(b => { const g = S.clubs.flatMap(k => clubGames(k)).find(x => x.id === b.dataset.id); return g && g.state === 'pre' && isMine(g); }))).toBe(true);
  expect(await days.count()).toBeLessThanOrEqual(3);
  const more = page.locator('#v-home [data-act="pt-o"][data-k="fil"]'); await expect(more).toHaveText('Toute la semaine');
  await more.click(); await expect(more).toHaveAttribute('aria-expanded', 'true'); await expect(more).toBeFocused(); expect(await days.count()).toBeGreaterThan(3);
  await more.click(); await expect(days).toHaveCount(3);
});

test('Vidéos : un carrousel sans pastilles, huit au plus, lues dans l’app ; rien en mode sans spoiler', async ({ page }) => {
  await onlyCache(page); await VIDS(page); await boot(page, { ls: NEWS });
  await ready(page);
  const box = page.locator('#v-home section[aria-labelledby="ptw"]'), c = box.locator('.lhvid .lhvc');
  await expect(box.locator('.bxh h2')).toHaveText('Vidéos');
  const n = await c.count(); expect(n).toBeGreaterThan(1); expect(n).toBeLessThanOrEqual(8);
  await expect(box.locator('.bxn')).toHaveText(n + ' vidéos'); await expect(box.locator('.lhvid')).toHaveAttribute('aria-label', `Vidéos, ${n} vidéos`);
  await expect(box.locator('.ptdots, .lhseg, [role="tab"]')).toHaveCount(0);
  await expect(box).not.toContainText('stuffs the shot'); // la vidéo réservée aux États-Unis est écartée
  await expect(c.first().locator('.ytc')).toHaveText(/^(Résumé|Action|Réaction|Vidéo) · /);
  // il avance au doigt seulement, une vignette dépasse toujours pour dire qu'il y en a d'autres, et la page ne déborde pas
  expect(await box.locator('.lhvid').evaluate(e => [e.scrollWidth > e.clientWidth, e.scrollLeft, e.children[1].getBoundingClientRect().left < innerWidth])).toEqual([true, 0, true]);
  expect(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth)).toBe(true);
  await c.first().click();
  await expect(page.locator('#lhplay')).toHaveClass(/\bon\b/);
  await expect(page.locator('#lhplay video')).toHaveAttribute('src', /\.mp4$/);
  await page.locator('#lhplay [data-act="lh-vclose"]').click();
  await page.evaluate(() => { S.clubs.forEach(k => { S.spoiler[k] = true; }); renderHome(); });
  await expect(box).toHaveCount(0);
});

test('sans classement, aucun rang ; sans actu de tes suivis, pas de photo', async ({ page }) => {
  await page.route(/\/standings(\?|$)/, r => r.abort()); await onlyCache(page);
  // une seule actu, sans rapport avec les suivis (un cache vide ferait passer l'app sur ses actus de démonstration)
  await boot(page, { ls: { 'sifflet.news': { ...NEWS['sifflet.news'], items: [it('z1', 'Roland-Garros : le tirage au sort du tableau est connu', 'L’Équipe', 2, { sport: 'tennis' })] } } });
  await ready(page);
  await expect(page.locator('#v-home .pft .nm small')).toHaveCount(0); await expect(page.locator('#v-home .pft i')).toHaveCount(0); await expect(page.locator('#v-home .pff')).toHaveCount(1);
  await expect(page.locator('#v-home .pfu')).toHaveCount(0);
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
  await expect(page.locator('#v-home .pfu, #v-home .pfb')).toHaveCount(0);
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
