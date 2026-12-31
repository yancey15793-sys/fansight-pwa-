import { test, expect, boot, homeReady, FAVS, meGo, STORE } from '../support/fixtures.js';

// « Je le regarde plus tard » (idée B de la liste du 29 décembre 2026) : un seul match, masqué partout jusqu'à « Révéler le score ».
// Données figées : Pelicans – Knicks (113–114, le 16 décembre 2026 au soir) et le match suivant, Wizards – Knicks (le 18).
const FIN = '401910126', NEXT = '401910135', T0 = Date.UTC(2026, 11, 17, 1, 0);
const KEPT = { [FIN]: { d: T0, at: T0 - 36e5, lk: 'nba', h: { i: '3', n: 'Pelicans', f: 'New Orleans Pelicans', b: 'NO', l: 'https://a.espncdn.com/i/teamlogos/nba/500/no.png' }, a: { i: '18', n: 'Knicks', f: 'New York Knicks', b: 'NY', l: 'https://a.espncdn.com/i/teamlogos/nba/500/ny.png' } } };
const start = async (page, x = {}, o = {}) => { await boot(page, { store: { onboarded: true, spo0: 1, fav: FAVS, lastVisit: Date.UTC(2026, 11, 16, 12), ...x }, ...o }); await homeReady(page); };
const kept = page => page.evaluate(() => Object.keys(S.later));
const box = page => page.locator('#v-home [data-g="tard"]');
// « 114 – 113 », dans un sens ou dans l'autre, ou le bilan des Knicks après ce match
const SCORE = /11[34]\s*[–-]\s*11[34]/;

test('avant le match : le bouton, ce qui va se passer, annuler, et ce que reçoit le Worker', async ({ page }) => {
  await start(page); await page.evaluate(async id => { await loadDay(ymd(dayOf(1))); openMatch(id); }, NEXT); const m = page.locator('#match');
  await m.locator('.rgb .btn').click(); await expect(m.locator('.rgb')).toHaveCount(0);
  await expect(m.locator('.rgc b')).toHaveText('Tu le regardes plus tard'); await expect(m.locator('.rgc span')).toHaveText('Dès le début du match, son score sera masqué dans toute l’app, alertes, actus et classement compris, jusqu’à ce que tu le révèles.');
  await expect(page.locator('#toast')).toHaveText('Score masqué jusqu’à ce que tu le révèles');
  expect(await page.evaluate(id => [S.later[id].lk, S.later[id].h.n, S.later[id].a.i, alPayload().w, JSON.parse(localStorage.getItem('sifflet.v1')).later[id].a.n], NEXT)).toEqual(['nba', 'Wizards', '18', [NEXT], 'Knicks']);
  // rien n'est masqué tant que le match n'a pas commencé : ni la page du club, ni le classement
  expect(await page.evaluate(() => [rgOpen().length, !!rgL('nba'), !!rgK('nyk')])).toEqual([0, false, false]);
  await m.locator('.rgc .btn').click(); await expect(m.locator('.rgb .btn')).toHaveText('Je le regarde plus tard'); expect(await kept(page)).toEqual([]); expect(await page.evaluate(() => alPayload().w)).toEqual([]);
});

test('pendant le match : le score se cache partout, sans bouton « Révéler » dans les listes', async ({ page }) => {
  await start(page); await page.evaluate(async id => { await loadDay(ymd(dayOf(1))); const g = findGame(id); Object.assign(g, { state: 'in', stName: 'STATUS_IN_PROGRESS', period: 3, clock: '4:12' }); g.home.score = '61'; g.away.score = '77'; openMatch(id); }, NEXT);
  const m = page.locator('#match'); await expect(m.locator('.score .big')).toHaveText('77-61'); await m.locator('[data-act="rg-on"]').click();
  await expect(m.locator('.score .big')).toHaveCount(0); await expect(m.locator('.score')).toContainText('Révéler le score'); await expect(m.locator('.rgc span')).toHaveText(/^Son score est masqué dans toute l’app/); await expect(m.locator('.rgc .btn')).toHaveCount(0);
  const rows = await page.evaluate(id => { const g = findGame(id), h = [mrow(g), crow(g), mline(g), mdRow(g), mpTile(g)].join('|'); return [/>\s*(61|77)\s*</.test(h), h.includes('data-act="reveal"'), h.includes('À REGARDER PLUS TARD'), masked(g), shOk(g)]; }, NEXT);
  expect(rows).toEqual([false, false, false, true, false]); // en direct : « EN DIRECT », sans le score
  await m.locator('.score [data-act="reveal"]').click(); await expect(m.locator('.score .big')).toHaveText('77-61'); expect(await kept(page)).toEqual([]); await expect(m.locator('[data-act="rg-on"]')).toBeVisible();
});

test('un match fini : « À voir, plus tard » dans Pour toi, et rien ailleurs ne donne le score', async ({ page }) => {
  await start(page, { later: KEPT }); await expect(box(page)).toBeVisible(); await expect(box(page).locator('.pfm')).toHaveCount(1); await expect(box(page)).toContainText('Score masqué'); await expect(box(page).locator('[data-act="reveal"]')).toHaveCount(0);
  await expect(page.locator('#v-home [data-g="nuit"]')).toHaveCount(0); // plus dans « Pendant ta nuit »
  await expect(page.locator('#v-home')).not.toContainText(SCORE);
  await page.evaluate(() => { UI.comp = 'nba'; renderHome(); }); const t = page.locator('#v-home .lbx', { has: page.locator('h2', { hasText: /^Classement$/ }) });
  await expect(t.locator('.lhempty b')).toHaveText('Classement masqué'); await expect(t.locator('.lhr')).toHaveCount(0);
  await page.evaluate(() => { go('games'); changeDay(-1); }); await expect(page.locator('#v-games')).toContainText('À REGARDER PLUS TARD'); await expect(page.locator('#v-games')).toContainText('Score masqué'); await expect(page.locator('#v-games')).not.toContainText(SCORE);
  await expect(page.locator('#v-games .mrow', { hasText: 'Pelicans' }).locator('[data-act="reveal"]')).toHaveCount(0);
});

test('les pages : club, ligue et match suivant attendent aussi, puis tout revient en révélant', async ({ page }) => {
  // le résumé du match suivant n'est pas dans les données figées
  await page.route(new RegExp('summary\\?event=' + NEXT), r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: { header: {}, gameInfo: { venue: { id: '1830', fullName: 'Capital One Arena', address: { city: 'Washington', state: 'DC' } } }, boxscore: {} } }));
  await start(page, { later: KEPT }); const p = page.locator('#page');
  await page.evaluate(() => openTeam('nba', '18', { name: 'New York Knicks' })); await expect(p.locator('h2', { hasText: 'Chiffres masqués' })).toBeVisible({ timeout: 15000 });
  await expect(p.locator('.pghd')).not.toContainText('au classement'); await expect(p).toContainText('Tu regardes Knicks – Pelicans plus tard.'); await expect(p).not.toContainText(SCORE);
  for (const k of ['table', 'stats', 'sea']) { await page.evaluate(k => { pgTop().tab = k; renderPage(); }, k); await expect(p.locator('h2')).toHaveText(['Chiffres masqués']); }
  await page.evaluate(() => { pgTop().tab = 'matchs'; renderPage(); }); await expect(p.locator('.tmc').first()).toBeVisible({ timeout: 15000 }); await expect(p).not.toContainText(SCORE);
  await page.evaluate(() => openLeague('nba', 'table')); await expect(p.locator('.lhempty b')).toHaveText('Classement masqué'); await expect(p.locator('.svr, .lhr')).toHaveCount(0);
  // le match suivant des Knicks : la forme et les bilans diraient le résultat
  await page.evaluate(async id => { await loadDay(ymd(dayOf(1))); openMatch(id); }, NEXT); const m = page.locator('#match'); await expect(m.locator('h2', { hasText: 'Chiffres masqués' })).toBeVisible({ timeout: 15000 });
  await expect(m.locator('.score .nms small')).toHaveCount(1); await expect(m.locator('.score .nms')).toContainText('9-18'); // le bilan des Wizards seulement
  await m.locator('[data-act="match"]').click(); await expect(m.locator('.score')).toContainText('Pelicans'); await expect(m.locator('.rgc')).toBeVisible();
  await page.evaluate(() => { UI.mtab = 'table'; renderMatch(); }); await expect(m.locator('.lhempty b')).toHaveText('Classement masqué'); await page.evaluate(() => { UI.mtab = 'res'; renderMatch(); });
  await m.locator('.score [data-act="reveal"]').click(); await expect(m.locator('.score .big')).toHaveText('114-113'); await expect(m.locator('.rgc, .rgb')).toHaveCount(0); expect(await kept(page)).toEqual([]);
  await page.evaluate(() => { UI.mtab = 'table'; renderMatch(); }); await expect(m).not.toContainText('Classement masqué'); await expect(p.locator('.lhempty')).toHaveCount(0);
  // c'est gardé : après un rechargement, le score reste visible
  await page.reload(); await homeReady(page); expect(await kept(page)).toEqual([]); await expect(box(page)).toHaveCount(0);
});

test('le classement se révèle seul, sans révéler le match', async ({ page }) => {
  await start(page, { later: KEPT }); await page.evaluate(() => openLeague('nba', 'table')); const p = page.locator('#page'); await expect(p.locator('.lhempty')).toHaveCount(1); await expect(p.locator('.lhdp')).toHaveCount(0); // une seule boîte masquée
  await p.locator('[data-act="rg-std"]').click(); await expect(p.locator('.lhdp h2')).toHaveText(['La course', 'Si ça s’arrêtait ce soir']);
  await expect(p.locator('.lhempty')).toHaveCount(0); await expect(p).toContainText('Knicks'); expect(await page.evaluate(id => [Object.keys(S.later), masked(findGame(id))], FIN)).toEqual([[FIN], true]);
});

test('les actus des deux équipes parues depuis le début du match attendent', async ({ page }) => {
  const at = Date.UTC(2026, 11, 17, 20), n = (id, title, date, x = {}) => ({ id, title, desc: '', src: 'Basket USA', date, link: 'https://exemple.fr/' + id, sport: 'basketball', lang: 'FR', ...x });
  await start(page, { later: KEPT }, { ls: { 'sifflet.news': { at: Date.UTC(2026, 11, 17, 22), src: {}, items: [n('a1', 'Les Knicks gagnent d’un point à La Nouvelle-Orléans', at), n('a2', 'Knicks : le point sur les blessés avant le match', T0 - 5 * 36e5), n('a3', 'Les Lakers préparent leur voyage', at)] } } });
  const ids = () => page.evaluate(() => [newsFor('club', 'nyk').map(x => x.id).filter(x => /^a\d$/.test(x)), newsFor('league', 'nba').some(x => x.id === 'a1'), pfPool().some(x => x.id === 'a1'), pfPool().some(x => x.id === 'a3')]);
  expect(await ids()).toEqual([['a2'], false, false, true]);
  await page.evaluate(() => { UI.pf = { kind: 'club', k: 'nyk' }; UI.newsTab = 'rc'; go('news'); }); const v = page.locator('#v-news'); await expect(v.locator('.lhempty b')).toHaveText('Actus masquées'); await expect(v).not.toContainText('gagnent d’un point');
  await v.locator('[data-act="rg-nw"]').click(); await expect(v.locator('.lhempty')).toHaveCount(0); await expect(v).toContainText('gagnent d’un point'); expect((await ids())[0]).toEqual(['a1', 'a2']); expect(await kept(page)).toEqual([FIN]);
});

test('un match dont le jour n’est plus chargé : sa ligne d’abord, puis relu chez ESPN', async ({ page }) => {
  // horloge : trois jours plus tard, le jour du match n'est plus dans l'app
  await page.clock.setFixedTime(new Date('2026-12-20T22:18:00Z')); await start(page, { fav: ['L:pl'], later: KEPT }); await expect(box(page).locator('.pfm')).toHaveCount(1);
  await expect(box(page).locator('.nm')).toHaveText(['Knicks', 'Pelicans']); await expect.poll(() => page.evaluate(id => { const g = findGame(id); return g && g.home.score; }, FIN)).toBe('113'); await expect(box(page)).not.toContainText(SCORE);
  await box(page).locator('.pfm').click(); await expect(page.locator('#match .score')).toContainText('Révéler le score'); await expect(page.locator('#match .rgc')).toBeVisible();
});

test('Mon espace : la liste, et retirer un match', async ({ page }) => {
  await start(page, { later: KEPT }); await page.click('#nav [data-act="go"][data-v="me"]'); await expect(page.locator('#v-me .mer[data-k="spo"] small')).toHaveText('1 masqué'); await meGo(page, 'spo'); const v = page.locator('#v-me');
  await expect(v.locator('.rgn b')).toHaveText('Knicks – Pelicans'); await expect(v.locator('.rgn small')).toHaveText('Hier · NBA'); await v.locator('[data-act="rg-off"]').click(); await expect(v.locator('.rgn')).toHaveCount(0); await expect(v).not.toContainText('À regarder plus tard'); expect(await kept(page)).toEqual([]);
});

test('« Le match en une minute » : à la fin du film, le match est vu', async ({ page }) => {
  await start(page, { later: KEPT }); const r = await page.evaluate(id => { const g = findGame(id); const a = masked(g); mnEnd(g, { D: 1 }); return [a, masked(g), Object.keys(S.later)]; }, FIN).catch(e => String(e)); expect(r).toEqual([true, false, []]);
});

test('un stockage abîmé est écarté, un match de plus de 30 jours est oublié', async ({ page }) => {
  await start(page, { later: { x: 1, 12: { d: 'hier', lk: 'nba' }, 13: { d: T0, lk: 'nba', h: { i: 3 }, a: {} }, 14: Object.assign({}, KEPT[FIN], { d: Date.UTC(2026, 10, 10) }), 15: Object.assign({}, KEPT[FIN], { lk: 'ligue-inconnue' }), [FIN]: KEPT[FIN] } });
  expect(await page.evaluate(() => rgAll().map(e => e.id))).toEqual([FIN]); await page.evaluate(k => { RESETTING = true; localStorage.setItem(k, JSON.stringify(Object.assign(JSON.parse(localStorage.getItem(k)), { later: 'non' }))); }, STORE); await page.reload(); await homeReady(page); expect(await kept(page)).toEqual([]);
});

for (const [w, h] of [[320, 640], [390, 844], [1024, 900]]) test(`rien ne dépasse à ${w} px`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await start(page, { later: KEPT }); await expect(box(page)).toBeVisible();
  const over = s => page.evaluate(s => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll(s)].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }).length], s);
  expect(await over('#v-home .pff *')).toEqual([true, 0]); await page.evaluate(id => openMatch(id), FIN); await expect(page.locator('#match .rgc')).toBeVisible(); await expect.poll(() => over('#match .score *')).toEqual([true, 0]);
});

/* ---------- le mode sans spoiler d'un club ou d'une ligue cache aussi ce qui trahirait ses matchs (31 décembre 2026) ----------
   Même match figé : Pelicans – Knicks, joué la veille au soir. */
const SPO = { spoiler: { nyk: true } }, WHY = 'Mode sans spoiler : Knicks – Pelicans est masqué';
const NEWS = () => { const at = Date.UTC(2026, 11, 17, 20), n = (id, title, date) => ({ id, title, desc: '', src: 'Basket USA', date, link: 'https://exemple.fr/' + id, sport: 'basketball', lang: 'FR' });
  return { 'sifflet.news': { at: Date.UTC(2026, 11, 17, 22), src: {}, items: [n('a1', 'Les Knicks gagnent d’un point à La Nouvelle-Orléans', at), n('a2', 'Knicks : le point sur les blessés avant le match', T0 - 5 * 36e5), n('a3', 'Les Lakers préparent leur voyage', at)] } }; };

test('sans spoiler : classement, bilans et chiffres attendent, le résultat garde sa ligne et son « Révéler »', async ({ page }) => {
  await start(page, SPO); const home = page.locator('#v-home'), p = page.locator('#page'), m = page.locator('#match');
  await expect.poll(() => page.evaluate(() => rgOpen().map(e => [e.id, e.sp]))).toEqual([[FIN, 1]]);
  // le match reste dans « Pendant ta nuit », pas dans « À regarder », réservé aux matchs gardés un par un
  const nuit = home.locator('[data-g="nuit"]'); await expect(home.locator('[data-g="tard"]')).toHaveCount(0); await expect(nuit.locator('.pfm')).toHaveCount(1); await expect(nuit.locator('.pft b')).toHaveCount(0); await expect(nuit.locator('[data-act="reveal"]')).toHaveCount(1); await expect(home).not.toContainText(SCORE);
  await page.evaluate(() => openLeague('nba', 'table')); await expect(p.locator('.lhempty b')).toHaveText('Classement masqué'); await expect(p.locator('.lhempty span')).toHaveText(WHY + ', et ce classement peut déjà en donner le résultat.');
  await page.evaluate(() => openTeam('nba', '18', { name: 'New York Knicks' })); await expect(p.locator('h2', { hasText: 'Chiffres masqués' })).toBeVisible({ timeout: 15000 }); await expect(p).toContainText(WHY + '.'); await expect(p.locator('.pghd')).not.toContainText('au classement');
  // Matchs garde ses boîtes : le calendrier sans les rangs, les séries avec leur propre « Révéler »
  await page.evaluate(() => { pgTop().tab = 'matchs'; renderPage(); }); await expect(p.locator('section[aria-labelledby="avb"] .avr').first()).toBeVisible({ timeout: 15000 }); await expect(p.locator('.avr .r b')).toHaveCount(0); await expect(p).not.toContainText(SCORE);
  // Stats et Saisons : les chiffres de la saison en cours attendent, les analyses gardent leur propre « Révéler », les saisons passées restent
  await page.evaluate(() => { pgTop().tab = 'stats'; renderPage(); }); await expect(p.locator('h2', { hasText: 'Chiffres masqués' })).toBeVisible(); await expect(p.locator('section[aria-labelledby="six"]')).toHaveCount(0); await expect(p.locator('section[aria-labelledby="msb"] .lhempty b')).toHaveText('Résultats masqués', { timeout: 15000 });
  await page.evaluate(() => { pgTop().tab = 'sea'; renderPage(); }); const y = p.locator('section[aria-labelledby="ssl"] .ssr'); await expect(y.first()).toContainText('En cours'); await expect(y.first().locator('b')).toHaveText('Classement masqué'); await expect(y.first().locator('small')).toHaveText(''); await expect(y.nth(1).locator('b')).toHaveText(/^\d+(er|e)/, { timeout: 15000 });
  // la page du match : ni score ni bilan ; « Révéler » ramène tout
  await page.evaluate(id => openMatch(id), FIN); await expect(m.locator('.score .nms small')).toHaveCount(0); await m.locator('.score [data-act="reveal"]').click(); await expect(m.locator('.score .big')).toHaveText('114-113'); await expect(m.locator('.score .nms small')).toHaveCount(2);
  expect(await page.evaluate(() => [rgOpen().length, !!rgL('nba'), !!rgK('nyk')])).toEqual([0, false, false]);
});

test('sans spoiler : un score révélé le reste après un rechargement, et n’entre pas dans la sauvegarde', async ({ page }) => {
  await start(page, { ...SPO, vus: { x: 1, 12: 'hier', 13: Date.UTC(2026, 11, 1), [NEXT]: Date.UTC(2026, 11, 17, 12) } }); expect(await page.evaluate(() => Object.keys(S.vus))).toEqual([NEXT]); // abîmé ou plus vieux que quatre jours : écarté
  const nuit = page.locator('#v-home [data-g="nuit"]'); await expect(nuit.locator('.pfm')).toHaveCount(1); await nuit.locator('[data-act="reveal"]').click(); await expect(nuit.locator('.pft b')).toHaveText(['114', '113']);
  await page.reload(); await homeReady(page); await page.evaluate(() => { go('games'); changeDay(-1); }); await expect(page.locator('#v-games .mrow', { hasText: 'Pelicans' }).first()).toContainText('114'); expect(await page.evaluate(id => [masked(findGame(id)), SV_SKIP.includes('vus')], FIN)).toEqual([false, true]);
  // « Je le regarde plus tard » le masque de nouveau
  expect(await page.evaluate(id => { const g = findGame(id); rgSet(g, true); return [masked(g), id in S.vus]; }, FIN)).toEqual([true, false]);
});

test('sans spoiler : Pour toi et Actus disent combien d’actus attendent, « Révéler » les ramène', async ({ page }) => {
  await start(page, SPO, { ls: NEWS() }); const one = /^(1 actu masquée : son titre peut|\d+ actus masquées : leurs titres peuvent) donner un score$/;
  const ln = page.locator('#v-home section[aria-labelledby="ptn"] .rgln'); await expect(ln.locator('span')).toHaveText(one); await expect(page.locator('#v-home')).not.toContainText('gagnent d’un point');
  await page.evaluate(() => go('news')); const v = page.locator('#v-news'); await expect(v.locator('.rgln span')).toHaveText(one); await expect(v).not.toContainText('gagnent d’un point');
  const b = await v.locator('.rgln .btn').evaluate(e => { const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after'); return r.height - parseFloat(a.top) - parseFloat(a.bottom); }); expect(b).toBeGreaterThanOrEqual(44);
  await v.locator('.rgln .btn').click(); await expect(v.locator('.rgln')).toHaveCount(0); await expect(v).toContainText('gagnent d’un point');
  expect(await page.evaluate(id => masked(findGame(id)), FIN)).toBe(true); // le score, lui, reste masqué
});

test('sans spoiler, une ligue entière : le nombre de matchs, ses affiches et ses vidéos attendent ; deux jours au plus', async ({ page }) => {
  await start(page, { spoiler: { nba: true } }); await expect.poll(() => page.evaluate(() => rgOpen().length)).toBeGreaterThan(1);
  const n = await page.evaluate(() => rgOpen().filter(e => e.lk === 'nba').length); await page.evaluate(() => openLeague('nba', 'table')); await expect(page.locator('#page .lhempty span')).toHaveText(`Mode sans spoiler : ${n} matchs masqués en NBA, et ce classement peut déjà en donner le résultat.`);
  // une vidéo d'un match masqué ne se montre pas : son titre raconte souvent la fin
  const vid = () => page.evaluate(id => { const sea = D.sea.nba, lhd = { ...LHD.nba }; LHD.nba = Object.assign(LHD.nba || {}, { vids: [{ id: '1', h: 'Knicks hold on to win', gid: id, src: 'https://media.video-cdn.espn.com/a.mp4', th: '', t: 1, dur: 30 }] }); D.sea.nba = { got: { a: [findGame(id)] } }; const r = lhVideo('nba').includes('Knicks hold on'); D.sea.nba = sea; LHD.nba = lhd; return r; }, FIN);
  expect(await vid()).toBe(false); await page.evaluate(() => { S.spoiler = {}; }); expect(await vid()).toBe(true);
  // au-delà de deux jours, le classement et les actus reviennent ; le score reste masqué
  expect(await page.evaluate(id => { S.spoiler = { nyk: true }; const a = rgOpen().length; RGO = null; Object.values(D.days).flatMap(d => d.games).concat(Object.values(D.extra)).filter(g => g.id === id).forEach(g => { g.date = now() - 2 * DAY - 1; }); return [a, rgOpen().length, masked(findGame(id))]; }, FIN)).toEqual([1, 0, true]);
});
