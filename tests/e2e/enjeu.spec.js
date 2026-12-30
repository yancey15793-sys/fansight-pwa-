import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';
import { method } from '../support/match.js';

// Liste du 29 décembre 2026, n° 2 : « L'enjeu du match » (fonctions `ej…`), dans l'avant-match : la place de chaque équipe après une victoire,
// un nul ou une défaite. Classements figés, ceux d'ESPN : la Premier League du 29 décembre 2026, le Brésil du 20 novembre, la Ligue des champions
// après six journées, la NBA et la NHL des données figées (17 décembre, 18:18 en Guadeloupe).
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures'); const rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const PL = rd('enjeu/pl-2026-12-29.json'), BSA = rd('course/bresil-2026-11-20.json'), UCL = rd('ce-soir/ucl.json');
const box = page => page.locator('#match .ejbx');
const start = async (page, { fav = FAVS, spoiler = {}, header = { season: { type: 2 } } } = {}) => {
  await page.route(/\/summary\?/, r => r.fulfill({ json: { header } })); await boot(page, { store: { onboarded: true, spo0: 1, spoiler, fav } }); await homeReady(page);
};
// un match inventé entre deux équipes d'un classement figé, avec les autres matchs de la ligue ; heures : à partir de maintenant
const play = (page, lk, entries, h, a, { hours = 24, more = [], slug } = {}) => page.evaluate(([lk, entries, h, a, hours, more, slug]) => {
  D.stand[lk] = { at: now() + 1e12, groups: [{ name: '', entries }], season: null, dyear: 0 }; const T = id => { const t = entries.find(e => e.team.id === id).team; return { team: { id, displayName: t.displayName, shortDisplayName: t.shortDisplayName, abbreviation: t.abbreviation }, score: '0' }; };
  const mk = (id, h, a, hrs, name = 'STATUS_SCHEDULED') => normGame({ id, date: new Date(now() + hrs * 3600000).toISOString(), season: slug ? { slug } : undefined, status: { type: { state: 'pre', name } }, competitions: [{ id, date: new Date(now() + hrs * 3600000).toISOString(), status: { type: { state: 'pre', name } }, competitors: [{ homeAway: 'home', ...T(h) }, { homeAway: 'away', ...T(a) }] }] }, lk);
  const g = mk('9900', h, a, hours); D.extra[g.id] = g; AF.g[lk] = { at: now() + 1e12, gs: [g, ...more.map((m, i) => mk('99' + (10 + i), m[0], m[1], m[2], m[3]))] }; if (UI.match) renderMatch(); else openMatch(g.id); // un seul match ouvert à la fois : fermer puis rouvrir ferait reculer l'historique
}, [lk, entries, h, a, hours, more, slug]);
// les cases d'un résultat : [place et mouvement, note] par équipe
const cells = page => box(page).locator('.ejo').evaluateAll(l => l.map(o => [o.querySelector('small').textContent, ...[...o.querySelectorAll('.ejp')].map(c => [...c.children].map(x => x.textContent).join(' · '))]));
const says = page => box(page).locator('.ejs p').allTextContents().then(l => l.map(t => t.replace(/\u00a0/g, ' ')));

test('Premier League : trois résultats, la place de chaque club, la zone et les phrases', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); await start(page, { fav: [...FAVS, 'C:lee'] });
  await play(page, 'pl', PL, '306', '357', { more: [['367', '331', 24], ['368', '382', 25], ['359', '364', 90]] }); // Hull - Leeds
  await expect(box(page).locator('h2')).toHaveText('L’enjeu du match'); await expect(box(page).locator('.ejt')).toHaveText([/Hull9e · 25 pts$/, /Leeds6e · 27 pts$/]);
  expect(await cells(page)).toEqual([
    ['Victoire de Hull', '6e · ▲ 3 · 5e dès 3 buts d’écart', '7e · ▼ 1'],
    ['Match nul', '8e · ▲ 1', '5e ou 6e · Selon les buts marqués'],
    ['Victoire de Leeds', '9e · 10e dès 4 buts d’écart', '4e · ▲ 2']]);
  expect((await says(page)).sort()).toEqual(['Une victoire ferait entrer Leeds dans la zone « Ligue des champions ».', 'Une victoire ferait passer Hull devant Leeds.', 'Une victoire par au moins 3 buts d’écart ferait entrer Hull dans la zone « Ligue Europa ».']);
  await expect(box(page).locator('.ejx')).toHaveText('2 autres matchs de Premier League d’ici la fin du vendredi 18 décembre peuvent encore changer ces places.');
  await expect(box(page).locator('.lhleg')).toHaveText('Ligue des champions'); await expect(box(page).locator('.ejp.zc-cl')).toHaveText('4e▲ 2'); await expect(box(page).locator('.ejp.eq b')).toHaveText(['9e']); // une place inchangée est en gris
  await expect(await method(box(page))).toContainText('Places données pour un but d’écart. Aucune projection.');
  // juste après le coup d'envoi, avant le stade ; toucher un club ouvre sa page
  const h = await page.locator('#match .amb').evaluateAll(l => l.map(s => s.getAttribute('aria-labelledby'))); expect(h.indexOf('am-ej')).toBe(1);
  await box(page).locator('.ejt').first().click(); await expect(page.locator('#page')).toContainText('Hull'); expect(errs).toEqual([]);
});

test('chaque place annoncée est celle que donne le score, pour toutes les affiches de Premier League', async ({ page }) => {
  await start(page);
  const bad = await page.evaluate(PL => { const en = PL.map(e => ({ e, x: ejRow(e) })), r = en.map(o => o.x), seg = ejSegs('pl', en.map(o => o.e), true), X = { lk: 'pl', soc: true, dv: {} }; const bad = []; const f = (x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf;
    for (const T of r) for (const O of r) if (T !== O) for (const [p, q] of [['V', 'D'], ['N', 'N'], ['D', 'V']]) { const c = ejCell(X, { T, r, seg }, { [T.id]: p, [O.id]: q });
      for (let a = 0; a < 7; a++) for (let d = 0; d < 7; d++) { if ((a > d ? 'V' : a < d ? 'D' : 'N') !== p) continue; const m = Math.abs(a - d); if (m > 1 && !(c.st && m === c.st.m)) continue; const w = m > 1 ? c.st : c;
        const z = r.map(x => x === T ? { ...x, pts: x.pts + (a > d ? 3 : a === d ? 1 : 0), gd: x.gd + a - d, gf: x.gf + a } : x === O ? { ...x, pts: x.pts + (a < d ? 3 : a === d ? 1 : 0), gd: x.gd + d - a, gf: x.gf + d } : x); const me = z.find(x => x.id === T.id);
        const lo = z.filter(x => x !== me && f(x, me) < 0).length + 1, hi = lo + z.filter(x => x !== me && !f(x, me)).length; if (lo < w.lo || hi > w.hi) bad.push([T.name, O.name, a, d, lo, hi, w.lo, w.hi]); } } return bad; }, PL);
  expect(bad).toEqual([]);
});

test('fin de saison : un titre, une relégation, ce qui serait décidé pour de bon', async ({ page }) => {
  await start(page, { fav: [...FAVS, 'L:bsa'] });
  await play(page, 'bsa', BSA, '2029', '819'); await expect(box(page)).toBeVisible(); // Palmeiras (73 pts) - Flamengo (79 pts), trois matchs à jouer
  expect((await says(page))[0]).toBe('Une victoire sacrerait Flamengo champion.'); await expect(await method(box(page))).toContainText('à égalité, les victoires, la différence de buts'); await expect(box(page).locator('.ejx')).toHaveCount(0);
  await play(page, 'bsa', BSA, '4936', '3458'); await expect(box(page).locator('.ejt').first()).toContainText('Remo'); // Remo : 32 points, trois matchs, le 16e en a 40
  expect((await says(page))[0]).toBe('Un nul ou une défaite reléguerait Remo.');
});

test('NBA : la conférence, une égalité nommée, le play-in ; NHL : la division et la prolongation', async ({ page }) => {
  await start(page); await page.evaluate(() => openMatch('401910131')); await expect(box(page)).toBeVisible({ timeout: 20000 }); // 76ers - Mavericks
  await expect(box(page).locator('.ejt small')).toHaveText(['6e · Ouest', '2e · Est']);
  expect(await cells(page)).toEqual([['Victoire des Mavericks', '6e', '3e · ▼ 1'], ['Victoire des 76ers', '7e ou 8e · À égalité avec les Trail Blazers', '2e']]);
  expect(await says(page)).toEqual(['Une défaite ferait descendre les Mavericks dans la zone « Play-in ».']); await expect(box(page).locator('.lhleg span')).toHaveText(['Playoffs', 'Play-in']);
  await expect(await method(box(page))).toContainText('Les règles de départage de la ligue ne sont pas appliquées.');
  await page.evaluate(() => closeMatch()); await expect(page.locator('#match')).not.toHaveClass(/\bon\b/); await page.waitForTimeout(500); await page.evaluate(() => openMatch('401892950')); await expect(box(page).locator('.ejt small')).toHaveText(['8e · Atlantique', '5e · Métropolitaine'], { timeout: 20000 }); // Capitals - Red Wings
  expect(await cells(page)).toEqual([['Victoire des Red Wings', '8e', '5e · 4e si défaite en prolongation'], ['Victoire des Capitals', '8e', '3e · ▲ 2']]);
  expect(await says(page)).toEqual(['Une victoire ferait entrer les Capitals dans la zone « Playoffs ».']);
});

test('la boîte n’apparaît que si son calcul tient', async ({ page }) => {
  await start(page); const no = async (lk, en, h, a, o) => { await play(page, lk, en, h, a, o); await expect(page.locator('#match .amb').first()).toBeVisible(); await expect(box(page)).toHaveCount(0); };
  await no('pl', PL, '306', '357', { more: [['357', '331', 3]] }); // Leeds joue encore avant : tout peut changer
  await no('pl', PL, '306', '357', { hours: 24 * 8 }); // trop loin
  await no('pl', PL.map(e => ({ ...e, stats: e.stats.map(s => s.name === 'gamesPlayed' ? { ...s, displayValue: '2' } : s) })), '306', '357'); // trop tôt dans la saison
  await no('pl', PL.map(e => ({ ...e, stats: e.stats.map(s => s.name === 'gamesPlayed' ? { ...s, displayValue: '38' } : s) })), '306', '357'); // saison finie
  await play(page, 'pl', PL, '306', '357'); await expect(box(page)).toBeVisible(); // une journée qu'ESPN n'a pas donnée avant le match : on ne sait pas qui joue entre-temps
  await page.evaluate(() => { AF.g.pl.miss = ['20261217']; renderMatch(); }); await expect(box(page)).toHaveCount(0); await page.evaluate(() => { AF.g.pl.miss = ['20261223']; renderMatch(); }); await expect(box(page)).toBeVisible();
  await play(page, 'pl', PL, '306', '357', { more: [['357', '331', 3, 'STATUS_POSTPONED']] }); await expect(box(page)).toBeVisible(); // un match reporté ne compte pas
  await expect(box(page).locator('.ejx')).toHaveCount(0); // aucun autre match ce jour-là
  expect(await page.evaluate(() => { const g = findGame('401910131'); return [ejBox({ ...g, state: 'in' }, {}), ejBox({ ...g, lk: 'wnba' }, {}), ejBox(g, { header: { season: { type: 3 } } })]; })).toEqual(['', '', '']); // en direct, WNBA, playoffs
});

test('Ligue des champions : la phase de ligue, pas les tours à élimination directe', async ({ page }) => {
  const en = UCL.children ? UCL.children[0].standings.entries : UCL.standings.entries; const id = n => en.find(e => (e.team.shortDisplayName || e.team.displayName) === n).team.id;
  await start(page, { fav: [...FAVS, 'L:ucl'] }); await play(page, 'ucl', en, id('Liverpool'), id('PSG'), { slug: 'league-phase' }); await expect(box(page)).toBeVisible();
  await expect(box(page).locator('.ejt small')).toHaveText([/^7e · \d+ pts$/, /^3e · \d+ pts$/]); await expect(box(page).locator('.ejx')).toHaveText('Les autres matchs de cette journée peuvent encore changer ces places.');
  await play(page, 'ucl', en, id('Liverpool'), id('PSG'), { slug: 'round-of-16' }); await expect(page.locator('#match .amb').first()).toBeVisible(); await expect(box(page)).toHaveCount(0);
});

test('mode sans spoiler : les places restent cachées jusqu’à « Révéler »', async ({ page }) => {
  await start(page, { spoiler: { 'L:pl': true, pl: true, 'C:lee': true, 'C:liv': true } }); await play(page, 'pl', PL, '364', '357');
  await expect(box(page)).toContainText('Classement masqué'); await expect(box(page).locator('.ejp')).toHaveCount(0);
  await box(page).getByRole('button', { name: 'Révéler' }).click(); await expect(box(page).locator('.ejp')).toHaveCount(6);
});

for (const [w, theme] of [[320, 'light'], [390, 'dark'], [1180, 'light']]) test(`rien de coupé ni de débordant à ${w} px, thème ${theme}`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 900 }); await page.emulateMedia({ colorScheme: theme }); await start(page);
  for (const [h, a] of [['349', '393'], ['331', '306']]) { await play(page, 'pl', PL, h, a); await expect(box(page)).toBeVisible();
    expect(await box(page).evaluate(b => { const r = b.getBoundingClientRect(); return [...b.querySelectorAll('*')].filter(e => e.offsetWidth && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || e.getBoundingClientRect().right > r.right + 1)).map(e => e.className || e.tagName); })).toEqual([]); }
});
