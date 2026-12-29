/* « La grille de ta soirée » (n° 4 de la liste du 28 décembre 2026) : les matchs de tes suivis sur une ligne du temps, à ton heure.
   Horloge figée : jeudi 17 décembre 2026, 18 h 18 en Guadeloupe. */
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// des matchs fabriqués, posés dans la journée lue : [compétition, équipe à domicile, à l'extérieur, début, état]
const put = (page, L) => page.evaluate(L => {
  const tm = k => { const T = TEAMS[k]; return T ? { id: T.espn, short: { nyk: 'Knicks', bos: 'Celtics' }[k] || T.name, name: T.name, abbr: k.toUpperCase(), logo: T.logo || '', score: '', color: T.col || '' } : { id: 'x' + k, short: k, name: k, abbr: k.slice(0, 3).toUpperCase(), logo: '', score: '' }; };
  for (const o of [-1, 0, 1, 2, 3]) D.days[ymd(dayOf(o))] = { key: ymd(dayOf(o)), games: [], at: now() + 9e9, ko: [], lAt: {} };
  D.nx = {}; D.extra = {};
  D.days[ymd(dayOf(0))].games = L.map(([lk, h, a, at, state], i) => ({ id: '90' + i, lk, sport: LEAGUES[lk].sport, date: Date.parse(at), state: state || 'pre', stName: 'STATUS_SCHEDULED', short: '', clock: '', period: state === 'in' ? 1 : 0, home: tm(h), away: tm(a), details: [], venue: '', tv: '' }));
}, L);
const grid = async (page, d = 0) => { await page.evaluate(d => { grLoad = async p => { p.rdy = p.d; }; grOpen(d); }, d); await expect(page.locator('#page .mphd h1')).toContainText('La grille de ta'); };
const pct = (loc, k) => loc.evaluate((e, k) => parseFloat(e.style[k]), k);

test('onglet Matchs et Pour toi : le bouton ouvre la grille ; tes équipes d’abord, puis chaque compétition avec son diffuseur, aucun score', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:nyk', 'L:nba', 'L:nhl', 'L:nfl'] } }); await homeReady(page);
  await page.click('#nav [data-act="go"][data-v="games"]');
  const b = page.locator('#v-games [data-act="gr-open"]'); await expect(b).toContainText('La grille de ta soirée'); await expect(b).toContainText(/\d+ matchs de tes suivis, de \d\d:\d\d à\s\d\d:\d\d/);
  await b.click(); await expect(page.locator('#page .mphd .eyebrow')).toHaveText('jeudi 17 décembre');
  await expect(page.locator('#page .grr').first()).toBeVisible();
  const heads = await page.locator('#page .grh').allInnerTexts(); expect(heads.some(h => /^NBA\nbeIN Sports et NBA League Pass$/.test(h))).toBe(true);
  // par compétition : les débuts se suivent ; chaque barre commence à l'heure écrite
  const R = await page.evaluate(() => { const its = grItems(0).filter(x => !x.done), sc = grScale(its); return [...document.querySelectorAll('#page .grr')].map(r => { const x = its.find(i => i.id === r.dataset.id); return { h: r.querySelector('.h b').textContent, w: fmtT(x.a), l: parseFloat(r.querySelector('.tk i').style.left), e: +sc.x(x.a), z: parseFloat(r.querySelector('.tk i').style.width), y: +(sc.x(x.b) - sc.x(x.a)).toFixed(2) }; }); });
  expect(R.length).toBeGreaterThan(2); for (const r of R) { expect(r.h).toBe(r.w); expect(r.l).toBeCloseTo(r.e, 1); expect(r.z).toBeCloseTo(r.y, 1); }
  for (const t of await page.locator('#page .grr').allInnerTexts()) expect(t).not.toMatch(/\d+\s*[–-]\s*\d+/);
  await expect(page.locator('#page .mpw > .bxs')).toContainText('La fin est une estimation FanSight');
  await page.locator('#page .grr').first().click(); await expect(page.locator('#match')).toBeVisible();
});

test('deux de tes équipes en même temps : la phrase, la durée commune et le moment le plus chargé', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'C:nyk', 'C:bos', 'L:nba'] } }); await homeReady(page);
  await put(page, [['pl', 'liv', 'Leeds', '2026-12-18T00:00:00Z'], ['nba', 'nyk', 'Jazz', '2026-12-18T00:30:00Z'], ['nba', 'bos', 'Bulls', '2026-12-18T02:30:00Z'], ['nba', 'Hawks', 'Heat', '2026-12-18T00:30:00Z'], ['nhl', 'Jets', 'Kings', '2026-12-18T00:30:00Z']]);
  await grid(page);
  const li = page.locator('#page .grp li'); const fc = '\u00a0';
  await expect(li.nth(0)).toHaveText(`Liverpool et Knicks se chevauchent pendant environ 1${fc}h${fc}25, à partir de 20:30.`); // 20 h à 21 h 55, 20 h 30 à 23 h
  await expect(li.nth(1)).toHaveText(`Knicks et Celtics se chevauchent pendant environ 30${fc}min, à partir de 22:30.`);
  await expect(li.nth(2)).toHaveText('Le moment le plus chargé : 3 matchs en même temps vers 20:30.');
  await expect(page.locator('#page .grr')).toHaveCount(4); // la NHL n'est pas suivie
  await expect(page.locator('#page .grh').first()).toHaveText('Tes favoris'); await expect(page.locator('#page .grr').first()).toContainText('Premier League · Canal+');
  // les couleurs : celle de ton équipe, gris neutre pour les autres
  const c = await page.locator('#page .grr .tk i').evaluateAll(L => L.map(e => e.className)); expect(c.slice(0, 3).every(x => /^(l|r)$/.test(x))).toBe(true); expect(c[3]).toBe('');
});

test('la soirée va de 5 h à 5 h : un match de 1 h du matin reste avec sa soirée ; l’un après l’autre, la grille le dit', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:nyk', 'C:bos'] } }); await homeReady(page);
  await put(page, [['nba', 'nyk', 'Jazz', '2026-12-18T00:00:00Z'], ['nba', 'bos', 'Bulls', '2026-12-18T05:00:00Z'], ['nba', 'nyk', 'Heat', '2026-12-18T10:00:00Z']]); // 20 h, 1 h, 6 h
  await grid(page);
  await expect(page.locator('#page .grr .h b')).toHaveText(['20:00', '01:00']); await expect(page.locator('#page .grp li')).toHaveText(['Tes équipes jouent l’une après l’autre : aucun de leurs matchs ne se chevauche.']);
  await page.click('#page [data-act="gr-day"][data-d="1"]'); await expect(page.locator('#page .grr .h b')).toHaveText(['06:00']); await expect(page.locator('#page .mphd h1')).toHaveText('La grille de ta journée');
  await page.click('#page [data-act="gr-day"][data-d="2"]'); await expect(page.locator('#page .lhempty')).toContainText('Aucun match');
  // à 1 h 30 du matin, la soirée en cours est celle de la veille
  await page.clock.setFixedTime(new Date('2026-12-18T05:30:00Z'));
  expect(await page.evaluate(() => [grOff(), grLab(grOff()), new Date(grBounds(grOff())[0]).getDate(), grLab(0), grItems(-1).map(x => fmtT(x.a))])).toEqual([-1, 'Cette nuit', 17, 'Aujourd’hui', ['20:00', '01:00']]);
});

test('les matchs terminés se replient ; un match en direct qui dure s’étire jusqu’à maintenant ; reportés et sans heure écartés', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:nyk', 'C:bos', 'C:liv'], spoiler: {} } }); await homeReady(page);
  await put(page, [['pl', 'liv', 'Leeds', '2026-12-17T16:00:00Z', 'post'], ['nba', 'nyk', 'Jazz', '2026-12-17T19:00:00Z', 'in'], ['nba', 'bos', 'Bulls', '2026-12-18T00:00:00Z'], ['nba', 'bos', 'Heat', '2026-12-18T01:00:00Z'], ['nba', 'bos', 'Nets', '2026-12-18T02:00:00Z']]);
  await page.evaluate(() => { const G = D.days[ymd(dayOf(0))].games; G[3].stName = 'STATUS_POSTPONED'; G[4].tba = true; });
  await grid(page);
  await expect(page.locator('#page .grr')).toHaveCount(2); await expect(page.locator('#page .grr').first()).toContainText('En direct');
  expect(await page.evaluate(() => { const x = grItems(0).find(i => i.lv); return Math.round((x.b - now()) / 60000); })).toBe(10); // 15 h + 2 h 30 est déjà passé à 18 h 18
  await expect(page.locator('#page .grb')).toHaveClass(/\bon\b/); // le repère de l'heure qu'il est
  await page.click('#page [data-act="gr-dn"]'); await expect(page.locator('#page .grr')).toHaveCount(3); await expect(page.locator('#page .grr.dn')).toContainText('Terminé');
  await page.click('#page [data-act="gr-dn"]'); await expect(page.locator('#page .grr')).toHaveCount(2);
});

test('Formule 1 suivie : la séance du jour, sur la durée de son format', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['L:f1', 'C:nyk'] } }); await homeReady(page);
  await put(page, [['nba', 'nyk', 'Jazz', '2026-12-18T00:00:00Z']]);
  await page.evaluate(() => { F1.gp = [{ id: '777', name: 'Grand Prix d’essai', ses: [{ id: '1', t: 'Race', lab: 'Course', sh: 'Course', date: Date.parse('2026-12-17T23:00:00Z'), state: 'pre', done: false, cx: false, res: [] }] }]; });
  await grid(page);
  const r = page.locator('#page .grr[data-act="f1-gp"]'); await expect(r).toContainText('Grand Prix d’essai'); await expect(r).toContainText('Course'); await expect(r).toContainText('19:00');
  expect(await page.evaluate(() => { const x = grItems(0).find(i => i.f1); return (x.b - x.a) / 60000; })).toBe(120);
});

for (const w of [320, 1180]) test.describe(`${w} px`, () => {
  test.use({ viewport: { width: w, height: 820 } });
  test('rien ne déborde, aucun nom coupé ; sur grand écran la barre est à droite du nom', async ({ page }) => {
    await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:nyk', 'L:nba', 'L:nhl', 'L:nfl', 'L:pl'] } }); await homeReady(page); await page.evaluate(() => grOpen(0)); await expect(page.locator('#page .grr').first()).toBeVisible();
    expect(await page.evaluate(() => { const p = document.querySelector('#page'); return p.scrollWidth - p.clientWidth; })).toBeLessThanOrEqual(0);
    expect(await page.locator('#page .grr .x b').evaluateAll(L => L.filter(e => e.scrollWidth > e.clientWidth + 1).length)).toBe(0);
    const [n, t] = await page.locator('#page .grr').first().evaluate(r => [r.querySelector('.i').getBoundingClientRect(), r.querySelector('.tk').getBoundingClientRect()].map(b => ({ l: b.left, r: b.right, t: b.top, b: b.bottom })));
    if (w > 700) expect(t.l).toBeGreaterThan(n.r); else expect(t.t).toBeGreaterThanOrEqual(n.b);
  });
});
