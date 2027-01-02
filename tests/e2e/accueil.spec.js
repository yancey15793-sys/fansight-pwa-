import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// « Pour toi » en huit blocs (validé par Yancey le 2 janvier 2027) : Aujourd'hui, Les affiches de la semaine, Tes joueurs, Actus par club,
// Vidéos, Classement, Ce jour-là et Ton année, dans cet ordre ; un bloc sans données disparaît. Le calcul est dans hfFeed (UI.hf), le rendu dans hfRender.
// Retirés : À la une, le carrousel des clubs, Prochainement et Pendant ta nuit (ce dernier est une partie d'Aujourd'hui).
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
const ids = page => page.$$eval('#v-home .lh.pt .lbx', a => a.map(e => e.getAttribute('aria-labelledby')));
// les résumés ESPN des matchs ne sont pas dans les données figées : chaque match terminé répond ici quatre vidéos
const VIDS = page => page.route(/\/summary\?event=/, r => { const ev = new URL(r.request().url()).searchParams.get('event');
  const v = (n, h, d, x = '') => ({ id: `${ev}-${n}`, headline: h, thumbnail: `https://a.espncdn.com/media/${ev}-${n}.jpg`, duration: d, originalPublishDate: `2026-12-17T1${n}:00:00Z`, links: { source: { href: `https://media.video-cdn.espn.com/${ev}-${n}${x}.mp4` } } });
  return r.fulfill({ json: { videos: [v(1, 'Full highlights of the game', 192), v(2, 'Buzzer-beater three to win it', 27), v(3, 'Coach reacts after the win', 95), v(4, 'Mitchell Robinson stuffs the shot', 20, '_US_ONLY')] } }); });
const NIGHT = { onboarded: true, fav: FAVS, lastVisit: Date.parse('2026-12-17T00:18:00Z') };

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Pour toi : les blocs dans l’ordre, un seul compte dans Aujourd’hui, rien ne déborde', async ({ page }) => {
      await onlyCache(page); await VIDS(page); await boot(page, { ls: NEWS });
      await ready(page); await expect(page.locator('#v-home .afbx .mln').first()).toBeVisible({ timeout: 20000 });
      const T = await ids(page); const ORDER = ['ptd', 'afb', 'ptpa', 'ptn', 'ptw', 'ptt', 'cjb', 'yrt'];
      expect(T).toEqual(ORDER.filter(x => T.includes(x))); // aucun autre bloc, et jamais un ordre différent
      expect(T).toEqual(expect.arrayContaining(['ptd', 'afb', 'ptn', 'ptw', 'ptt'])); expect(T[0]).toBe('ptd');
      await expect(page.locator('#v-home .ptnight, #v-home .ptcar, #v-home .yrbx')).toHaveCount(0);
      // un seul modèle de boîte : même rayon et même marge intérieure partout
      for (const p of ['borderRadius', 'paddingLeft']) expect(await page.$$eval('#v-home .lh.pt .lbx', (a, p) => [...new Set(a.map(e => getComputedStyle(e)[p]))], p)).toHaveLength(1);
      // Aujourd'hui : les matchs des suivis, les clubs d'abord ; le compte est celui de tous les matchs des suivis, une seule fois
      const box = page.locator('#v-home .ptday');
      const rows = await box.locator('.mln').evaluateAll(a => a.map(b => { const g = findGame(b.dataset.id); return { f: isMine(g) || S.leagues.includes(g.lk), m: isMine(g) }; }));
      expect(rows.length).toBeGreaterThan(0); rows.forEach(x => expect(x.f, 'match d\'un suivi').toBe(true));
      const n = await page.evaluate(() => D.days[TODAY()].games.filter(g => isMine(g) || S.leagues.includes(g.lk)).reduce((o, g) => { o[g.state]++; return o; }, { in: 0, pre: 0, post: 0 }));
      const sub = [n.in && `${n.in} en direct`, n.pre && `${n.pre}${n.in ? '' : n.pre > 1 ? ' matchs' : ' match'} à venir`, n.post && `${n.post} terminé${n.post > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
      await expect(box.locator('.bxsub')).toHaveText([sub]);
      expect(await page.locator('#v-home').evaluate(e => (e.innerText.match(/\d+ matchs? de tes suivis|N en direct/g) || []).length)).toBe(0);
      // les règles de hfCheck n'ont rien eu à corriger sur ces données, et aucun match n'est montré deux fois
      expect(await page.evaluate(() => UI.hf.fixed)).toEqual([]);
      const g = await page.$$eval('#v-home .mln[data-id]', a => a.map(e => e.dataset.id)); expect(new Set(g).size).toBe(g.length);
      // aucun nom coupé, rien qui déborde, des liens assez hauts pour le doigt
      expect(await page.$$eval('#v-home .mln .nm', a => a.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.textContent))).toEqual([]);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await page.$$eval('#v-home .hfto, #v-home .hfmore, #v-home .hfseg button', a => a.filter(e => e.getBoundingClientRect().height < 32).map(e => e.textContent))).toEqual([]);
      // « Tous les matchs » mène à l'onglet Matchs
      await box.locator('.bxh [data-act="go"][data-v="games"]').click();
      await expect(page.locator('#v-games h1')).toHaveText('Matchs');
    });

    test('Actus : un onglet par club, rien que ce club ; le reste dans « Mercato & Brèves »', async ({ page }) => {
      await onlyCache(page); await boot(page, { ls: NEWS });
      await ready(page);
      const box = page.locator('#v-home .hfnews'), seg = box.locator('.hfseg button');
      await expect(box.locator('.bxh h2')).toHaveText('Actus');
      const tabs = await seg.allTextContents(); expect(tabs).toEqual(expect.arrayContaining(['Liverpool', 'Knicks', 'Real Madrid']));
      await expect(box.locator('.hfseg [aria-pressed="true"]')).toHaveCount(1);
      // Liverpool : le sujet repris par trois médias une seule fois, en Inter, et aucun article des autres clubs
      await seg.filter({ hasText: /^Liverpool$/ }).click();
      await expect(box.locator('.lhhero .tt')).toContainText('Salah'); await expect(box.locator('.lhhero .mt')).toContainText('et 2 autres médias');
      expect(await box.locator('.lhhero .tt').evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^Inter/);
      await expect(box.locator('[data-act="read"]')).toHaveCount(2); await expect(box).toContainText('Arne Slot');
      for (const [t, yes, no] of [['Knicks', /Knicks/, /Salah|Real Madrid|Slot/], ['Real Madrid', /Real Madrid/, /Salah|Knicks|Slot/]]) {
        await seg.filter({ hasText: new RegExp(`^${t}$`) }).click(); await expect(box.locator('.hfseg .on')).toHaveText(t);
        const L = await box.locator('[data-act="read"] .tt').allTextContents(); expect(L.length).toBeGreaterThan(0); L.forEach(x => { expect(x).toMatch(yes); expect(x).not.toMatch(no); });
        const a = await page.$$eval('#v-home [data-act="read"]', a => a.map(e => e.dataset.id)); expect(new Set(a).size).toBe(a.length);
      }
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
      // « Tout voir » d'un club ouvre sa page sur Actus
      await box.locator('[data-act="pt-club"]').click();
      await expect(page.locator('#page')).toHaveClass(/\bon\b/);
      await expect(page.locator('#page .tabs [data-k="news"]')).toHaveClass(/\bon\b/);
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

test('« Depuis ta dernière visite » : les résultats de tes clubs dans Aujourd’hui, hors du compte du jour ; en mode sans spoiler, « Révéler »', async ({ page }) => {
  await onlyCache(page); await boot(page, { store: NIGHT, ls: NEWS });
  await ready(page);
  const box = page.locator('#v-home .ptday'); await expect(box.locator('.hfh').last()).toHaveText('Depuis ta dernière visite');
  const ln = box.locator('.ptr .mln'); await expect(ln).toHaveCount(1);
  await expect(ln).toContainText('Pelicans'); await expect(ln).toContainText('Knicks'); await expect(ln).toContainText('Terminé');
  const id = await ln.getAttribute('data-id');
  const g = await page.evaluate(id => { const g = findGame(id); return [g.away.score, g.home.score]; }, id);
  await expect(ln.locator('.sc')).toHaveText(`${g[0]} – ${g[1]}`);
  await expect(page.locator(`#v-home .mln[data-id="${id}"]`)).toHaveCount(1);
  await expect(box.locator('.bxsub')).not.toContainText('terminé');
  await expect(box.locator('[data-act="reveal"]')).toHaveCount(0);
  // sans spoiler : score caché, « Révéler » le montre
  await page.evaluate(() => { S.spoiler.nyk = true; renderHome(); });
  await expect(ln.locator('.sc')).not.toContainText(g[1]);
  await box.locator('[data-act="reveal"]').click();
  await expect(ln.locator('.sc')).toHaveText(`${g[0]} – ${g[1]}`);
  await expect(box.locator('[data-act="reveal"]')).toHaveCount(0);
  // toucher la ligne ouvre le centre de match
  await ln.click();
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
});

test('sans match des suivis aujourd’hui : on le dit, puis les prochains matchs de tes clubs', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: NEWS });
  await ready(page);
  await page.evaluate(() => { const d = D.days[TODAY()]; d.games = d.games.filter(g => !isMine(g) && !S.leagues.includes(g.lk)); renderHome(); });
  const box = page.locator('#v-home .ptday');
  await expect(box.locator('.bxh h2')).toHaveText('Aujourd’hui'); await expect(box.locator('.bxsub')).toHaveText('Pas de match dans tes suivis');
  await expect(box.locator('.hfh', { hasText: /^Prochains? matchs?$/ })).toHaveCount(1);
  const r = await box.locator('.mln').evaluateAll(a => a.map(b => { const g = findGame(b.dataset.id); return { pre: g.state === 'pre' && g.date > now(), mine: isMine(g) }; }));
  expect(r.length).toBeGreaterThan(0);
  r.forEach(x => { expect(x.pre).toBe(true); expect(x.mine).toBe(true); });
});

test('le direct n’est compté qu’une fois, et un match à venir n’y entre jamais', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: NEWS }); await ready(page);
  const id = await page.evaluate(() => { const g = D.days[TODAY()].games.filter(g => S.leagues.includes(g.lk) && g.state === 'pre')[0]; Object.assign(g, { state: 'in', stName: 'STATUS_IN_PROGRESS', period: 2, clock: '5:10' }); g.home.score = '40'; g.away.score = '38'; renderHome(); return g.id; });
  const box = page.locator('#v-home .ptday'); await expect(box.locator('.bxsub')).toHaveText(/^1 en direct · \d+ à venir$/);
  expect(await page.evaluate(() => UI.hf.blocks[0].state)).toBe('live'); await expect(box.locator('.st.lv')).toHaveCount(1);
  await expect(box.locator(`.mln[data-id="${id}"] .st`)).toHaveClass(/lv/);
  expect(await page.locator('#v-home').evaluate(e => (e.innerText.match(/\d+ en direct/g) || []).length)).toBe(1);
  // la ligne en direct passe devant les autres de sa ligue
  expect(await page.evaluate(() => UI.hf.blocks[0].data.groups[0].games[0].state)).toBe('in');
});

test('les liens entre les blocs : d’un match au classement, du classement aux actus, sans changer de page', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: NEWS }); await ready(page);
  // de la NBA d'Aujourd'hui à son classement : le bon onglet, le bloc à l'écran
  await page.locator('#v-home .ptday .hfto[data-to="standings"][data-k="nba"]').click();
  await expect(page.locator('#v-home .pttab .lhseg .on')).toHaveText('NBA'); await expect(page.locator('#v-home .pttab')).toBeInViewport();
  await page.locator('#v-home .pttab .hfto[data-to="news"][data-k="nyk"]').click();
  await expect(page.locator('#v-home .hfnews .hfseg .on')).toHaveText('Knicks'); await expect(page.locator('#v-home .hfnews .bxh')).toBeInViewport();
  await page.locator('#v-home .hfnews .hfto[data-to="standings"]').click(); await expect(page.locator('#v-home .pttab')).toBeInViewport();
  expect(await page.evaluate(() => [UI.view, UI.comp])).toEqual(['home', 'all']);
  // un lien n'existe jamais vers un bloc absent
  await page.evaluate(() => { D.news = []; renderHome(); }); await expect(page.locator('#v-home .hfto[data-to="news"]')).toHaveCount(0);
});

test('un classement dont les totaux ne tombent pas juste ne garde que J et Pts', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: NEWS }); await ready(page);
  await page.evaluate(() => { UI.ptLg = 'pl'; renderHome(); });
  const hd = () => page.locator('#v-home .pttab .lhr.hd').first().evaluate(e => [...e.children].map(x => x.textContent.trim()).filter(Boolean));
  expect(await hd()).toEqual(expect.arrayContaining(['J', 'G', 'N', 'P'])); // vrai classement : victoires, nuls et défaites font les matchs joués, et les points
  expect(await page.evaluate(() => D.stand.pl.groups.every(g => g.entries.every(e => hfRow('pl', e).ok)))).toBe(true);
  await page.evaluate(() => { D.stand.pl.groups[0].entries[0].stats.find(s => s.name === 'wins').displayValue = '99'; renderHome(); });
  const h = await hd(); expect(h).toEqual(expect.arrayContaining(['J'])); for (const c of ['G', 'N', 'P']) expect(h).not.toContain(c);
  expect(await page.evaluate(() => UI.hf.fixed.join())).toContain('les totaux ne tombent pas juste'); await expect(page.locator('#v-home .pttab')).not.toContainText('99');
});

test('Scores indisponibles : ESPN muet, jamais de scores de démonstration, le reste de l’accueil tient', async ({ page }) => {
  await onlyCache(page); await boot(page, { ls: NEWS }); await ready(page);
  await page.evaluate(() => { D.days[TODAY()].demo = true; renderHome(); });
  const box = page.locator('#v-home .ptday'); await expect(box.locator('.hfmsg b')).toHaveText('Scores indisponibles'); await expect(box.locator('[data-act="off-retry"]')).toBeVisible();
  await expect(box.locator('.mln')).toHaveCount(0); await expect(page.locator('#v-home .hfnews')).toBeVisible();
});

test('pendant le chargement : des boîtes à la place des blocs, annoncées aux lecteurs d’écran', async ({ page }) => {
  await boot(page); await homeReady(page);
  await page.evaluate(() => { const d = D.days[TODAY()]; delete D.days[TODAY()]; renderHome(); D.days[TODAY()] = d; });
  const b = page.locator('#v-home .lbx[aria-busy="true"]'); await expect(b).toHaveCount(3); await expect(b.first().locator('h2')).toHaveText('Aujourd’hui'); await expect(b.first().locator('[role="status"]')).toHaveText('Chargement');
});

test('Vidéos : une grande vignette puis des lignes, des titres sans majuscules criées ; rien en mode sans spoiler', async ({ page }) => {
  await onlyCache(page); await VIDS(page); await boot(page, { ls: NEWS });
  await ready(page);
  const box = page.locator('#v-home .ptvid');
  await expect(box.locator('.bxh h2')).toHaveText('Vidéos');
  await expect(box.locator('.ptvh')).toHaveCount(1);
  expect(await box.locator('.ptvr').count()).toBeLessThanOrEqual(3);
  await expect(box).not.toContainText('stuffs the shot'); // la vidéo réservée aux États-Unis est écartée
  expect((await box.locator('.tt').allTextContents()).filter(t => t === t.toUpperCase())).toEqual([]);
  await box.locator('.ptvh').click();
  await expect(page.locator('#lhplay')).toHaveClass(/\bon\b/);
  await expect(page.locator('#lhplay video')).toHaveAttribute('src', /\.mp4$/);
  await page.locator('#lhplay [data-act="lh-vclose"]').click();
  await page.evaluate(() => { S.clubs.forEach(k => { S.spoiler[k] = true; }); renderHome(); });
  await expect(page.locator('#v-home .ptvid')).toHaveCount(0);
});

test('sans classement, pas de Classement ; sans actu de tes suivis, pas d’Actus', async ({ page }) => {
  await page.route(/\/standings(\?|$)/, r => r.abort()); await onlyCache(page);
  // une seule actu, sans rapport avec les suivis (un cache vide ferait passer l'app sur ses actus de démonstration)
  await boot(page, { ls: { 'sifflet.news': { ...NEWS['sifflet.news'], items: [it('z1', 'Roland-Garros : le tirage au sort du tableau est connu', 'L’Équipe', 2, { sport: 'tennis' })] } } });
  await ready(page);
  await expect(page.locator('#v-home .pttab')).toHaveCount(0);
  await expect(page.locator('#v-home .hfnews')).toHaveCount(0); await expect(page.locator('#v-home .hfto')).toHaveCount(0);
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
