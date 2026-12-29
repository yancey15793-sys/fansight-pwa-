import { readFileSync } from 'node:fs';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// N° 7 de la liste du 28 décembre 2026 : « La rivalité », une page par duel de clubs depuis 2005-06 (entrée `kind: 'riv'`, fonctions
// `rv…`). Les vraies rencontres de Liverpool–Manchester United et Knicks–Celtics, lues chez ESPN le 29 décembre 2026 et réduites
// aux champs utiles (tests/fixtures/rivalite.json, avec un autre match par saison). Les bilans attendus ont été comptés à part, en
// Python, sur ces mêmes fichiers, sans les deux faux matchs qu'ESPN y ajoute en 2009-10 (numéros 678118 et 678297). L'horloge des tests est au jeudi 17 décembre 2026.
const F = JSON.parse(readFileSync(new URL('../fixtures/rivalite.json', import.meta.url)));
const CORS = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
// les calendriers des saisons passées ; bad : les saisons qu'ESPN ne rend pas
async function net(page, bad = new Set()) {
  await page.route(/\/(soccer\/all\/teams\/364|basketball\/nba\/teams\/18)\/schedule\?/, r => {
    const u = new URL(decodeURIComponent((/[?&]url=([^&]+)/.exec(r.request().url()) || [])[1] || r.request().url())); const q = u.searchParams;
    const y = q.get('fixture') ? 'fixture' : q.get('season'); if (!y) return r.fallback();
    if (bad.has(y)) return r.fulfill({ status: 500, headers: CORS, body: '{}' });
    const ev = F[/soccer/.test(u.pathname) ? '364-360' : '18-2'][y + (q.get('seasontype') ? '&seasontype=' + q.get('seasontype') : '')];
    return r.fulfill({ status: 200, headers: CORS, body: JSON.stringify({ events: ev || [] }) });
  });
}
const box = (page, id) => page.locator(`#page section[aria-labelledby="${id}"]`);
const LM = { la: 'pl', a: '364', lb: 'pl', b: '360' }, KC = { la: 'nba', a: '18', lb: 'nba', b: '2' };
async function open(page, d, { store = { onboarded: true, fav: ['C:liv', 'C:nyk', 'L:pl', 'L:nba'] }, bad } = {}) {
  await net(page, bad); await boot(page, { store }); await homeReady(page);
  await page.evaluate(d => rvOpen(d), d); await expect(page.locator('#page .rvf')).toBeVisible({ timeout: 20000 });
}
const hero = page => page.locator('#page .rvhd .rvn').allTextContents();

test('depuis le comparateur : le bouton ouvre la rivalité ; le bilan, les phrases, les chiffres et les records depuis 2005-06', async ({ page }) => {
  await net(page); await boot(page, { store: { onboarded: true, fav: ['C:liv', 'L:pl'] } }); await homeReady(page);
  await page.evaluate(() => pgPush({ kind: 'duel', w: 't', la: 'pl', a: '364', lb: 'pl', b: '360', tab: 'res', qz: null }));
  const go = box(page, 'duh2').locator('.rvgo'); await expect(go).toHaveText('Toute la rivalité depuis 2005', { timeout: 20000 }); await go.click();
  await expect(page.locator('#page .rvhd h1')).toHaveText('La rivalité');
  await expect(page.locator('#page .rvhd .dunm')).toHaveText(['Liverpool', 'Manchester United']);
  await expect(page.locator('#page .rvs')).toHaveText('51 matchs depuis 2005-06', { timeout: 20000 });
  expect(await hero(page)).toEqual(['17', '12', '22']);
  await expect(page.locator('#page .grp li')).toHaveText([/^Dernier vainqueur : Liverpool, 4-0 le 22 novembre 2026\.$/, /^Dernière victoire de Man Utd : 3-2, le 3 mai 2026\.$/]);
  const ch = box(page, 'rvch').locator('.dur');
  await expect(ch.filter({ hasText: 'Buts marqués' })).toContainText(/78.*61/);
  await expect(ch.filter({ hasText: 'Victoires de suite, record' }).locator('.duv b')).toHaveText(['3', '4']);
  await expect(ch.filter({ hasText: 'Sans défaite, record' }).locator('.duv b')).toHaveText(['5', '5']);
  const re = box(page, 'rvre').locator('.rvrc');
  await expect(re).toHaveCount(3); await expect(re.nth(0)).toContainText('5 mars 2023'); await expect(re.nth(0)).toContainText('7 – 0'); await expect(re.nth(2)).toContainText('Le plus de buts : 7');
  await expect(box(page, 'rvnx')).toContainText('24 janv. 2027');
  await expect(page.locator('#page .zlnote')).toContainText('Calcul FanSight');
});

test('les grands rendez-vous : une ligne par confrontation, le cumul des deux matchs, le vrai nom du tour ; les filtres recomptent tout', async ({ page }) => {
  await open(page, LM);
  const ti = box(page, 'rvti'); await expect(ti.locator('.bxsub')).toHaveText('7 confrontations en coupe : Liverpool 3, Man Utd 4');
  await expect(ti.locator('.rvtr')).toHaveCount(6); await ti.getByRole('button', { name: 'Voir les 7 confrontations' }).click(); await expect(ti.locator('.rvtr')).toHaveCount(7);
  // ESPN appelle « Third Round » le huitième de finale de la Ligue Europa 2015-16
  const el = ti.locator('.rvtr').filter({ hasText: 'Ligue Europa' }); await expect(el).toContainText('Huitième de finale'); await expect(el).toContainText('Liverpool · cumul des deux matchs'); await expect(el.locator('.n')).toHaveText('3-1');
  await expect(ti.locator('.rvtr').filter({ hasText: '2005-06' })).toContainText('5e tour · FA Cup');
  await page.locator('#page .rvsg [data-c="cup"]').click();
  await expect(page.locator('#page .rvs')).toHaveText('6 matchs de coupe nationale depuis 2005-06'); expect(await hero(page)).toEqual(['2', '0', '4']);
  await page.locator('#page .rvsg [data-c="lg"]').click(); await expect(page.locator('#page .rvs')).toHaveText('43 matchs de championnat depuis 2005-06'); await expect(ti).toHaveCount(0);
  await page.locator('#page [data-act="du-sw"]').click(); await expect(page.locator('#page .rvhd .dunm')).toHaveText(['Manchester United', 'Liverpool']);
});

test('la frise : un trait par match ; le doigt ou le clavier la lit, la ligne ouvre le match ; les saisons se déplient', async ({ page }) => {
  await open(page, LM);
  const f = page.locator('#page .rvf'); await expect(f.locator('.rvfx>span')).toHaveCount(51); await expect(f.locator('.a')).toHaveCount(17); await expect(f.locator('.b')).toHaveCount(22); await expect(f.locator('.n')).toHaveCount(12);
  await expect(page.locator('#page .rvfc')).toContainText('22 nov. 2026');
  await f.scrollIntoViewIfNeeded(); const b = await f.locator('.rvfx').boundingBox(); await page.mouse.move(b.x + 2, b.y + 20); await page.mouse.down(); await page.mouse.up();
  await expect(page.locator('#page .rvfc')).toContainText('18 sept. 2005'); await expect(f.locator('.s')).toHaveCount(1);
  await f.locator('input').focus(); await page.keyboard.press('ArrowRight'); await expect(page.locator('#page .rvfc')).toContainText('22 janv. 2006'); await expect(f.locator('input')).toHaveValue('1');
  await expect(f.locator('input')).toHaveAttribute('aria-valuetext', /Liverpool \d, Man Utd \d/);
  const se = box(page, 'rvse'); await expect(se.locator('.rvy')).toHaveCount(6); await expect(se.locator('.rvy.on')).toHaveCount(1);
  await se.locator('[data-y="2022"]').click(); await expect(se.locator('.rvy.on')).toHaveCount(2); await expect(se.locator('.rvy').filter({ hasText: '2022-23' })).toContainText('7 – 0');
  await se.getByRole('button', { name: 'Voir les 22 saisons' }).click(); await expect(se.locator('.rvy')).toHaveCount(22);
  await page.locator('#page .rvfc .dum').click(); await expect(page.locator('#match')).toHaveClass(/on/);
});

test('NBA : plus de 90 matchs, une colonne par saison ; les séries de playoffs en victoires', async ({ page }) => {
  await open(page, KC);
  await expect(page.locator('#page .rvs')).toHaveText('100 matchs depuis 2005-06'); expect(await hero(page)).toEqual(['35', '65']); // pas de nul en NBA
  await expect(box(page, 'rvfr').locator('h2')).toHaveText('Saison après saison'); await expect(page.locator('#page .rvfx>span')).toHaveCount(22); await expect(page.locator('#page .rvfc')).toContainText('2026-27 : Knicks 0, Celtics 1');
  await expect(page.locator('#page .grp')).toContainText('Dernière victoire des Knicks : 112-106');
  await expect(box(page, 'rvti').locator('.rvtr')).toHaveText([/Demi-finale de conférence\s*2024-25 · Knicks en 6 matchs\s*4-2/, /1er tour\s*2012-13 · Knicks en 6 matchs\s*4-2/, /1er tour\s*2010-11 · Celtics en 4 matchs\s*4-0/]);
  await expect(box(page, 'rvre')).toContainText('Le plus de points : 272');
});

test('une saison qu’ESPN ne rend pas est dite, et « Réessayer » la relit', async ({ page }) => {
  const bad = new Set(['2022']); await open(page, LM, { bad });
  await expect(page.locator('#page .rvw')).toContainText('ESPN n’a pas répondu pour 2022-23 : ses matchs manquent ici.');
  await expect(page.locator('#page .rvs')).not.toHaveText(/^51 /);
  bad.clear(); await page.locator('#page [data-act="rv-rt"]').click();
  await expect(page.locator('#page .rvs')).toHaveText('51 matchs depuis 2005-06', { timeout: 20000 }); await expect(page.locator('#page .rvw')).toHaveCount(0);
});

test('mode sans spoiler : le match de cette saison ne compte pas tant qu’il n’est pas révélé, les saisons passées restent visibles', async ({ page }) => {
  await open(page, LM, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl'], spoiler: { liv: true } } });
  await expect(page.locator('#page .rvw')).toContainText('un match de cette saison ne compte pas ici');
  expect(await hero(page)).toEqual(['16', '12', '22']); await expect(page.locator('#page .rvhd, #page .pgbody').filter({ hasText: '4 – 0' })).toHaveCount(0);
  await page.locator('#page [data-act="rv-rev"]').click(); expect(await hero(page)).toEqual(['17', '12', '22']);
});

test('une confrontation en deux matchs : le cumul, le match rejoué, l’aller seul, les buts à l’extérieur', async ({ page }) => {
  await boot(page); await homeReady(page);
  const r = await page.evaluate(() => {
    const ev = (id, date, slug, rd, h, a, hs, as, w, st) => ({ id, date, name: 'x', league: { slug, name: 'x' }, seasonType: { name: rd }, competitions: [{ status: { period: 2, type: { id: '28', name: st ? 'STATUS_SCHEDULED' : 'STATUS_FULL_TIME', state: st || 'post', completed: !st } },
      competitors: [[h, 'home', hs], [a, 'away', as]].map(([i, homeAway, v]) => ({ id: i, homeAway, winner: w === i, team: { id: i, displayName: 'C' + i, abbreviation: 'C' + i }, score: st ? undefined : { value: v, displayValue: String(v) } })) }] });
    const mk = (...x) => { const g = tsEv(ev(...x), 'pl', false); g.y = 2012; return g; }, one = (gs, next) => { const t = rvTies(gs, { a: '1', b: '2' }, next)[0]; return [t.x, t.y, t.w, t.t, t.r].join('|'); };
    const l1 = mk('90000001', '2013-02-10T15:00Z', 'eng.league_cup', 'Semi-finals', '1', '2', 0, 2, '2');
    return [one([l1, mk('90000002', '2013-02-20T15:00Z', 'eng.league_cup', 'Semi-finals', '2', '1', 1, 3, '1')]), // 3-3 au cumul, sans indication
      one([mk('90000003', '2013-03-10T15:00Z', 'eng.fa', 'Quarter-finals', '1', '2', 2, 2, ''), mk('90000004', '2013-04-01T15:00Z', 'eng.fa', 'Quarter-finals', '2', '1', 1, 0, '2')]),
      one([l1], mk('90000005', '2013-02-20T15:00Z', 'eng.league_cup', 'Semi-finals', '2', '1', 0, 0, '', 'pre')),
      one([mk('90000006', '2013-02-12T20:00Z', 'uefa.champions', 'Round of 16', '1', '2', 1, 0, '1'), mk('90000007', '2013-03-05T20:00Z', 'uefa.champions', 'Round of 16', '2', '1', 2, 1, '1')])];
  });
  // au dernier, 2-2 au cumul : ESPN donne vainqueur le club qualifié
  expect(r).toEqual(['3|3|a|cumul des deux matchs|Demi-finale', '0|1|b|match rejoué|Quart de finale', '0|2||match retour à venir|Demi-finale', '2|2|a|cumul des deux matchs|Huitième de finale']);
});

test('les erreurs des archives d’ESPN sont écartées : faux scores, doublons, matchs de préparation ; un vrai doublé reste', async ({ page }) => {
  await open(page, LM); const se = box(page, 'rvse');
  await se.getByRole('button', { name: 'Voir les 22 saisons' }).click(); await se.locator('[data-y="2009"]').click();
  const y = se.locator('.rvy').filter({ hasText: '2009-10' }); await expect(y.locator('.dum')).toHaveCount(2); await expect(y).toContainText('2 – 1'); await expect(y).toContainText('2 – 0'); // et pas le faux 1-1 du 21 mars 2010
  const r = await page.evaluate(() => {
    const ev = (id, date, h, a, x) => Object.assign({ id, date, competitions: [{ competitors: [['10', 'home', h], ['2', 'away', a]].map(([i, homeAway, v]) => ({ homeAway, team: { id: i }, score: v == null ? undefined : { displayValue: String(v) } })) }] }, x);
    return tsClean([ev('350804110', '2015-08-04T23:05Z', 13, 3), ev('400655444', '2015-08-04T23:05Z', 13, 3), // le même match, deux numéros
      ev('260818202', '2006-08-18T17:05Z', 4, 12), ev('260818302', '2006-08-19T00:05Z', 11, 14), ev('401000001', '2024-05-01T17:00Z', 3, 2), ev('401000002', '2024-05-01T21:00Z', 3, 2), // deux vrais matchs le même jour, une fois au même score
      ev('401000003', '2027-05-01T17:00Z'), ev('401000004', '2027-05-01T21:00Z'), ev('401000005', '2024-04-01T17:00Z', 1, 0, { seasonType: { type: 1 } })], false).map(e => e.id); });
  expect(r).toEqual(['350804110', '260818202', '260818302', '401000001', '401000002', '401000003', '401000004']);
  // la WNBA rend les playoffs avec la saison régulière : ils sont classés playoffs
  expect(await page.evaluate(() => [2, 3].map(type => tsEv({ id: '40100000' + type, date: '2023-10-15T19:00Z', seasonType: { type }, competitions: [{ notes: [{ headline: 'WNBA Finals - Game 3' }], status: { type: { state: 'post' } }, competitors: ['9', '17'].map((id, i) => ({ id, homeAway: i ? 'away' : 'home', team: { id }, score: { displayValue: '80' } })) }] }, 'wnba', false).po || false))).toEqual([false, true]);
});

test('les tirs au but, les tournois d’été écartés, pas de bouton pour les sélections ni les sports individuels', async ({ page }) => {
  await boot(page); await homeReady(page);
  const r = await page.evaluate(ev => { const g = tsEv(ev, 'l1', false); g.y = 2025; const t = rvTies([g], { a: '160', b: '176' }, null)[0];
    return { so: g.so, x: rvX(g, '160'), n: wkRes(g, '160'), w: t.w, t: t.t, am: ['club.friendly', 'global.champs_cup', 'esp.joan_gamper', 'friendly.emirates_cup'].every(s => RV_AM.test(s)), no: ['eng.1', 'uefa.champions', 'fra.super_cup', 'uefa.super_cup'].some(s => RV_AM.test(s)),
      nat: rvBtn('wc', '478', 'wc', '202'), f1: rvOk('f1'), de: [['PSG', 'l1'], ['Marseille', 'l1'], ['Auxerre', 'l1'], ['Real Madrid', 'll'], ['Celtics', 'nba'], ['Heat', 'nba'], ['Avalanche', 'nhl']].map(([short, lk]) => rvDe({ short }, lk)) }; }, F.tab[0]);
  expect(r).toEqual({ so: { 160: 4, 176: 1 }, x: 'tirs au but 4-1', n: 'N', w: 'a', t: '4-1 aux tirs au but', am: true, no: false, nat: '', f1: false,
    de: ['du PSG', 'de Marseille', 'd’Auxerre', 'du Real Madrid', 'des Celtics', 'du Heat', 'de l’Avalanche'] });
});

test('les tours des playoffs écrits par ESPN de 2005 à 2026, ligue par ligue', async ({ page }) => {
  await boot(page); await homeReady(page);
  const T = [['nba', 'EASTERN CONFERENCE 1ST ROUND - GAME 4', 2013, '1er tour'], ['nba', 'East Semifinals - Game 4', 2025, 'Demi-finale de conférence'], ['nhl', 'EASTERN CONFERENCE QUARTERFINALS - GAME 7', 2011, 'Quart de finale de conférence'], ['mlb', 'ALWC - GAME 1', 2025, 'Wild card'], ['mlb', 'ALDS - GAME 4', 2018, 'Série de division'],
    ['wnba', 'WNBA Semifinals - Game 1', 2024, 'Demi-finale'], ['wnba', 'EASTERN CONFERENCE SEMIFINALS - GAME 1', 2012, 'Demi-finale de conférence'], ['wnba', 'WNBA Finals - Game 3', 2023, 'Finale'], ['wnba', 'SECOND ROUND', 2017, '2e tour'],
    ['ncaa', "MEN'S BASKETBALL CHAMPIONSHIP - MIDWEST REGION - ELITE 8", 2018, 'Quart de finale'], ['ncaa', "MEN'S BASKETBALL CHAMPIONSHIP - SOUTH REGION - 3rd ROUND", 2014, '2e tour'], ['ncaa', "MEN'S BASKETBALL CHAMPIONSHIP - SOUTH REGION - 2nd ROUND", 2018, '2e tour'],
    ['ncaa', "Men's Basketball Championship - National Championship", 2024, 'Finale'], ['ncaa', 'NIT - 1st Round', 2023, 'NIT, 1er tour'], ['ncaa', 'EAST REGION AT PHILADELPHIA', 2006, 'Tournoi NCAA']];
  expect(await page.evaluate(T => T.map(([lk, note, y]) => ssPoRd({ lk }, { lk, note, po: true, date: +new Date(y + '-04-20T18:00Z') })), T)).toEqual(T.map(t => t[3]));
});

for (const [w, h] of [[320, 700], [1180, 900]]) test(`${w} px : rien ne déborde`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await open(page, LM);
  expect(await page.evaluate(() => { const p = document.querySelector('#page'); return p.scrollWidth - p.clientWidth; })).toBeLessThanOrEqual(0);
  // les deux boîtes sont lues dans la même image : la page glisse encore 0,3 s à l'ouverture, et deux lectures de suite la trouvent à deux endroits
  if (w > 900) { const [a, b] = await page.evaluate(() => ['rvfr', 'rvti'].map(i => { const r = document.querySelector(`#page section[aria-labelledby="${i}"]`).getBoundingClientRect(); return { x: r.x, d: r.right }; })); expect(b.x).toBeGreaterThan(a.d); }
});
