import { test, expect, boot, homeReady } from '../support/fixtures.js';

// « À voir ou pas ? » (n° 1 de la liste du 28 décembre 2026) : une note sur 10 d'un match terminé, sans le score ni le vainqueur,
// calculée par FanSight d'après le déroulé du score du résumé ESPN (fonctions `ns…`). Les matchs et leurs résumés sont fabriqués
// ici au format d'ESPN ; l'horloge des tests est au jeudi 17 décembre 2026, 18 h 18 en Guadeloupe.
const T = { 364: ['Liverpool', 'LIV'], 331: ['Brighton', 'BHA'], 373: ['Ipswich', 'IPS'], 360: ['Man United', 'MAN'], 18: ['Knicks', 'NY'], 28: ['Raptors', 'TOR'] };
const M = { // numéro : [ligue, reçoit, se déplace, buts ou paniers : [minute, 'h' ou 'a'(, points)], réglages]
  900001: ['pl', 364, 331, [[20, 'a'], [35, 'a'], [60, 'h'], [82, 'h'], [90, 'h']], { shots: 9 }],       // 3-2 renversé à la fin
  900002: ['pl', 360, 373, [[4, 'h'], [11, 'h'], [24, 'h'], [70, 'h']], { shots: 6 }],                    // 4-0 plié en vingt minutes
  900003: ['pl', 373, 331, [], { shots: 1 }],                                                              // 0-0 sans occasions
  900004: ['pl', 331, 360, [[50, 'h']], { shots: 4, hide: true }],                                         // 1-0, mais ESPN oublie le but
  900005: ['pl', 360, 331, [[50, 'h']], {}]                                                                // 1-0 sans aucune statistique
};
const count = (g, s) => g.filter(x => x[1] === s).length;
const summary = id => { const [, h, a, g, o] = M[id]; const st = v => v == null ? [] : [{ name: 'shotsOnTarget', displayValue: String(v) }];
  return { header: { id, season: { type: 2 } }, format: { regulation: { periods: 2, clock: 2700 } }, boxscore: { teams: [h, a].map(t => ({ team: { id: String(t) }, statistics: st(o.shots) })) },
    keyEvents: o.hide ? [] : g.map(([m, s], i) => ({ id: String(i), type: { text: 'Goal' }, scoringPlay: true, shootout: false, clock: { value: m * 60, displayValue: m + "'" }, period: { number: m <= 45 ? 1 : 2 }, team: { id: String(s === 'h' ? h : a) } })) }; };

async function start(page, { store = { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl'] }, ls } = {}) {
  const asked = []; // les résumés demandés à ESPN
  await page.route(/summary\?event=9000\d\d/, r => { const id = /event=(\d+)/.exec(r.request().url())[1]; asked.push(id); return r.fulfill({ json: summary(id), headers: { 'access-control-allow-origin': '*' } }); });
  await boot(page, { store, ls }); await homeReady(page);
  // les cinq matchs sont ceux d'hier, déjà lus
  await page.evaluate(([M, T]) => {
    const key = ymd(dayOf(-1)); const gs = Object.keys(M).map((id, i) => { const [lk, h, a, g] = M[id]; const n = s => g.filter(x => x[1] === s).length;
      const st = { period: 2, displayClock: "90'", type: { name: 'STATUS_FULL_TIME', state: 'post', completed: true, shortDetail: 'FT' } }; const d = new Date(dayOf(-1)); d.setHours(12 + i);
      const side = (t, ha, sc) => ({ id: String(t), homeAway: ha, score: String(sc), winner: false, team: { id: String(t), displayName: T[t][0], shortDisplayName: T[t][0], abbreviation: T[t][1], logo: '' } });
      return normGame({ id, date: d.toISOString(), name: 'x', shortName: 'x', status: st, competitions: [{ id, date: d.toISOString(), status: st, competitors: [side(h, 'home', n('h')), side(a, 'away', n('a'))] }] }, lk); });
    D.days[key] = { games: gs, at: now(), ko: [] };
  }, [M, T]);
  return asked;
}
const openPage = async page => {
  await page.click('#nav [data-act="go"][data-v="games"]'); await page.click('.days [data-act="day"][data-o="-1"]');
  await page.locator('#v-games [data-act="ns-open"]').click(); await expect(page.locator('#page .nsr').first()).toBeVisible();
};

test('le calcul : un 3-2 renversé à la fin tout en haut, un 4-0 vite plié et un 0-0 sans occasions tout en bas', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(js => Object.fromEntries(Object.entries(js).map(([id, j]) => { const x = nsPut(findGame(id), j); return [id, x && { n: x.n, w: nsWord(x.n), su: x.su, fi: x.fi, re: x.re, sp: x.sp }]; })), Object.fromEntries(Object.keys(M).map(id => [id, summary(id)])));
  expect(r[900001].w).toBe('À ne pas manquer'); expect(r[900001].fi).toBe(100); expect(r[900001].re).toBeGreaterThan(50);
  expect(r[900002].w).toBe('Tu peux passer'); expect(r[900002].fi).toBe(0); expect(r[900002].su).toBeLessThan(30);
  expect(r[900003].n).toBeLessThan(4.5);
  // le score final ne se retrouve pas, ou ESPN ne publie aucune statistique : pas de note plutôt qu'une fausse
  expect(r[900004]).toBe(0); expect(r[900005]).toBe(0);
});

test('le calcul : basket (le temps d’ESPN descend, un panier corrigé après coup), hockey et football (tirs au but), baseball (manches en plus)', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const bk = (rows, h, a) => nsTrack('basketball', { format: { regulation: { periods: 4, clock: 720 }, overtime: { clock: 300 } }, plays: rows.map(([p, c, x, y]) => ({ period: { number: p }, clock: { displayValue: c }, homeScore: x, awayScore: y })) }, '1', [h, a]);
    const nh = nsTrack('hockey', { format: { regulation: { periods: 3, clock: 1200 }, overtime: { clock: 300 } }, header: { season: { type: 2 } }, plays: [[1, '10:00', 1, 0], [3, '19:00', 1, 1], [4, '5:00', 1, 1], [5, '0:00', 2, 1]].map(([p, c, x, y]) => ({ period: { number: p }, clock: { displayValue: c }, homeScore: x, awayScore: y })) }, '1', [2, 1]);
    const mb = nsTrack('baseball', { format: { regulation: { periods: 9 } }, plays: [[1, 'Top', 0, 1], [9, 'Bottom', 1, 1], [11, 'Bottom', 2, 1]].map(([i, ty, x, y]) => ({ period: { number: i, type: ty }, homeScore: x, awayScore: y })) }, '1', [2, 1]);
    const fb = nsTrack('soccer', { keyEvents: [], shootout: [{ id: '1', shots: [] }, { id: '2', shots: [] }] }, '1', [0, 0]); // un 0-0 qui va tout droit aux tirs au but
    const t = bk([[1, '6:00', 10, 12], [2, '0.0', 50, 48], [4, '12:00', 80, 80], [4, '30.5', 100, 99]], 100, 99);
    return { t: t.T.map(x => +x[0].toFixed(3)), fix: !!bk([[1, '6:00', 10, 12], [4, '0.0', 103, 99]], 101, 99), bad: bk([[4, '0.0', 90, 99]], 101, 99), nh: [nh.ot, nh.so, nsParts('hockey', 'nhl', nh, {}).fi], mb: [mb.ot, +mb.end.toFixed(2)], fb: [fb.ot, fb.so, nsParts('soccer', 'pl', fb, {}).fi] };
  });
  expect(r.t).toEqual([0, .125, .5, .75, .989]); expect(r.fix).toBe(true); expect(r.bad).toBeNull();
  expect(r.nh).toEqual([1, 1, 1]); expect(r.mb).toEqual([2, 1.22]); expect(r.fb).toEqual([0, 1, 1]);
});

test('Quel match regarder ? : rangés par note, sans aucun score, et le match ouvert reste masqué jusqu’à « Révéler »', async ({ page }) => {
  const asked = await start(page); await openPage(page);
  await expect(page.locator('#page .nshd h1')).toHaveText('Quel match regarder ?');
  await expect(page.locator('#page .nswb h2')).toHaveText(['À ne pas manquer', 'Tu peux passer', 'Sans note']);
  await expect(page.locator('#page .nsr').first()).toHaveAttribute('aria-label', /^Liverpool contre Brighton, (8|9|10),\d sur 10$/);
  expect(asked.sort()).toEqual(Object.keys(M)); // un résumé par match, une seule fois
  // aucun score dans la page, le mode sans spoiler n'étant pas actif
  expect(await page.evaluate(() => masked(findGame('900001')))).toBe(false);
  expect(await page.locator('#page-in').innerText()).not.toMatch(/\d\s*[–-]\s*\d/);
  await page.locator('#page .nsr').first().click();
  await expect(page.locator('#match .vsb')).toHaveText('– : –');
  await expect(page.locator('#match .nsbx .nsn')).toBeVisible();
  await expect(page.locator('#match [data-act="m-share"]')).toHaveCount(0);
  await page.locator('#match [data-act="reveal"]').click();
  await expect(page.locator('#match .score .trs')).toHaveText('3-2');
  // un autre match, refermé sans être révélé : une fois la page fermée, il reprend son affichage normal
  await page.locator('#match [data-act="m-back"]').click(); await page.locator('#page .nsr').nth(1).click();
  await expect(page.locator('#match .vsb')).toBeVisible(); const id = await page.evaluate(() => UI.match);
  await page.locator('#match [data-act="m-back"]').click(); await page.locator('#page [data-act="pg-back"]').click();
  expect(await page.evaluate(id => masked(findGame(id)), id)).toBe(false);
});

test('les notes sont gardées sur l’appareil : rien n’est redemandé, un stockage abîmé est ignoré', async ({ page }) => {
  const day = Math.floor(Date.parse('2026-12-17T22:18:00Z') / 864e5);
  const asked = await start(page, { ls: { 'sifflet.nsp': { v: 1, m: { 900001: [91, 80, 100, 60, 70, day], 900002: [31, 10, 0, 0, 50, day], 900003: ['x', 1, 1, 1, 1, day], 900004: [0, 0, 0, 0, 0, day], 900005: [400, 0, 0, 0, 0, day] } } } });
  await openPage(page);
  await expect(page.locator('#page .nsr .nsn').first()).toHaveText('9,1');
  expect(asked.sort()).toEqual(['900003', '900005']); // les deux entrées illisibles
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('sifflet.nsp')).m).length)).toBe(5);
});

test('centre de match : la note sur l’écran « Score masqué », les quatre critères au toucher, jamais le score', async ({ page }) => {
  await start(page, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl'], spoiler: { liv: true } } });
  await page.evaluate(() => openMatch('900001'));
  const box = page.locator('#match .nsbx'); await expect(box.locator('h2')).toHaveText('À voir ou pas ?');
  await expect(box.locator('.srt b')).toHaveText('À ne pas manquer'); await expect(box.locator('.nsk')).toHaveCount(0);
  await box.locator('.srh').click();
  await expect(box.locator('.nsk li span')).toHaveText(['Suspense', 'Fin de match', 'Rebondissements', 'Spectacle']);
  await expect(box.locator('.bxs')).toContainText('Calcul FanSight d’après le déroulé du score chez ESPN');
  await expect(box.locator('.bxs')).toContainText('les buts et les tirs cadrés');
  expect(await page.locator('#match-in').innerText()).not.toMatch(/\d\s*[–-]\s*\d/);
  await page.locator('#match [data-act="reveal"]').click(); await expect(page.locator('#match .score .trs')).toHaveText('3-2');
  await expect(page.locator('#match .nsbx')).toHaveCount(1);
  // sans note possible : pas de boîte
  await page.locator('#match [data-act="m-back"]').click(); await page.evaluate(() => openMatch('900005'));
  await expect(page.locator('#match .score .big')).toHaveText('1-0'); await expect(page.locator('#match .nsbx')).toHaveCount(0);
});

test('Pendant ta nuit : la note sous chaque résultat, à côté de « Révéler »', async ({ page }) => {
  await start(page, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl'], spoiler: { liv: true }, lastVisit: Date.parse('2026-12-16T10:00:00Z') } });
  await page.evaluate(() => { D.nx.liv = { at: now(), games: [findGame('900001')] }; nightGames().forEach(g => nsStore()[g.id] = [84, 80, 90, 60, 70, nsDayN()]); renderHome(); });
  // un seul résultat : il est en tête, dans « Le moment », avec sa note et « Révéler »
  const ld = page.locator('#v-home .ldx'); await expect(ld.locator('.nsp')).toHaveText(/^8,\dÀ ne pas manquer$/); await expect(ld.locator('.ptrv')).toBeVisible(); await expect(page.locator('#v-home .ptnight')).toHaveCount(0);
  // avec d'autres résultats, ils gardent leur boîte
  await page.evaluate(() => { const g = Object.assign({}, findGame('900001'), { id: '910077', date: findGame('900001').date - 36e5 }); D.nx.liv.gs = [g]; nsStore()[g.id] = [84, 80, 90, 60, 70, nsDayN()]; renderHome(); });
  const n = await page.evaluate(() => nightGames().length); expect(n).toBeGreaterThan(1);
  await expect(page.locator('#v-home .ptnight .nsp')).toHaveCount(n - 1);
  await expect(page.locator('#v-home .ptnight .nsp').first()).toHaveText('8,4À ne pas manquer');
  await expect(page.locator('#v-home .ptnight .ptrn .ptrv').first()).toBeVisible();
});

test('à 320 px, rien ne déborde ; un seul match terminé ce jour-là : pas de bouton', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 }); await start(page); await openPage(page);
  expect(await page.evaluate(() => { const p = document.querySelector('#page'); return p.scrollWidth - p.clientWidth; })).toBe(0);
  await page.locator('#page [data-act="pg-back"]').click();
  await page.evaluate(() => { const d = D.days[ymd(dayOf(-1))]; d.games = d.games.slice(0, 1); renderGames(); });
  await expect(page.locator('#v-games [data-act="ns-open"]')).toHaveCount(0);
});
