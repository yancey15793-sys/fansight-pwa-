import { test, expect, boot, homeReady } from '../support/fixtures.js';
import { method, unfold, mLine } from '../support/match.js';

// Avant-match (demande n° 30, 22 décembre 2026) : pour un match pas encore joué, l'onglet « Avant-match » remplace le Résumé.
// Heure figée : 17 décembre 2026, 22:18 UTC (18:18 en Guadeloupe). Les résumés ESPN, les stats d'équipe, les fiches de joueurs,
// Wikidata et Open-Meteo ne sont pas dans les données figées : ce fichier les sert lui-même, construits sur les deux clubs du match.
const NBA = '401910135'; // Wizards - Knicks, 19 décembre 00:00 UTC (demain 20:00)
const BUN = '401884700'; // Bayern - Brême, 18 décembre 19:30 UTC (demain 15:30)
const NHL = '401892946'; // Bruins - Blues, 18 décembre 00:00 UTC (dans 1 h 42)

const tm = t => ({ id: t.id, abbreviation: t.abbr, displayName: t.name, shortDisplayName: t.short, logo: t.logo });
const ath = (id, name, pos, jersey) => ({ id, displayName: name, shortName: name, jersey, position: { abbreviation: pos }, headshot: { href: `https://a.espncdn.com/i/headshots/nba/players/full/${id}.png` } });
const lead = (name, dv, a, extra = {}) => ({ name, displayName: name, leaders: [{ displayValue: dv, athlete: a, ...extra }] });
const ev = (id, date, h, hs, a, as, state = 'post', competitionName = '') => ({ id, date, competitionName, statusType: { state }, competitors: [{ homeAway: 'home', score: hs, team: tm(h) }, { homeAway: 'away', score: as, team: tm(a) }] });
const l5 = (t, rows) => ({ team: tm(t), events: rows.map(([d, res, score, atVs, ab], i) => ({ id: `${t.id}-${i}`, gameDate: d, gameResult: res, score, atVs, opponent: { displayName: ab, abbreviation: ab, logo: '' } })) });
const comp = (h, a, rec = {}) => ({ competitions: [{ competitors: [{ homeAway: 'home', team: tm(h), record: rec.h || [] }, { homeAway: 'away', team: tm(a), record: rec.a || [] }] }] });
const R = (total, home, road) => [{ type: 'total', summary: total }, { type: 'home', summary: home }, { type: 'road', summary: road }];

async function sides(page, id) {
  return page.evaluate(id => { const g = findGame(id); const t = x => ({ id: String(x.id), abbr: x.abbr, name: x.name, short: x.short || x.name, logo: x.logo || '' }); return { home: t(g.home), away: t(g.away) }; }, id);
}

/* ---------- réponses servies par le test ---------- */
function nbaSummary(h, a) {
  return {
    header: { season: { type: 2 }, ...comp(h, a, { h: R('10-16', '6-7', '4-9'), a: R('17-9', '9-4', '8-5') }) },
    boxscore: { teams: [{ team: tm(h), statistics: [{ name: 'streak', displayValue: 'L3' }, { name: 'Last Ten Games', displayValue: '3-7' }] }, { team: tm(a), statistics: [{ name: 'streak', displayValue: 'W4' }, { name: 'Last Ten Games', displayValue: '7-3' }] }] },
    leaders: [
      { team: tm(h), leaders: [lead('pointsPerGame', '22.4', ath('9001', 'Alex Durand', 'SG', '3')), lead('reboundsPerGame', '9.8', ath('9002', 'Marc Petit', 'C', '21')), lead('assistsPerGame', '6.1', ath('9001', 'Alex Durand', 'SG', '3'))] },
      { team: tm(a), leaders: [lead('pointsPerGame', '27.9', ath('9101', 'Jalen Moreau', 'PG', '11')), lead('reboundsPerGame', '12.3', ath('9102', 'Karl Lebrun', 'C', '32')), lead('assistsPerGame', '7.4', ath('9101', 'Jalen Moreau', 'PG', '11'))] }],
    injuries: [{ team: tm(h), injuries: [
      { status: 'Out', athlete: ath('9003', 'Hugo Martin', 'F', '8'), details: { type: 'Knee', side: 'Left', returnDate: '2027-01-01', fantasyStatus: { abbreviation: 'OUT' } } },
      { status: 'Day-To-Day', athlete: ath('9004', 'Léo Bernard', 'PG', '5'), details: { type: 'Ankle', side: 'Right', fantasyStatus: { abbreviation: 'GTD' } } }] }],
    gameInfo: { venue: { fullName: 'Capital One Arena', address: { city: 'Washington', state: 'DC' }, images: [{ href: 'https://a.espncdn.com/i/venues/nba/day/3417.jpg' }] } },
    seasonseries: [{ title: 'Regular Season Series', events: [ev('401900001', '2026-11-18T00:00Z', h, '99', a, '112'), ev(NBA, '2026-12-19T00:00Z', h, '0', a, '0', 'pre'), ev('401999001', '2027-02-10T00:30Z', a, '0', h, '0', 'pre')] }]
  };
}
const nbaPast = (h, a) => ({ leaders: [{ team: tm(h), leaders: [lead('points', '28', ath('9001', 'Alex Durand', 'SG', '3'))] }, { team: tm(a), leaders: [lead('points', '35', ath('9101', 'Jalen Moreau', 'PG', '11'))] }] });
// stats d'équipe de 12 équipes : les Knicks ont la meilleure attaque, les Wizards la pire défense
function byteam(h, a) {
  const names = ['avgPoints', 'avgFieldGoalsAttempted', 'avgOffensiveRebounds', 'avgTurnovers', 'avgFreeThrowsAttempted'];
  const row = (id, ab, pf, pa) => ({ team: { id, abbreviation: ab }, categories: [{ values: [26] }, { values: [pf, 88, 11, 13, 25] }, { values: [pa, 88, 11, 13, 25] }] });
  const teams = [row(a.id, a.abbr, 118, 108), row(h.id, h.abbr, 104, 121)];
  for (let i = 0; i < 10; i++) teams.push(row(String(900 + i), 'T' + i, 106 + i, 110 - i));
  return { categories: [{ name: 'general', names: ['gamesPlayed'] }, { name: 'offensive', names }, { name: 'offensive' }], teams };
}
const overview = id => ({ statistics: { names: ['avgPoints', 'avgRebounds', 'avgAssists', 'avgSteals', 'avgBlocks'], splits: [{ displayName: 'Regular Season', stats: id === '9101' ? ['27.9', '4.4', '7.4', '1.6', '0.3'] : ['20.0', '5.0', '3.0', '1.0', '0.5'] }] } });

function socSummary(h, a) {
  const pl = (id, n, pos, j) => ({ ...ath(id, n, pos, j), headshot: { href: `https://a.espncdn.com/i/headshots/soccer/players/full/${id}.png` } });
  return {
    header: comp(h, a),
    standings: { groups: [{ standings: { entries: [{ id: h.id, stats: [{ name: 'gamesPlayed', displayValue: '14' }] }, { id: a.id, stats: [{ name: 'gamesPlayed', displayValue: '14' }] }] } }] },
    gameInfo: { venue: { fullName: 'Allianz Arena', address: { city: 'Munich', country: 'Germany' } } },
    lastFiveGames: [
      l5(h, [['2026-11-22T14:30Z', 'W', '3-1', 'vs', 'FCA'], ['2026-11-29T17:30Z', 'D', '2-2', '@', 'BVB'], ['2026-12-03T20:00Z', 'W', '4-0', 'vs', 'PSG'], ['2026-12-07T14:30Z', 'W', '1-0', '@', 'SCF'], ['2026-12-13T17:30Z', 'L', '2-1', 'vs', 'LEV']]),
      l5(a, [['2026-11-22T14:30Z', 'L', '2-0', '@', 'FCU'], ['2026-11-29T14:30Z', 'D', '1-1', 'vs', 'M05'], ['2026-12-06T14:30Z', 'W', '2-1', '@', 'WOB'], ['2026-12-10T19:30Z', 'L', '3-0', '@', 'SGE'], ['2026-12-14T16:30Z', 'W', '1-0', 'vs', 'HDH']])],
    leaders: [
      { team: tm(h), leaders: [lead('goalsLeaders', 'Matches: 14, Goals: 17', pl('7001', 'Henri Kahn', 'F', '9'), { statistics: [{ abbreviation: 'G', displayValue: '17' }, { abbreviation: 'APP', displayValue: '14' }] }), lead('assistsLeaders', 'Matches: 13, Assists: 8', pl('7002', 'Michel Olise', 'M', '17'), { statistics: [{ abbreviation: 'A', displayValue: '8' }, { abbreviation: 'APP', displayValue: '13' }] })] },
      { team: tm(a), leaders: [lead('goalsLeaders', 'Matches: 14, Goals: 1', pl('7101', 'Jens Stage', 'M', '6'), { statistics: [{ abbreviation: 'G', displayValue: '1' }, { abbreviation: 'APP', displayValue: '14' }] })] }],
    seasonseries: [{ events: [ev('401800001', '2026-04-12T13:30Z', a, '0', h, '5', 'post', '2025-26 German Bundesliga'), ev('401800002', '2025-11-08T14:30Z', h, '2', a, '2', 'post', '2025-26 German Bundesliga'), ev('401800003', '2025-03-01T14:30Z', h, '1', a, '0', 'post', '2024-25 German Bundesliga')] }]
  };
}
const socPast = (h, a, id) => id === '401800001' ? {
  header: { competitions: [{ competitors: [{ homeAway: 'home', score: '0', team: { id: a.id, shortDisplayName: a.short, abbreviation: a.abbr, logos: [{ href: a.logo }] } }, { homeAway: 'away', score: '5', team: { id: h.id, shortDisplayName: h.short, abbreviation: h.abbr, logos: [{ href: h.logo }] } }] }] },
  keyEvents: [
    { scoringPlay: true, type: { type: 'goal' }, clock: { displayValue: "12'" }, participants: [{ athlete: { displayName: 'Henri Kahn' } }], team: { id: h.id } },
    { scoringPlay: false, type: { type: 'red-card' }, clock: { displayValue: "40'" }, participants: [{ athlete: { displayName: 'Marco Friedl' } }], team: { id: a.id } },
    { scoringPlay: true, type: { type: 'penalty---scored' }, clock: { displayValue: "55'" }, participants: [{ athlete: { displayName: 'Henri Kahn' } }], team: { id: h.id } }],
  gameInfo: { attendance: 42100, venue: { fullName: 'Weserstadion' } }
} : { header: { competitions: [{ competitors: [] }] }, keyEvents: [] };

function nhlSummary(h, a) {
  return {
    header: { season: { type: 2 }, ...comp(h, a, { h: R('20-12-4', '11-5-2', '9-7-2'), a: R('20-14-4', '12-6-2', '8-8-2') }) },
    lastFiveGames: [l5(h, [['2026-12-08T00:00Z', 'W', '4-3 OT', 'vs', 'TOR'], ['2026-12-10T00:00Z', 'L', '2-1 SO', '@', 'MTL'], ['2026-12-12T00:00Z', 'W', '5-2', 'vs', 'NYR'], ['2026-12-14T00:00Z', 'W', '3-1', '@', 'OTT'], ['2026-12-16T00:00Z', 'L', '4-1', 'vs', 'FLA']]), l5(a, [])],
    leaders: [{ team: tm(h), leaders: [lead('goals', '18', ath('8001', 'David Pastre', 'RW', '88'))] }, { team: tm(a), leaders: [lead('goals', '15', ath('8101', 'Jordan Kyle', 'C', '90'))] }],
    gameInfo: { venue: { fullName: 'TD Garden', address: { city: 'Boston', state: 'MA' } } },
    seasonseries: [{ events: [] }]
  };
}

// toutes les réponses de l'avant-match ; `calls` garde les adresses demandées
async function serve(page, { nba, soc, nhl }, calls = []) {
  const json = (r, j) => r.fulfill({ json: j, headers: { 'access-control-allow-origin': '*' } });
  await page.route(/\/summary\?event=/, r => { const id = new URL(r.request().url()).searchParams.get('event'); calls.push('summary ' + id);
    if (id === NBA) return json(r, nbaSummary(nba.home, nba.away)); if (id === '401900001') return json(r, nbaPast(nba.home, nba.away));
    if (id === BUN) return json(r, socSummary(soc.home, soc.away)); if (/^4018000/.test(id)) return json(r, socPast(soc.home, soc.away, id));
    if (id === NHL) return json(r, nhlSummary(nhl.home, nhl.away)); return r.abort(); });
  await page.route(/statistics\/byteam/, r => { calls.push('byteam'); return json(r, byteam(nba.home, nba.away)); });
  await page.route(/\/athletes\/\d+\/overview/, r => { const id = /athletes\/(\d+)/.exec(r.request().url())[1]; calls.push('overview ' + id); return json(r, overview(id)); });
  await page.route(/\/teams\/\d+\/schedule/, r => { calls.push('schedule'); return json(r, { events: [] }); });
  await page.route(/www\.wikidata\.org/, r => { const u = new URL(r.request().url()); const act = u.searchParams.get('action'); calls.push('wikidata ' + act);
    if (act === 'wbsearchentities') return json(r, { search: u.searchParams.get('search') === 'Allianz Arena' ? [{ id: 'Q1', description: 'football stadium in Munich, Germany' }] : [] });
    if (u.searchParams.get('props') === 'labels') return json(r, { entities: { Q2: { labels: { fr: { value: 'gazon hybride' } } } } });
    return json(r, { entities: { Q1: { claims: { P1083: [{ rank: 'normal', mainsnak: { datavalue: { value: { amount: '+75024' } } } }], P765: [{ rank: 'normal', mainsnak: { datavalue: { value: { id: 'Q2' } } } }] } } } }); });
  await page.route(/geocoding-api\.open-meteo\.com/, r => { calls.push('geo ' + new URL(r.request().url()).searchParams.get('name')); return json(r, { results: [{ latitude: 48.14, longitude: 11.58, country_code: 'DE', population: 1500000 }, { latitude: 39.6, longitude: -84.1, country_code: 'US', population: 900 }] }); });
  await page.route(/api\.open-meteo\.com\/v1\/forecast/, r => { calls.push('forecast'); return json(r, { hourly: { time: ['2026-12-18T19:00', '2026-12-18T20:00'], temperature_2m: [2.4, 1.8], weather_code: [3, 61], precipitation_probability: [20, 60], wind_speed_10m: [11.6, 14] } }); });
}

async function openPre(page, id) {
  await page.evaluate(id => openMatch(id), id);
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
  await expect(page.locator('#match .amb').first()).toBeVisible({ timeout: 15000 });
  await page.waitForFunction(() => !Object.keys(AM.busy).length, null, { timeout: 15000 });
  await page.waitForTimeout(200);
}
const boxes = page => page.$$eval('#match .amb', a => a.map(e => (e.querySelector('.bxh h2') || {}).textContent || '?'));
const noOverflow = async (page, width) => expect(await page.evaluate(() => { const m = document.querySelector('#match'); return Math.max(document.scrollingElement.scrollWidth, m.scrollWidth); })).toBeLessThanOrEqual(width);

async function setup(page) {
  await boot(page); await homeReady(page);
  const s = { nba: await sides(page, NBA), soc: await sides(page, BUN), nhl: await sides(page, NHL) };
  const calls = []; await serve(page, s, calls);
  return { ...s, calls };
}

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('NBA : bilans, indices avancés avec leur rang, joueurs clés, blessures, aréna et dernière confrontation, sans Résumé', async ({ page }) => {
      const { nba } = await setup(page);
      await openPre(page, NBA);
      // les onglets : Avant-match (ouvert) et Classement, plus de Résumé
      const tabs = page.locator('#match [data-act="mtab"]');
      await expect(tabs).toHaveText(['Avant-match', 'Classement']);
      await expect(tabs.first()).toHaveClass(/\bon\b/);
      await expect(page.locator('#match .ejbx')).toBeVisible({ timeout: 20000 }); // « L'enjeu du match » attend le classement et les matchs de la semaine
      expect(await boxes(page)).toEqual(['Infos pratiques', 'L’enjeu du match', 'Bilans', 'Joueurs clés', 'Blessures', 'À savoir', 'Dernière confrontation']);
      // l'affiche dit le jour et l'heure ; les infos pratiques, ce qu'elle ne dit pas : le temps qui reste, la compétition, la phase, la chaîne
      await expect(page.locator('#match .score .stl')).toHaveText('Vendredi 18 décembre, demain'); await expect(page.locator('#match .mfh0')).toHaveText('20:00'); await expect(page.locator('#match .mhead .ct')).toContainText('NBA'); await expect(page.locator('#match .mhead .ct')).toContainText('Saison régulière');
      const kb = page.locator('#match .amb').first();
      const tv = kb.locator('.mdl', { hasText: 'Télé' }); await expect(tv).toHaveCount(1); await expect(tv).toContainText('beIN Sports et NBA League Pass'); await expect(tv).toContainText('Diffuseur habituel en France');
      // bilans : général, domicile ou extérieur, 10 derniers, série
      const bil = page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Bilans' }) });
      const st = bil.locator('.stat');
      await expect(st).toHaveCount(4);
      await expect(st.nth(0)).toContainText('10-16'); await expect(st.nth(0)).toContainText('17-9');
      await expect(st.nth(2)).toContainText('10 derniers matchs');
      await expect(st.nth(3)).toContainText('3 D'); await expect(st.nth(3)).toContainText('4 V');
      // indices avancés calculés : attaque des Knicks 116,8 (1re), défense des Wizards 119,8 (12e et dernière)
      // rangés dans « À savoir » : la conclusion sur la ligne, les trois indices au toucher
      await expect(mLine(page, 'attaque face à').locator('.srt b')).toHaveText('La meilleure attaque face à la 12e défense');
      await expect(mLine(page, 'attaque face à').locator('.srt small')).toHaveText('Knicks contre Wizards, pour 100 possessions');
      const adv = await unfold(page, 'attaque face à');
      const ar = adv.locator('.stat');
      await expect(ar.nth(0)).toContainText('116,8'); await expect(ar.nth(0)).toContainText('1er');
      await expect(ar.nth(1)).toContainText('119,8'); await expect(ar.nth(1)).toContainText('12e');
      await expect(ar.nth(2)).toContainText('Victoires pythagoriciennes');
      await expect(await method(adv)).toContainText('Rang sur 12 équipes');
      // joueurs clés : une équipe à la fois, cinq stats de la saison régulière
      const kp = page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Joueurs clés' }) });
      // d'abord les deux équipes en cartes, un joueur meneur de deux catégories n'en a qu'une (C103) ; puis la liste
      await expect(kp.locator('.cgp').first()).toContainText('Jalen Moreau'); await expect(kp.locator('.cgp').first().locator('.cgi span')).toHaveText('27,9points'); await expect(kp.locator('.cgp>b', { hasText: 'Alex Durand' })).toHaveCount(1); await expect(kp.locator('.cgp>b', { hasText: 'Jalen Moreau' })).toHaveCount(1);
      await kp.locator('.ptmr').click();
      // trois lignes, une par catégorie, même quand le même joueur en mène deux (demande n° 34)
      await expect(kp.locator('.amkp')).toHaveCount(3);
      await expect(kp.locator('.amkp .amkt em')).toHaveText(['Meilleur marqueur', 'Meilleur rebondeur', 'Meilleur passeur']);
      await expect(kp.locator('.amkp').nth(2)).toContainText('Jalen Moreau');
      await expect(kp.locator('.amkp').nth(2).locator('.amks .hi b')).toHaveText(['7,4']);
      // l'équipe à l'extérieur d'abord, comme partout dans les sports US
      await expect(kp.locator('[data-act="am-t"]')).toHaveText([nba.away.short, nba.home.short]);
      await expect(kp.locator('.amkp').first()).toContainText('Jalen Moreau');
      await expect(kp.locator('.amkp').first()).toContainText('n° 11 · Meneur');
      await expect(kp.locator('.amkp').first().locator('.amks span')).toHaveText(['27,9PTS', '4,4REB', '7,4AST', '1,6STL', '0,3BLK']);
      await expect(kp.locator('.amkp').first().locator('.amks .hi b')).toHaveText(['27,9']);
      await kp.locator('[data-act="am-t"][data-k="1"]').click();
      await expect(kp.locator('.amkp').first()).toContainText('Alex Durand');
      await expect(kp.locator('.amkp').first()).toContainText('n° 3 · Arrière');
      await expect(kp.locator('.amkp').first().locator('.amks span')).toHaveText(['20,0PTS', '5,0REB', '3,0AST', '1,0STL', '0,5BLK']);
      // blessures : poste, zone, retour, OUT ou GTD
      const inj = page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Blessures' }) });
      // en basket, une équipe à la fois avec la bascule de Joueurs clés ; d'office celle qui a des blessés (demande n° 34)
      await expect(inj.locator('[data-act="am-i"]')).toHaveText([nba.away.short, nba.home.short]);
      await expect(inj.locator('[data-act="am-i"][data-k="1"]')).toHaveClass(/\bon\b/);
      await expect(inj.locator('.amin')).toHaveCount(2);
      await expect(inj.locator('.amin').nth(0)).toContainText('Ailier · Genou gauche · retour estimé le 1er janvier');
      await expect(inj.locator('.amin').nth(0).locator('.amst')).toHaveText('OUT');
      await expect(inj.locator('.amin').nth(1)).toContainText('Meneur · Cheville droite');
      await expect(inj.locator('.amin').nth(1).locator('.amst')).toHaveText('GTD');
      await inj.locator('[data-act="am-i"][data-k="0"]').click();
      await expect(inj.locator('.amin')).toHaveCount(0); await expect(inj).toContainText('Aucune blessure annoncée pour cette équipe.');
      await expect(kp.locator('[data-act="am-t"][data-k="1"]')).toHaveClass(/\bon\b/); // chaque boîte garde son choix
      await inj.locator('[data-act="am-i"][data-k="1"]').click();
      // l'aréna : photo ESPN réduite, ville et pays ; jamais de météo en salle
      const ven = await unfold(page, 'Capital One Arena');
      await expect(ven.locator('img.amph')).toHaveAttribute('src', /combiner\/i\?img=\/i\/venues\/nba\/day\/3417\.jpg/);
      await expect(ven.locator('.srt small')).toHaveText('Washington, États-Unis');
      await expect(ven).not.toContainText('Météo');
      // dernière confrontation : score, meilleurs marqueurs, série, prochaine rencontre
      const last = page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Dernière confrontation' }) });
      await expect(last.locator('.amsl b')).toHaveText(['112', '99']); // les Knicks (à l'extérieur) d'abord
      await expect(last.locator('.amtop')).toHaveCount(2);
      await expect(last.locator('.amtop').nth(0)).toContainText('35 pts');
      await expect(last).toContainText(`${nba.away.short} mène la série de la saison 1-0`);
      await expect(last).toContainText('Encore une rencontre cette saison : 9 février'); // 00:30 UTC, le 9 au soir en Guadeloupe
      await noOverflow(page, width);
    });

    test('Football : stade (capacité, terrain, météo), forme, joueurs clés, face-à-face et résumés ; pas d’arbitres sans source', async ({ page }) => {
      const { soc, calls } = await setup(page);
      await openPre(page, BUN);
      await expect(page.locator('#match [data-act="mtab"]')).toHaveText(['Avant-match', 'Classement']);
      expect(await boxes(page)).toEqual(['Infos pratiques', 'Forme', 'Joueurs clés', 'Face-à-face']);
      await expect(page.locator('#match .score .stl')).toHaveText('Vendredi 18 décembre, demain'); await expect(page.locator('#match .mfh0')).toHaveText('15:30'); await expect(page.locator('#match .mhead .ct')).toContainText('15e journée');
      const kb = page.locator('#match .amb').first();
      // pas de diffuseur habituel connu en France pour cette ligue : seulement la chaîne américaine d'ESPN, dite comme telle
      await expect(kb).not.toContainText('Diffuseur habituel'); await expect(kb.locator('.mdl', { hasText: 'Télé' })).toContainText('Aux États-Unis');
      // le stade : Wikidata pour la capacité et le terrain, Open-Meteo pour la météo au coup d'envoi
      await expect(mLine(page, 'Allianz Arena').locator('.srt small')).toHaveText('Munich, Allemagne · 2 °C, couvert');
      const ven = await unfold(page, 'Allianz Arena');
      await expect(ven.locator('.amt').nth(0)).toContainText(/Capacité\s*75\D024 places/);
      await expect(ven.locator('.amt').nth(1)).toContainText('Gazon hybride');
      await expect(ven.locator('.amt.wx')).toContainText('2 °C');
      await expect(ven.locator('.amt.wx')).toContainText('Couvert · pluie 20 % · vent 12 km/h');
      await expect(ven.locator('.amt.wx svg')).toHaveCount(1);
      await expect(ven.locator('.bxs')).toHaveText('Capacité et terrain : Wikidata · météo : Open-Meteo');
      expect(calls).toContain('geo Munich');
      expect(JSON.parse(await page.evaluate(() => localStorage.getItem('sifflet.venue')))['allianz arena'].cap).toBe(75024);
      // forme : cinq cases par club, score du club d'abord, points sur 15
      const fo = page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Forme' }) });
      await expect(fo.locator('.amfr')).toHaveCount(2);
      await expect(fo.locator('.amfr').nth(0).locator('.cgf>span:not(.lg)')).toHaveText(['3-1', '2-2', '4-0', '1-0', '1-2']);
      await expect(fo.locator('.amfr').nth(0).locator('.cgf')).toHaveClass([/V/, /N/, /V/, /V/, /D/]);
      await expect(fo.locator('.amfr').nth(0).locator('.cgf').nth(1)).toHaveAttribute('aria-label', /à l’extérieur contre BVB, match nul 2-2$/); await expect(fo.locator('.amfr').nth(0).locator('.cgf').nth(1).locator('small').last()).toHaveText('ext.');
      await expect(fo.locator('.amfr').nth(0).locator('em')).toHaveText('10 pts sur 15');
      await expect(fo.locator('.amfr').nth(1).locator('em')).toHaveText('7 pts sur 15');
      await fo.locator('[data-act="am-f"][data-k="u"]').click();
      await expect(fo).toContainText('Aucun autre match prévu pour l’instant.');
      // joueurs clés en duel : le buteur de chaque club, le passeur d'un seul (l'autre case reste vide)
      const kp = page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Joueurs clés' }) });
      await expect(kp.locator('.mddl')).toHaveText(['Meilleur buteur', 'Meilleur passeur']);
      const by = kp.locator('.mdd').nth(0).locator('.mdp');
      await expect(by.nth(0)).toContainText('Henri Kahn'); await expect(by.nth(0)).toContainText('n° 9 · Attaquant');
      await expect(by.nth(0).locator('.v b')).toHaveText('17'); await expect(by.nth(0).locator('.v small')).toHaveText('butsen 14 matchs');
      await expect(by.nth(1).locator('.v b')).toHaveText('1'); await expect(by.nth(1).locator('.v small')).toHaveText('buten 14 matchs');
      await expect(kp.locator('.mdd').nth(1).locator('.mdp.none')).toHaveCount(1);
      // face-à-face : 2 victoires du Bayern, 1 nul, 0 pour Brême ; puis les trois rencontres
      const h2h = page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Face-à-face' }) });
      await expect(h2h.locator('.amtn b')).toHaveText(['2', '1', '0']);
      await expect(h2h.locator('.amh')).toHaveCount(3);
      await expect(h2h.locator('.rvgo')).toHaveText('Toute la rivalité depuis 2005'); // n° 7 de la liste du 28 décembre 2026
      await expect(h2h.locator('.amh').first()).toContainText('Bundesliga');
      await expect(h2h.locator('.amh').first().locator('b')).toHaveText('0-5');
      // résumés : buts (avec le penalty) et carton rouge, en français, et l'affluence
      // au toucher d'une rencontre, sous elle ; les deux dernières sont prêtes d'avance, les autres demandées au toucher
      const past = () => calls.filter(c => /^summary 4018000/.test(c)).length; expect(past()).toBe(2);
      const one = h2h.locator('.amhg').first(); await expect(one).toHaveCount(0);
      await h2h.locator('.amh').first().click(); await expect(h2h.locator('.amh').first()).toHaveAttribute('aria-expanded', 'true');
      await expect(one.locator('li')).toHaveCount(3);
      await expect(one.locator('li').nth(1)).toHaveClass(/red/);
      await expect(one.locator('li').nth(1)).toContainText('Carton rouge');
      await expect(one.locator('li').nth(2)).toContainText('Henri Kahn (pén.)');
      await expect(one).toContainText(/42\D100 spectateurs/);
      await expect(h2h.locator('.amh').first().locator('img')).toHaveCount(2);
      // un résumé vide chez ESPN : le 2-2 ne devient pas « Aucun but »
      await h2h.locator('.amh').nth(1).click(); await expect(h2h.locator('.amhg')).toHaveCount(2);
      await expect(h2h.locator('.amhg').nth(1)).toHaveText('Le détail des buts n’est pas disponible.');
      expect(past()).toBe(2); await h2h.locator('.amh').nth(2).click(); await expect(h2h.locator('.amhg')).toHaveCount(3); await expect.poll(past).toBe(3);
      await noOverflow(page, width);
    });

    test('Autres sports (NHL) : bilans à trois chiffres, forme avec prolongation et tirs au but, patinoire sans météo', async ({ page }) => {
      const { calls } = await setup(page);
      await openPre(page, NHL);
      await expect(page.locator('#match .ejbx')).toBeVisible({ timeout: 20000 }); // « L'enjeu du match » attend le classement et les matchs de la semaine
      expect(await boxes(page)).toEqual(['Infos pratiques', 'L’enjeu du match', 'Bilans', 'Forme', 'Joueurs clés']);
      await expect(page.locator('#match .score .stl')).toHaveText(/^\S+ \d+ décembre, dans 1 h 42$/);
      // diffuseur habituel donné par Yancey le 22 décembre 2026
      await expect(page.locator('#match .amb').first()).toContainText('NHL.tv');
      await expect(page.locator('#match .amb').first()).toContainText('Diffuseur habituel en France');
      const bil = page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Bilans' }) });
      await expect(bil.locator('.stat').first()).toContainText('20-12-4');
      await expect(bil).toContainText('V-D-défaites en prolongation');
      const fo = page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Forme' }) });
      await expect(fo.locator('.amfr')).toHaveCount(1); // une équipe sans matchs connus : la ligne est cachée
      await expect(fo.locator('.cgf>span:not(.lg)')).toHaveText(['4-3', '1-2', '5-2', '3-1', '1-4']);
      await expect(fo.locator('.cgf').nth(0)).toHaveAttribute('aria-label', /victoire 4-3 en prolongation$/);
      await expect(fo.locator('.cgf').nth(1)).toHaveAttribute('aria-label', /défaite 1-2 aux tirs au but$/);
      await expect(fo.locator('em')).toHaveText('3 V · 2 D');
      await expect(page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Joueurs clés' }) }).locator('.mddl')).toHaveText(['Buts']);
      const ven = mLine(page, 'TD Garden'); await expect(ven.locator('.srt small')).toHaveText('Boston, États-Unis'); await expect(ven.locator('button')).toHaveCount(0);
      await expect(ven).not.toContainText('Météo');
      expect(calls.some(c => /^geo|forecast/.test(c))).toBe(false);
      await noOverflow(page, width);
    });
  });
}

test('Sans spoiler : les résultats récents d’un club masqué sont cachés dans la forme et le face-à-face', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => { S.spoiler.bl = 1; });
  await openPre(page, BUN);
  const fo = page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Forme' }) });
  // les matchs de moins de 7 jours (13 et 14 décembre) sont masqués, et le total des points avec
  await expect(fo.locator('.amfr').nth(0).locator('.cgf>span:not(.lg)')).toHaveText(['3-1', '2-2', '4-0', '1-0', '–']);
  await expect(fo.locator('.amfr').nth(0).locator('.cgf').nth(4)).toHaveClass(/\bH\b/);
  await expect(fo.locator('em')).toHaveCount(0);
  // le face-à-face est ancien : il reste visible
  await expect(page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: 'Face-à-face' }) }).locator('.amtn b')).toHaveText(['2', '1', '0']);
});

test('Un match terminé garde son Résumé', async ({ page }) => {
  await boot(page); await homeReady(page);
  const id = await page.evaluate(() => Object.values(D.days).flatMap(x => x.games || x || []).find(g => g && g.state === 'post' && !g.demo).id);
  await page.route(/\/summary\?event=/, r => r.fulfill({ json: {} }));
  await page.evaluate(id => openMatch(id), id);
  // football : « Match » depuis la demande n° 58 ; autres sports : « Résumé »
  await expect(page.locator('#match [data-act="mtab"]').first()).toHaveText(/^(Résumé|Match)$/);
  await expect(page.locator('#match [data-act="mtab"][data-k="pre"]')).toHaveCount(0);
  await expect(page.locator('#match .mdif')).toHaveCount(0); // plus d'infos pratiques une fois joué
});
