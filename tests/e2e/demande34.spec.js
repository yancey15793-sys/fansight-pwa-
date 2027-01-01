import { test, expect, boot, clubTab } from '../support/fixtures.js';

/* Demande n° 34, partie 1 : classement par conférence, ligue et division dans les ligues américaines ;
   retour arrière qui ramène là où on s'était arrêté ; images des « Dernières actus » de l'Aperçu. */

const openLeagueTable = async (page, lk) => {
  await boot(page);
  await page.evaluate(lk => openLeague(lk, 'table'), lk);
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page .strow').first()).toBeVisible({ timeout: 15000 });
};
const eyebrows = page => page.locator('#page .pgsec.eyebrow').allTextContents();

test('NBA : Conférence, Ligue et Division, chacun avec ses groupes', async ({ page }) => {
  await openLeagueTable(page, 'nba');
  const seg = page.locator('#page .stlv button');
  await expect(seg).toHaveText(['Conférence', 'Ligue', 'Division']);
  await expect(seg.first()).toHaveClass(/\bon\b/);
  expect(await eyebrows(page)).toEqual(['Conférence Est', 'Conférence Ouest']);
  // toute la ligue : un seul tableau de 30, numéroté de 1 à 30 et rangé par bilan
  await seg.nth(1).click();
  await expect(page.locator('#page .strow')).toHaveCount(30, { timeout: 15000 });
  expect(await eyebrows(page)).toEqual([]);
  const rk = await page.locator('#page .strow > span:first-child').allTextContents();
  expect(rk).toEqual(Array.from({ length: 30 }, (_, i) => String(i + 1)));
  const pct = (await page.locator('#page .strow').evaluateAll(a => a.map(b => parseFloat(b.children[4].textContent))));
  expect(pct).toEqual([...pct].sort((x, y) => y - x));
  // par division : six groupes de cinq, aux noms en français
  await seg.nth(2).click();
  await expect(page.locator('#page .strow')).toHaveCount(30, { timeout: 15000 });
  expect(await eyebrows(page)).toEqual(['Division Atlantique', 'Division Centrale', 'Division Sud-Est', 'Division Nord-Ouest', 'Division Pacifique', 'Division Sud-Ouest']);
  expect(await page.locator('#page .strow > span:first-child').allTextContents()).toEqual(Array(6).fill(['1', '2', '3', '4', '5']).flat());
  // le choix reste sur la page d'un onglet à l'autre
  await page.locator('#page nav.tabs [data-k="news"]').click();
  await page.locator('#page nav.tabs [data-k="table"]').click();
  await expect(page.locator('#page .stlv button').nth(2)).toHaveClass(/\bon\b/);
  // la page d'un club a le même segment
  const id = await page.locator('#page .strow').first().getAttribute('data-id');
  await page.locator('#page .strow').first().click();
  await page.locator('#page nav.tabs [data-k="table"]').click();
  await expect(page.locator('#page .stlv button')).toHaveText(['Conférence', 'Ligue', 'Division']);
  await expect(page.locator(`#page .strow.me[data-id="${id}"]`)).toHaveCount(1);
});

test('NHL : divisions ; football : pas de segment', async ({ page }) => {
  await openLeagueTable(page, 'nhl');
  await page.locator('#page .stlv button', { hasText: 'Division' }).click();
  await expect(page.locator('#page .strow')).toHaveCount(32, { timeout: 15000 });
  expect(await eyebrows(page)).toEqual(['Division Atlantique', 'Division Métropolitaine', 'Division Centrale', 'Division Pacifique']);
  await page.locator('#page [data-act="pg-back"]').click();
  await page.evaluate(() => openLeague('pl', 'table'));
  await expect(page.locator('#page .strow').first()).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#page .stlv')).toHaveCount(0);
});

test('retour arrière : la page précédente, son onglet et sa position ; chaque vue garde la sienne', async ({ page }) => {
  await openLeagueTable(page, 'nba');
  const pg = page.locator('#page');
  await pg.evaluate(e => { e.scrollTop = 900; });
  const y = await pg.evaluate(e => e.scrollTop); expect(y).toBeGreaterThan(400);
  await page.evaluate(() => $$('#page .strow')[20].click()); // sans faire défiler jusqu'à la ligne
  await expect.poll(() => pg.evaluate(e => e.scrollTop)).toBe(0);
  await page.locator('#page [data-act="pg-back"]').click();
  await expect(page.locator('#page nav.tabs [data-k="table"]')).toHaveClass(/\bon\b/);
  expect(await pg.evaluate(e => e.scrollTop)).toBe(y);
  await expect(pg).toHaveClass(/\bcmp\b/);
  // d'un onglet à l'autre, chacun retrouve sa position
  await page.locator('#page nav.tabs [data-k="news"]').click();
  // demande n° 61 : un onglet pas encore vu s'ouvre sous la barre des onglets collée, plus tout en haut
  const ny = await pg.evaluate(e => e.scrollTop); expect(ny).toBeGreaterThan(0); expect(ny).toBeLessThan(y);
  await page.locator('#page nav.tabs [data-k="table"]').click();
  expect(await pg.evaluate(e => e.scrollTop)).toBe(y);
  await page.locator('#page [data-act="pg-back"]').click();
  await expect(pg).not.toHaveClass(/\bon\b/);
  // la barre du bas : Matchs, puis l'accueil, qui revient où il était
  await page.evaluate(() => window.scrollTo(0, 700));
  const hy = await page.evaluate(() => window.scrollY); expect(hy).toBeGreaterThan(300);
  await page.evaluate(() => go('games'));
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.evaluate(() => go('home'));
  expect(await page.evaluate(() => window.scrollY)).toBe(hy);
});

test('Aperçu du club : les Dernières actus portent l’image de l’article', async ({ page }) => {
  const T0 = Date.parse('2026-12-17T22:18:00Z');
  const n = (id, title, hAgo, img) => ({ id, title, link: 'https://www.lequipe.fr/' + id, date: T0 - hAgo * 3600e3, desc: title, img, src: 'L’Équipe', sid: 'x-eq', sport: 'soccer', lgKey: null, teamKey: null });
  const ls = { 'sifflet.news': { at: T0 - 600e3, src: {}, items: [n('a1', 'Liverpool : Arne Slot prépare la réception d’Arsenal', 1, 'https://a.espncdn.com/photo/2026/1217/a1.jpg'), n('a2', 'Liverpool : Mohamed Salah encore décisif', 3, 'https://a.espncdn.com/photo/2026/1217/a2.jpg')] } };
  await page.route(u => /[?&]url=|\/news(\?|$)|\.rss|\/feed|\/rss/.test(u.href), r => r.abort());
  await boot(page, { ls });
  await page.evaluate(() => openTeam('pl', '364'));
  const box = page.locator('#page section[aria-labelledby="tnw"]');
  await expect(box.locator('h2')).toHaveText('Dernières actus', { timeout: 15000 });
  // « À lire » : la première avec sa photo, les suivantes en titres
  const rows = box.locator('[data-act="read"]');
  await expect(rows).toHaveCount(2);
  await expect(rows.first().locator('img')).toHaveAttribute('src', /espncdn\.com\/photo/);
  await box.getByRole('button', { name: 'Toutes ses actus' }).click(); await expect(page.locator('#page nav.tabs [data-k="news"]')).toHaveAttribute('aria-pressed', 'true');
});

/* Partie 2 : zones de qualification, joueurs clés de la saison, dernière composition, palmarès (Wikidata) */

test('zones de qualification en couleurs : notes ESPN en football, rang de playoffs en NBA, légende', async ({ page }) => {
  await openLeagueTable(page, 'pl');
  const zk = page.locator('#page .strow.zk');
  expect(await zk.count()).toBeGreaterThan(3);
  const cls = await zk.evaluateAll(a => a.map(e => [...e.classList].find(c => c.startsWith('zc-'))));
  expect(cls).toContain('zc-cl'); expect(cls).toContain('zc-rel');
  // une couleur distincte par zone, lue sur la barre de la ligne
  const col = z => page.locator(`#page .strow.${z}`).first().evaluate(e => getComputedStyle(e).getPropertyValue('--zc').trim());
  // (lu par expect.poll : la page peut se redessiner pendant la lecture, et une ligne détachée n'a plus de style)
  await expect.poll(() => col('zc-cl')).toBe('#3fbf7f'); await expect.poll(() => col('zc-rel')).toBe('#e9605f');
  // la barre est bien dessinée devant le rang
  await expect.poll(() => page.locator('#page .strow.zc-cl > span:first-child').first().evaluate(e => getComputedStyle(e, '::before').width)).toBe('3px');
  await expect(page.locator('#page .lhleg span').first()).toHaveText('Ligue des champions');
  await expect(page.locator('#page .lhleg span', { hasText: 'Relégation' })).toHaveCount(1);
  await expect(page.locator('#page .zlnote')).toHaveText('D’après le classement actuel');
  // NBA : 1 à 6 en playoffs, 7 à 10 en play-in, par conférence ; rien dans les vues Ligue et Division
  await page.locator('#page [data-act="pg-back"]').click();
  await page.evaluate(() => openLeague('nba', 'table'));
  await expect(page.locator('#page .strow').first()).toBeVisible({ timeout: 15000 });
  const z = await page.locator('#page .strow').evaluateAll(a => a.map(e => [e.firstElementChild.textContent, ([...e.classList].find(c => c.startsWith('zc-')) || '')]));
  for (const [rk, c] of z) expect(c).toBe(+rk <= 6 ? 'zc-cl' : +rk <= 10 ? 'zc-el' : '');
  await expect(page.locator('#page .lhleg span')).toHaveText(['Playoffs', 'Play-in']);
  await page.locator('#page .stlv button', { hasText: 'Ligue' }).click();
  await expect(page.locator('#page .strow')).toHaveCount(30, { timeout: 15000 });
  await expect(page.locator('#page .strow.zk, #page .lhleg')).toHaveCount(0);
});

// un résumé ESPN construit sur Liverpool : les meilleurs de la saison (avant-match) et le onze du dernier match
const ath = (id, displayName, lastName, pos, jersey) => ({ id, displayName, lastName, shortName: displayName, jersey, position: { abbreviation: pos } });
const XI = [['1', 'Alisson Becker', 'Becker', 'G'], ['2', 'Milos Kerkez', 'Kerkez', 'LB'], ['3', 'Virgil van Dijk', 'van Dijk', 'CD-L'], ['4', 'Ibrahima Konaté', 'Konaté', 'CD-R'], ['5', 'Jeremie Frimpong', 'Frimpong', 'RB'],
  ['6', 'Ryan Gravenberch', 'Gravenberch', 'CM-L'], ['7', 'Alexis Mac Allister', 'Mac Allister', 'DM'], ['8', 'Dominik Szoboszlai', 'Szoboszlai', 'CM-R'], ['9', 'Cody Gakpo', 'Gakpo', 'LW'], ['10', 'Alexander Isak', 'Isak', 'F'], ['11', 'Mohamed Salah', 'Salah', 'RW']];
const LIVSUM = { leaders: [{ team: { id: '364', abbreviation: 'LIV' }, leaders: [
  { name: 'goalsLeaders', leaders: [{ displayValue: 'Matches: 15, Goals: 7', athlete: ath('10', 'Alexander Isak', 'Isak', 'F', '9') }] },
  { name: 'assistsLeaders', leaders: [{ displayValue: 'Matches: 16, Assists: 6', athlete: ath('12', 'Florian Wirtz', 'Wirtz', 'M', '7') }] },
  { name: 'saves', leaders: [{ displayValue: '47', athlete: ath('1', 'Alisson Becker', 'Becker', 'G', '1') }] }] }],
  rosters: [{ team: { id: '364' }, formation: '4-3-3', roster: XI.map(([id, n, l, p], i) => ({ starter: true, formationPlace: String(i + 1), position: { abbreviation: p }, athlete: ath(id, n, l, p, id),
    stats: [{ name: 'totalGoals', value: id === '11' ? 2 : 0 }, { name: 'goalAssists', value: id === '9' ? 1 : 0 }] })) }] };
// Wikidata servi par le test : la recherche, les fiches (victoires du club, saisons, finale, compétitions) et le service SPARQL
const tm = y => ({ mainsnak: { datavalue: { value: { time: `+${y}-05-20T00:00:00Z` } } } });
const it = q => ({ mainsnak: { datavalue: { value: { id: q } } } });
const WDE = {
  Q1130849: { claims: { P2522: [it('Q501'), it('Q502'), it('Q18756'), { rank: 'deprecated', ...it('Q509') }] } },
  Q501: { claims: { P3450: [it('Q9448')], P580: [tm(2019)], P582: [tm(2020)] } }, // saison 2019-2020 de Premier League
  Q502: { claims: { P361: [it('Q503')], P585: [tm(2019)] } }, // finale 2019 de la Ligue des champions, partie de sa saison
  Q503: { claims: { P3450: [it('Q18756')], P580: [tm(2018)], P582: [tm(2019)] } },
  Q18756: { labels: { fr: { value: 'Ligue des champions de l’UEFA' }, en: { value: 'UEFA Champions League' } }, claims: {} },
  Q9448: { labels: { fr: { value: 'Premier League' } } }, Q213: { labels: { en: { value: 'EFL Cup' } } } };
const WD = (page, { sparql = true, calls = [] } = {}) => page.route(/wikidata\.org/, r => { const u = new URL(r.request().url()); const a = u.searchParams.get('action');
  if (u.hostname === 'query.wikidata.org') { calls.push('sparql'); if (!sparql) return r.fulfill({ status: 500, body: '' });
    // début et fin de chaque saison (b1, e1), comme la requête les rend
    const b = (s, c, y0, y1) => ({ s: { value: 'http://www.wikidata.org/entity/' + s }, c: { value: 'http://www.wikidata.org/entity/' + c }, b1: { value: String(y0) }, e1: { value: String(y1) } });
    return r.fulfill({ json: { results: { bindings: [b('Q501', 'Q9448', 2019, 2020), b('Q504', 'Q18756', 2004, 2005), b('Q505', 'Q213', 2023, 2024)] } } }); }
  calls.push(a);
  if (a === 'wbsearchentities') return r.fulfill({ json: { search: [{ id: 'Q24826', description: 'city in Merseyside, England' }, { id: 'Q1130849', description: 'association football club in Liverpool, England' }] } });
  const ids = (u.searchParams.get('ids') || '').split('|'); const entities = {}; ids.forEach(q => { entities[q] = WDE[q] || { claims: {} }; });
  return r.fulfill({ json: { entities } }); });

for (const width of [320, 390]) test(`Aperçu du club à ${width} px : joueurs clés, dernier onze sur le terrain, palmarès`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await page.route(/\/summary\?event=/, r => r.fulfill({ json: LIVSUM })); await WD(page);
  await boot(page);
  await page.evaluate(() => openTeam('pl', '364'));
  const box = t => page.locator('#page .lbx', { has: page.locator('.bxh h2', { hasText: t }) });
  await expect(box('Joueurs clés')).toHaveCount(1, { timeout: 15000 });
  // l'ordre depuis l'audit du 29 décembre 2026 : quand joue-t-il, où en est-il, quoi de neuf, puis les analyses en une ligne chacune (« À savoir ») ; le Palmarès a son onglet depuis la demande n° 70
  await expect(page.locator('#page .knbx .skel')).toHaveCount(0, { timeout: 15000 });
  const T = await page.locator('#page .lbx h2').allTextContents();
  expect(T.filter(t => t !== 'Dernières actus')).toEqual(['Prochain match', 'Forme', 'Sa semaine', 'Classement', 'À savoir', 'Joueurs clés', 'Pour aller plus loin']);
  await expect(page.locator('#page .tabs [data-k="palm"]')).toHaveText('Palmarès', { timeout: 15000 });
  expect(T).not.toContain('Palmarès');
  const kp = box('Joueurs clés');
  // un joueur, une ligne ou une carte, avec ce qu'il fait de mieux ; la source dessous
  const ks = (await kp.innerText()).replace(/\s+/g, ' '); expect(ks).toContain('7 Alexander Isak buts en 15 matchs · n° 9 · Attaquant'); expect(ks).toContain('6 Florian Wirtz passes décisives en 16 matchs · n° 7 · Milieu'); expect(ks).toContain('47 Alisson Becker arrêts · n° 1 · Gardien'); await expect(kp.locator('.bxs')).toHaveText('Saison en cours, toutes compétitions ESPN confondues, d’après ESPN');
  // rien ne déborde, aucun nom coupé, dans chacun des trois onglets
  const cut = () => page.evaluate(() => ({ o: $('#page').scrollWidth - $('#page').clientWidth, c: $$('#page .xin, #page .tkt b, #page .pmr b').filter(e => e.scrollWidth > e.clientWidth + 1).length }));
  expect(await cut()).toEqual({ o: 0, c: 0 });
  // le onze, en tête de l'Effectif : la formation, trois lignes et le gardien en bas, attaquants en haut, de gauche à droite
  await clubTab(page, 'squad'); const xi = box('Dernier onze'); await expect(xi).toHaveCount(1, { timeout: 15000 });
  expect((await page.locator('#page .lbx .bxh h2').allTextContents())[0]).toBe('Dernier onze');
  await expect(xi.locator('.xifm')).toHaveText('4-3-3');
  expect(await xi.locator('.xil').evaluateAll(a => a.map(l => [...l.querySelectorAll('.xin')].map(e => e.textContent))))
    .toEqual([['Gakpo', 'Isak', 'Salah'], ['Gravenberch', 'Mac Allister', 'Szoboszlai'], ['Kerkez', 'van Dijk', 'Konaté', 'Frimpong'], ['Becker']]);
  await expect(xi.locator('.xip', { hasText: 'Salah' }).locator('.xib')).toHaveText('2');
  await expect(xi.locator('.xip', { hasText: 'Gakpo' }).locator('.xib svg')).toHaveCount(1);
  await expect(xi.locator('.bxsub')).toContainText('Premier League');
  expect(await cut()).toEqual({ o: 0, c: 0 });
  // palmarès : Wikidata, le club de football parmi les résultats de la recherche ; dans son onglet
  await page.locator('#page .tabs [data-k="palm"]').click();
  // (la fiche du club et le SPARQL réunis, chaque saison comptée une fois ; la finale compte pour sa saison ; nom en français, sinon en anglais)
  const pm = box('Palmarès');
  // l'ordre : la Ligue des champions, puis le championnat, puis les coupes ; chaque saison gagnée, la plus récente en tête
  await expect(pm.locator('.pmr b')).toHaveText(['Ligue des champions de l’UEFA', 'Premier League', 'EFL Cup']);
  await expect(pm.locator('.pmn')).toHaveText(['2', '1', '1']);
  await expect(pm.locator('.pmr').first().locator('.pmy span')).toHaveText(['2018-19', '2004-05']);
  await expect(pm.locator('.pmr').nth(2).locator('.pmy span')).toHaveText(['2023-24']);
  await expect(pm.locator('.xifm')).toHaveText('4 titres');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.palm'))['pl:364'].q)).toBe('Q1130849');
  expect(await cut()).toEqual({ o: 0, c: 0 });
});

test('sans résumé ni Wikidata, les boîtes disparaissent ; en mode sans spoiler, le onze sans buts', async ({ page }) => {
  let sum = {};
  await page.route(/\/summary\?event=/, r => r.fulfill({ json: sum })); await page.route(/wikidata\.org/, r => r.fulfill({ status: 429, body: '' }));
  await boot(page);
  await page.evaluate(() => openTeam('pl', '364'));
  await expect(page.locator('#page .lbx .bxh h2').first()).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1500);
  const none = page.locator('#page .lbx', { has: page.locator('.bxh h2', { hasText: /Joueurs clés|Dernier onze|Palmarès/ }) });
  await expect(none).toHaveCount(0);
  await clubTab(page, 'squad'); await expect(page.locator('#page .sqrow').first()).toBeVisible({ timeout: 15000 }); await expect(none).toHaveCount(0);
  await expect(page.locator('#page .tabs [data-k="palm"]')).toHaveCount(0);
  await page.waitForFunction(() => !(D.tsP && D.tsP.size)); // un résumé vide encore en route arriverait après l'effacement et remplacerait le bon
  sum = LIVSUM;
  await page.evaluate(() => { S.spoiler.liv = true; Object.keys(D.summary).forEach(k => delete D.summary[k]); renderPage(); });
  const xi = page.locator('#page .lbx', { has: page.locator('.bxh h2', { hasText: 'Dernier onze' }) });
  await expect(xi).toHaveCount(1, { timeout: 15000 });
  await expect(xi.locator('.xib')).toHaveCount(0); await expect(xi.locator('.bxs')).toHaveCount(0);
});

test('palmarès : la fiche Wikidata du club suffit sans le service SPARQL, et une ancienne entrée est relue', async ({ page }) => {
  const calls = [];
  await page.route(/\/summary\?event=/, r => r.fulfill({ json: {} })); await WD(page, { sparql: false, calls });
  // l'entrée « rien trouvé » de la première version, gardée un jour : relue de zéro
  await boot(page, { ls: { 'sifflet.palm': { 'pl:364': { at: Date.now(), miss: 1 } } } });
  await page.evaluate(() => openTeam('pl', '364'));
  await page.locator('#page .tabs [data-k="palm"]').click({ timeout: 15000 });
  const pm = page.locator('#page .lbx', { has: page.locator('.bxh h2', { hasText: 'Palmarès' }) });
  await expect(pm).toHaveCount(1, { timeout: 15000 });
  await expect(pm.locator('.pmr b')).toHaveText(['Ligue des champions de l’UEFA', 'Premier League']);
  await expect(pm.locator('.xifm')).toHaveText('2 titres');
  expect(calls).toContain('sparql'); expect(calls.filter(c => c === 'wbgetentities').length).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.palm'))['pl:364'].v)).toBe(3);
});

test('palmarès : rien trouvé, la boîte disparaît et Wikidata est redemandé au bout de 10 minutes', async ({ page }) => {
  const calls = [];
  await page.route(/\/summary\?event=/, r => r.fulfill({ json: {} }));
  await page.route(/wikidata\.org/, r => { calls.push(r.request().url()); return r.fulfill({ json: { search: [] } }); });
  await boot(page);
  await page.evaluate(() => openTeam('pl', '364'));
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('sifflet.palm') || '{}')['pl:364'] || {}).miss), { timeout: 15000 }).toBe(1);
  await expect(page.locator('#page .lbx', { has: page.locator('.bxh h2', { hasText: 'Palmarès' }) })).toHaveCount(0);
  await expect(page.locator('#page .tabs [data-k="palm"]')).toHaveCount(0);
  const n = calls.length; expect(n).toBe(2); // le nom, puis le nom suivi de FC
  await page.evaluate(() => renderPage()); await page.waitForTimeout(300); expect(calls.length).toBe(n);
  await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('sifflet.palm')); o['pl:364'].at -= 11 * 60000; localStorage.setItem('sifflet.palm', JSON.stringify(o)); D.palm['pl:364'].at -= 11 * 60000; renderPage(); });
  await expect.poll(() => calls.length).toBeGreaterThan(n);
});
