import { readFileSync } from 'node:fs';
import { test, expect, boot, homeReady, skipSplash } from '../support/fixtures.js';

// N° 8 de la liste du 28 décembre 2026 : « Ce jour-là », dans Pour toi (objet CJ, fonctions `cj…`). Les vrais matchs de Liverpool et des Knicks
// joués un 17 décembre depuis 2005, lus chez ESPN le 29 décembre 2026 (tests/fixtures/ce-jour.json, avec quelques autres matchs par saison, dont
// ses plus larges victoires, et les résumés de quatre matchs, réduits aux champs utiles). Comptés à part, en Python : 4 pour Liverpool, 8 pour les Knicks. L'horloge des tests est
// au jeudi 17 décembre 2026.
const F = JSON.parse(readFileSync(new URL('../fixtures/ce-jour.json', import.meta.url)));
const CORS = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
const FAV = ['C:liv', 'C:nyk', 'L:pl', 'L:nba'];
// les saisons passées (fs-idx) et les résumés ; bad : ESPN ne répond pas
async function net(page, { bad = false } = {}) {
  const o = { idx: 0, bad };
  await page.route(/site\.api\.espn\.com\/.*[?&]fs-idx=1/, r => { o.idx++; if (o.bad) return r.fulfill({ status: 500, headers: CORS, body: '{}' });
    const u = new URL(r.request().url()), q = u.searchParams, id = /teams\/(\d+)\//.exec(u.pathname)[1]; return r.fulfill({ status: 200, headers: CORS, body: JSON.stringify({ events: (F[id] || {})[q.get('season') + (q.get('seasontype') ? '&seasontype=' + q.get('seasontype') : '')] || [] }) }); });
  await page.route(/\/summary\?event=(\d+)/, r => { const j = F.sum[/event=(\d+)/.exec(decodeURIComponent(r.request().url()))[1]]; return j ? r.fulfill({ status: 200, headers: CORS, body: JSON.stringify(j) }) : r.fallback(); });
  return o;
}
// une ligne de « Tes rendez-vous » depuis l'audit du 29 décembre 2026 : l'année et le score, le souvenir entier d'un geste
const line = page => page.locator('#v-home section[aria-labelledby="ptrdv"] [data-act="pt-o"][data-k="cj"]');
const box = page => page.locator('#v-home section[aria-labelledby="ptrdv"] .knf');
const open = async (page, t = 5000) => { await expect(line(page)).toBeVisible({ timeout: t }); if (await line(page).getAttribute('aria-expanded') === 'false') await line(page).click(); await expect(line(page)).toHaveAttribute('aria-expanded', 'true'); };
const fill = page => page.evaluate(async () => { clearTimeout(CJ.t); CJ.t = 1; cjFill(); while (CJ.busy) await new Promise(r => setTimeout(r, 50)); });

test('la première fois, les saisons sont lues ; ensuite la boîte est là dès l’ouverture, sans rien relire', async ({ page }) => {
  const o = await net(page); await boot(page, { store: { onboarded: true, fav: FAV } }); await homeReady(page);
  await expect(line(page)).toBeVisible({ timeout: 25000 }); // d'elle-même, quelques secondes après l'accueil
  await page.waitForFunction(() => !CJ.busy && CJ.rd === 2); expect(o.idx).toBe(21 + 21 * 2 + 7); // Liverpool, puis les Knicks (saison, playoffs, play-in depuis 2020)
  const b = box(page);
  await expect(line(page)).toHaveText('2014Bournemouth 1\u00a0–\u00a03 LiverpoolCe jour-là, il y a 12 ans'); await expect(b.locator('.cjgo')).toHaveCount(0); // l'essentiel sans rien ouvrir
  await open(page); await expect(line(page)).toBeFocused(); await expect(b.locator('.cjy')).toHaveText('17 décembre2014');
  await expect(b.locator('.cjt b')).toHaveText(['Bournemouth', 'Liverpool']); await expect(b.locator('.cjs b')).toHaveText('1 – 3'); await expect(b.locator('.cjt').first()).toHaveClass(/lose/);
  await expect(b.locator('.cjc')).toHaveText('Coupe de la Ligue anglaise · Quart de finale');
  await expect(b.locator('.cjp')).toHaveText(["Dan Gosling 57'", "Raheem Sterling 20', 51' · Lazar Markovic 27'"]); // « penalty area » n'est pas un penalty
  await expect(b.locator('.cjv')).toHaveText(/^Vitality Stadium, 11\s347 spectateurs$/);
  await expect(b.locator('.bxs')).toHaveText('Choisi par FanSight parmi 12 matchs de tes clubs depuis 2005 : les finales d’abord, puis les victoires marquantes. Source : ESPN, qui donne aux stades leur nom actuel.');
  await page.reload(); await skipSplash(page); await homeReady(page); await expect(line(page)).toContainText('Bournemouth 1'); await expect(line(page)).toHaveAttribute('aria-expanded', 'false');
  await page.evaluate(() => cjFill()); await page.waitForFunction(() => !CJ.busy); expect(o.idx).toBe(70);
});

test('« Un autre » : le meilleur souvenir de chaque club, puis les suivants ; la carte ouvre le match', async ({ page }) => {
  await net(page); await boot(page, { store: { onboarded: true, fav: FAV, spoiler: { all: true }, spo0: 1 } }); await homeReady(page); await fill(page); await open(page);
  const b = box(page), nx = b.getByRole('button', { name: 'Un autre souvenir' }); await expect(b.locator('.cjy b')).toHaveText('2014');
  await nx.click(); await expect(b.locator('.cjy b')).toHaveText('2019'); await expect(b.locator('.cjs b')).toHaveText('120 – 143'); await expect(b.locator('.cjp')).toHaveText(['T. Young 42 pts, 4 reb, 8 pd', 'R. Barrett 27 pts, 6 reb, 1 pd']);
  await nx.click(); await expect(b.locator('.cjy b')).toHaveText('2017'); await expect(b.locator('.cjs b')).toHaveText('0 – 4'); // une saison passée n'est jamais masquée
  for (let i = 0; i < 4; i++) await nx.click(); await expect(b.locator('.cjy b')).toHaveText('2014'); // six souvenirs, puis le premier revient
  await b.locator('.cjgo').click(); await expect(page.locator('#match')).toContainText('Bournemouth'); expect(await page.evaluate(() => UI.match)).toBe('409222');
});

test('les clubs pas encore lus sont dits ; un club retiré s’en va, de l’accueil et du stockage', async ({ page }) => {
  await net(page); await boot(page, { store: { onboarded: true, fav: ['C:liv', 'C:nyk', 'C:rma', 'L:pl'] } }); await homeReady(page); await fill(page); await open(page);
  await expect(box(page).locator('.bxs')).toContainText('depuis 2005 (2 de tes 3 clubs lus pour l’instant)');
  await page.evaluate(async () => { setFav(['C:nyk', 'L:pl']); renderHome(); await cjLoad(); });
  await expect(box(page).locator('.cjy b')).toHaveText('2019'); await expect(box(page).locator('.bxs')).toContainText('parmi 8 matchs');
  await page.evaluate(() => { CJ.left = 1; }); await fill(page);
  expect(await page.evaluate(() => new Promise(res => { const r = CJ.db.transaction('j').objectStore('j').getAllKeys(); r.onsuccess = () => res([...new Set(r.result.map(k => k.split('|')[0]))]); }))).toEqual(['nyk']);
});

test('rien à montrer, pas de boîte : une date sans match, ESPN muet, une sélection ou un pilote', async ({ page }) => {
  const o = await net(page, { bad: true }); await boot(page, { store: { onboarded: true, fav: FAV } }); await homeReady(page); await fill(page);
  await expect(line(page)).toHaveCount(0); expect(await page.evaluate(() => cjGet(['liv|~', 'nyk|~']))).toEqual([null, null]); // rien n'est gardé : l'app réessaiera
  o.bad = false; await page.clock.setFixedTime(new Date('2027-07-14T18:00:00Z')); await page.evaluate(() => { CJ.left = 2; }); await fill(page);
  await page.evaluate(async () => { CJ.day = ''; await cjLoad(); renderHome(); }); await expect(line(page)).toHaveCount(0); expect(await page.evaluate(() => CJ.rd)).toBe(2);
  expect(await page.evaluate(() => { const k = S.clubs; S.clubs = ['fr', 'f1:ver'].filter(x => TEAMS[x]).concat(Object.keys(TEAMS).filter(x => LEAGUES[TEAMS[x].l] && LEAGUES[TEAMS[x].l].nat).slice(0, 2)); const r = cjClubs(); S.clubs = k; return r; })).toEqual([]);
});

test('ce qu’on dit d’un match, d’après sa seule saison', async ({ page }) => {
  await boot(page); await homeReady(page);
  const r = await page.evaluate(() => {
    const T = (id, name, score, ha) => ({ id, name, short: name, score: String(score), ha, winner: false });
    const m = (i, x, y, o = {}) => Object.assign({ id: 'z' + i, lk: 'l1', slug: 'fra.1', sport: 'soccer', state: 'post', stName: 'STATUS_FULL_TIME', date: Date.UTC(2012, 7, 1 + i * 7, 18), home: T('160', 'PSG', x, 'home'), away: T('9', 'Nice', y, 'away') }, o);
    const say = (gs, lk, id) => { const F = cjFacts(gs, lk, id); return gs.map(g => (F.get(g.id) || {}).t || ''); };
    const cup = { slug: 'fra.coupe_de_france', lk: 'cdf', rd2: 'Finale' };
    const nb = (i, x, y, note) => ({ id: 'n' + i, lk: 'nba', sport: 'basketball', state: 'post', stName: 'STATUS_FINAL', date: Date.UTC(2010, 5, 1 + i, 23), home: T('13', 'Lakers', x, 'home'), away: T('2', 'Celtics', y, 'away'), po: true, note });
    const A = [m(0, 1, 0), m(1, 2, 0), m(2, 1, 0), m(3, 2, 1), m(4, 3, 0), m(5, 5, 0), m(6, 0, 1), m(7, 4, 4)];
    return { a: say(A, 'l1', '160'), pasFini: say(A.concat(m(9, '', '', { state: 'pre' })), 'l1', '160'),
      fin: say([m(0, 1, 1), m(40, 2, 1, cup)], 'l1', '160')[1], tab: say([m(0, 1, 1), m(40, 1, 1, Object.assign({ so: { 160: 6, 9: 5 } }, cup))], 'l1', '160')[1], deux: say([m(0, 1, 1), m(40, 1, 0, cup), m(41, 1, 0, cup)], 'l1', '160').slice(1),
      nba: say([nb(0, 102, 89, 'NBA FINALS - GAME 1'), nb(16, 83, 79, 'NBA FINALS - GAME 7')], 'nba', '13'), perdu: say([nb(0, 102, 89, 'NBA FINALS - GAME 1'), nb(16, 83, 79, 'NBA FINALS - GAME 7')], 'nba', '2')[1] };
  });
  expect(r.a).toEqual(['', '', '', '', 'La 5e victoire de suite du PSG en Ligue 1 cette saison-là.', 'La plus large victoire du PSG en Ligue 1 cette saison-là.', 'Défaite après 6 victoires de suite en Ligue 1.', 'Le match le plus riche du PSG en Ligue 1 cette saison-là : 8 buts.']);
  expect(r.pasFini.slice(5, 8)).toEqual(['La 6e victoire de suite du PSG en Ligue 1 cette saison-là.', 'Défaite après 6 victoires de suite en Ligue 1.', '']); // saison pas finie : aucun record
  expect(await page.evaluate(() => [isPen('goal', 'hits a right footed shot from the centre penalty area'), isPen('goal', 'shot from outside the penalty box'), isPen('penalty---scored', ''), isPen('goal', 'converts the penalty with a left footed shot')])).toEqual([false, false, true, true]);
  expect([r.fin, r.tab, r.deux, r.nba, r.perdu]).toEqual(['Finale gagnée.', 'Finale gagnée aux tirs au but.', ['', ''], ['', 'Le match du titre.'], 'Finale perdue.']);
});

test('l’en-tête d’un match américain dit sa vraie phase, d’après ESPN', async ({ page }) => {
  await boot(page); await homeReady(page);
  const T = [['nba', 'basketball', 3, 'NBA FINALS - GAME 7', 0, 'Finale, match 7'], ['nba', 'basketball', 3, 'East Finals - Game 6', 0, 'Finale de conférence, match 6'], ['nba', 'basketball', 2, undefined, 0, 'Saison régulière'], ['nba', 'basketball', 5, undefined, 0, 'Play-in'],
    ['nfl', 'football', 3, 'Super Bowl LVIII', 5, 'Super Bowl'], ['nfl', 'football', 2, undefined, 5, 'Saison régulière'], ['nhl', 'hockey', 3, 'Stanley Cup Final - Game 5', 0, 'Finale, match 5'], ['mlb', 'baseball', 3, 'World Series - Game 5', 0, 'Série mondiale, match 5'],
    ['wnba', 'basketball', 3, 'WNBA Finals - Game 5', 0, 'Finale, match 5'], ['ncaa', 'basketball', 3, "MEN'S BASKETBALL CHAMPIONSHIP - NATIONAL CHAMPIONSHIP", 4, 'Finale'], ['nba', 'basketball', 1, undefined, 0, 'Présaison'], ['nhl', 'hockey', 3, undefined, 0, 'Playoffs']];
  expect(await page.evaluate(T => T.map(([lk, sport, type, gameNote, week]) => mPhase({ lk, sport, date: Date.UTC(2024, 3, 2) }, { header: { season: { type }, gameNote, week } })), T)).toEqual(T.map(t => t[5]));
  expect(await page.evaluate(() => mPhase({ lk: 'nba', sport: 'basketball' }, null))).toBe(''); // le résumé pas encore là : rien d'affirmé
});

for (const [w, h] of [[320, 640], [1180, 820]]) test(`${w} px : rien ne déborde`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await net(page); await boot(page, { store: { onboarded: true, fav: FAV } }); await homeReady(page); await fill(page); await open(page); await expect(box(page).locator('.cjgo')).toBeVisible();
  expect(await page.evaluate(() => { const b = document.querySelector('.cjbx'), r = b.getBoundingClientRect(); return [document.documentElement.scrollWidth - innerWidth, [...b.querySelectorAll('*')].filter(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1); }).length]; })).toEqual([0, 0]);
});
