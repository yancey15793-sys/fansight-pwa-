import { test, expect, boot, homeReady } from '../support/fixtures.js';

// « Le match en une minute » (n° 2 de la liste du 28 décembre 2026) : un match terminé rejoué d'après le résumé d'ESPN (fonctions `mn…`).
// Les matchs et leurs résumés sont fabriqués ici au format d'ESPN ; l'horloge des tests est au jeudi 17 décembre 2026, 18 h 18 en Guadeloupe.
const T = { 364: ['Liverpool', 'LIV'], 331: ['Brighton', 'BHA'], 18: ['Knicks', 'NY'], 28: ['Raptors', 'TOR'] };
const goal = (id, m, n, team, who, extra = {}) => ({ id: String(id), type: { text: extra.ty || 'Goal' }, scoringPlay: extra.sc !== false, shootout: false, clock: { value: Math.min(m, 45 * n) * 60, displayValue: extra.lab || m + "'" }, period: { number: n },
  team: { id: String(team) }, participants: [who, extra.as].filter(Boolean).map(x => ({ athlete: { displayName: x, shortName: x } })) });
const mark = (id, ty, m, n) => ({ id: String(id), type: { text: ty }, scoringPlay: false, clock: { value: m * 60, displayValue: m + "'" }, period: { number: n } });
const SOC = { header: { id: '910001', season: { type: 2 } }, format: { regulation: { periods: 2, clock: 2700 } }, boxscore: { teams: [364, 331].map(t => ({ team: { id: String(t) }, statistics: [{ name: 'shotsOnTarget', displayValue: '5' }] })) },
  keyEvents: [mark(1, 'Kickoff', 0, 1), goal(2, 20, 1, 331, 'Danny Welbeck', { as: 'Yankuba Minteh' }), goal(3, 33, 1, 331, 'João Pedro', { ty: 'Red Card', sc: false }), mark(4, 'Halftime', 45, 1),
    goal(5, 60, 2, 364, 'Mohamed Salah', { ty: 'Penalty - Scored' }), goal(6, 82, 2, 364, 'Lewis Dunk', { ty: 'Own Goal' }), goal(7, 90, 2, 364, 'Alexander Isak', { ty: 'Goal - Header', lab: "90'+3'", as: 'Dominik Szoboszlai' })] };

const game = ([lk, id, h, a, hs, as, o = {}]) => { // au format d'une case du calendrier d'ESPN
  const st = { period: 2, displayClock: "90'", type: { name: o.st || 'STATUS_FULL_TIME', state: 'post', completed: true, shortDetail: 'FT' } }; const d = '2026-12-16T17:00:00Z';
  const side = (t, ha, sc, w, so) => ({ id: String(t), homeAway: ha, score: String(sc), winner: !!w, shootoutScore: so, team: { id: String(t), displayName: T[t][0], shortDisplayName: T[t][0], abbreviation: T[t][1], logo: '' } });
  return { lk, ev: { id: String(id), date: d, name: 'x', shortName: 'x', status: st, competitions: [{ id: String(id), date: d, status: st, competitors: [side(h, 'home', hs, o.w === 'h', o.so && o.so[0]), side(a, 'away', as, o.w === 'a', o.so && o.so[1])] }] } }; };
// le film d'un match, en clair : [score, étiquette, titre, détail, temps affiché]
const film = (page, g, j) => page.evaluate(({ g, j }) => { const x = normGame(g.ev, g.lk), f = mnBuild(x, j); return f && { D: f.D, n: f.n, E: f.E.filter(e => e.m).map(e => [mnSc(x, e), e.m.tg || '', e.m.b, e.m.s || '', mnClk(f, mnAt(f, e.s + 1e-6))]) }; }, { g, j });

// le film garde les matchs masqués et les directs ; un match terminé et visible a « Revivre le match » (revivre.spec.js)
const HID = { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl'], spoiler: { liv: true } };
async function start(page, store = HID) {
  await page.route(/summary\?event=9100\d\d/, r => r.fulfill({ json: SOC, headers: { 'access-control-allow-origin': '*' } }));
  await boot(page, { store }); await homeReady(page);
  await page.evaluate(g => { const x = normGame(g.ev, g.lk); D.extra[x.id] = x; openMatch(x.id); }, game(['pl', 910001, 364, 331, 3, 1]));
  await expect(page.locator('#match .mnbt')).toBeVisible();
}
const at = (page, s) => page.evaluate(s => { mnPlay(false); mnSeek(s); }, s);
const big = page => page.locator('#page .mnsc .n');

test('football : le film se lance, le score monte, les moments arrivent un par un, le dernier en tête', async ({ page }) => {
  await start(page); const b = page.locator('#match .mnbt'); await expect(b).toContainText('Le match en une minute');
  await b.click(); await expect(page.locator('#page .mnct')).toBeVisible(); await expect(big(page)).toHaveText('0–0'); await expect(page.locator('#mnls li')).toHaveCount(0);
  // la lecture part seule : le curseur avance, la pause l'arrête
  await expect(page.locator('#mnpl')).toHaveAttribute('aria-label', 'Pause'); await expect.poll(() => page.evaluate(() => MN.s)).toBeGreaterThan(.5);
  await page.locator('#mnpl').click(); const s = await page.evaluate(() => MN.s); await page.waitForTimeout(300); expect(await page.evaluate(() => MN.s)).toBe(s);
  // « Moment suivant », un par un
  const nx = page.locator('[data-act="mn-nx"]'); await page.evaluate(() => mnSeek(0));
  await nx.click(); await expect(page.locator('#mnls li')).toHaveCount(1); await expect(page.locator('#mnls li')).toContainText('Danny Welbeck'); await expect(page.locator('#mnls li')).toContainText('Passe de Yankuba Minteh');
  await expect(big(page)).toHaveText('0–1'); await expect(page.locator('#mnck')).toHaveText('20e minute');
  await nx.click(); await expect(page.locator('#mnls li').first()).toContainText('Carton rouge'); await expect(big(page)).toHaveText('0–1');
  await nx.click(); await expect(page.locator('#mnls li').first()).toHaveText('Mi-temps0–1'); await expect(page.locator('#mnck')).toHaveText('Mi-temps');
  await nx.click(); await expect(page.locator('#mnls li').first()).toContainText('Égalisation'); await expect(page.locator('#mnls li').first()).toContainText('But sur penalty');
  await nx.click(); await expect(page.locator('#mnls li').first()).toContainText('Prend l’avantage'); await expect(page.locator('#mnls li').first()).toContainText('Contre son camp');
  await nx.click(); await expect(page.locator('#mnck')).toHaveText('90e+3 minute'); await expect(page.locator('#mnls li').first()).toContainText('But de la tête, passe de Dominik Szoboszlai');
  await nx.click(); await expect(page.locator('#mnck')).toHaveText('Terminé'); await expect(big(page)).toHaveText('3–1'); await expect(page.locator('#mnls li').first()).toContainText('Victoire 3-1');
  await expect(page.locator('#page .mnch circle')).toHaveCount(5); await expect(page.locator('#page .mnm')).toContainText('rejoué par FanSight d’après le déroulé d’ESPN');
  // à la fin, le bouton relance depuis le début ; le curseur revient n'importe où
  await expect(page.locator('#mnpl')).toHaveAttribute('aria-label', 'Revoir le film'); await page.locator('#mnpl').click(); await expect.poll(() => page.evaluate(() => MN.s)).toBeLessThan(5);
  await page.locator('#mnpl').click(); await page.locator('#mnr').evaluate(e => { e.value = e.max; e.dispatchEvent(new Event('input', { bubbles: true })); }); await expect(big(page)).toHaveText('3–1');
  await page.locator('#page [data-act="pg-back"]').click(); await expect(page.locator('#match .score .trs')).toHaveText('3-1');
});

test('sans spoiler : le bouton ne dit rien, le film découvre le score, et le match n’est révélé qu’à la fin', async ({ page }) => {
  await start(page);
  await expect(page.locator('#match .mnbt')).toContainText('Le score se découvre au fil du film'); expect(await page.locator('#match .mnbt').innerText()).not.toMatch(/\d/);
  await page.locator('#match .mnbt').click(); await expect(page.locator('#page .mnct')).toBeVisible(); await at(page, 0);
  // rien de la suite n'est écrit : ni un score, ni un buteur, ni la fin
  expect(await page.locator('#page-in').innerText()).not.toMatch(/Welbeck|Salah|Victoire|3–1/);
  await page.evaluate(() => mnSeek(0, true)); expect(await page.evaluate(() => masked(findGame('910001')))).toBe(true);
  await page.locator('#page [data-act="pg-back"]').click(); await expect(page.locator('#match .vsb')).toBeVisible(); // sorti en cours de film : toujours masqué
  await page.locator('#match .mnbt').click(); await expect(page.locator('#page .mnct')).toBeVisible(); await page.evaluate(() => { mnPlay(false); const f = mnFilm(findGame('910001'), mnJ('910001')); mnSeek(f.D - .3); mnPlay(true); });
  await expect(page.locator('#mnck')).toHaveText('Terminé'); await expect.poll(() => page.evaluate(() => masked(findGame('910001')))).toBe(false);
  await page.locator('#page [data-act="pg-back"]').click(); await expect(page.locator('#match .score .trs')).toHaveText('3-1');
});

test('animations réduites : le film passe d’un moment au suivant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await start(page); await page.locator('#match .mnbt').click();
  await expect(page.locator('#mnls li')).toHaveCount(1); await expect(page.locator('#mnck')).toHaveText('20e minute'); // déjà sur le premier moment, sans défilement
  await page.waitForTimeout(600); await expect(page.locator('#mnck')).toHaveText('20e minute');
  await expect(page.locator('#mnls li')).toHaveCount(2, { timeout: 5000 });
});

test('le calcul : les tirs au but un par un, un match retour gagné par l’équipe éliminée, un déroulé incomplet', async ({ page }) => {
  await start(page);
  const base = { keyEvents: [mark(1, 'Kickoff', 0, 1), goal(2, 30, 1, 364, 'Isak'), goal(3, 70, 2, 331, 'Welbeck')] };
  const shot = (n, id, who, ok) => ({ id: String(id), shotNumber: n, player: who, didScore: ok });
  const so = await film(page, game(['ucl', 910002, 364, 331, 1, 1, { st: 'STATUS_FINAL_PEN', w: 'a', so: [1, 2] }]), Object.assign({ shootout: [{ id: '364', shots: [shot(1, 10, 'Salah', true), shot(2, 12, 'Isak', false)] }, { id: '331', shots: [shot(1, 11, 'Welbeck', true), shot(2, 13, 'Gruda', true)] }] }, base));
  expect(so.E.slice(2).map(e => e[2] + ' ' + e[3])).toEqual(['Tirs au but ', 'Salah Tir au but réussi', 'Welbeck Tir au but réussi', 'Isak Tir au but manqué', 'Gruda Tir au but réussi', 'Brighton Victoire aux tirs au but (2-1)']);
  // une séance que le compte d'ESPN contredit n'est pas racontée ; le vainqueur reste juste
  const bad = await film(page, game(['ucl', 910003, 364, 331, 1, 1, { st: 'STATUS_FINAL_PEN', w: 'a', so: [4, 5] }]), Object.assign({ shootout: [{ id: '364', shots: [shot(1, 10, 'Salah', true)] }] }, base));
  expect(bad.E.slice(2).map(e => e[2] + ' ' + e[3])).toEqual(['Brighton Victoire aux tirs au but (5-4)']);
  // ESPN désigne l'équipe qualifiée comme « vainqueur » du match retour : le film s'en tient au score du soir
  const leg = await film(page, game(['pl', 910004, 364, 331, 1, 1, { w: 'a' }]), base); expect(leg.E.at(-1).slice(0, 4)).toEqual(['1–1', '', 'Match nul', '1-1']);
  const inc = await film(page, game(['pl', 910005, 364, 331, 2, 1]), base); expect(inc).toBeNull(); // un but manque chez ESPN : pas de film
});

test('le calcul : NFL, NHL, MLB et basket, dans l’ordre de l’en-tête et en une minute au plus', async ({ page }) => {
  await start(page); const g = (lk, h, a, id) => game([lk, id, 18, 28, h, a, { st: 'STATUS_FINAL' }]); const per = (n, c) => ({ period: { number: n, displayValue: n === 5 ? 'SO' : '' }, clock: { displayValue: c } });
  const sc = (n, c, t, tx, ty, h, a) => Object.assign(per(n, c), { team: { id: String(t) }, text: tx, scoringType: { name: ty }, homeScore: h, awayScore: a });
  const pl = [sc(1, '9:30', 28, 'Nick Folk 29 Yd Field Goal', 'field-goal', 0, 3), sc(2, '0:00', 18, 'Kareem Hunt 3 Yd Run (Harrison Butker Kick)', 'touchdown', 7, 3), sc(5, '4:10', 28, 'Tyler Conklin 5 Yd pass from Sam Darnold', 'touchdown', 7, 9)];
  const nf = await film(page, g('nfl', 7, 9, 910011), { format: { regulation: { periods: 4, clock: 900 }, overtime: { clock: 600 } }, scoringPlays: pl, drives: { previous: [{ plays: pl.map(p => Object.assign({}, p)) }] } });
  expect(nf.E.map(e => [e[0], e[1], e[2], e[4]])).toEqual([['3–0', 'Premiers points', 'Nick Folk', '1er quart-temps · 9:30'], ['3–7', 'Passe devant', 'Kareem Hunt', '2e quart-temps · 0:00'], ['3–7', '', 'Mi-temps', 'Mi-temps'], ['3–7', '', 'Prolongation', 'Prolongation'], ['9–7', 'Passe devant', 'Tyler Conklin', 'Prolongation · 4:10'], ['9–7', '', 'Raptors', 'Terminé']]);
  expect(nf.E[1][3]).toBe('Touchdown, course de 3 yards · transformation réussie'); expect(nf.E.at(-1)[3]).toBe('Victoire 9-7 après prolongation');
  const hp = (n, c, t, ty, tx, h, a) => Object.assign(per(n, c), { type: { text: ty }, text: tx, team: { id: String(t) }, homeScore: h, awayScore: a, scoringPlay: ty === 'Goal', participants: [{ athlete: { id: '9', displayName: tx.split(' ').slice(0, 2).join(' ') } }] });
  const nh = await film(page, g('nhl', 2, 1, 910012), { header: { season: { type: 2 } }, format: { regulation: { periods: 3, clock: 1200 }, overtime: { clock: 300 } }, plays: [hp(1, '0:26', 28, 'Goal', 'Auston Matthews Goal (12) Snap Shot, assists: Mitch Marner (20)', 0, 1), hp(2, '3:00', 18, 'Shot', 'Mika Zibanejad Wrist Shot saved by Joseph Woll', 0, 1), hp(3, '19:12', 18, 'Goal', 'Vincent Trocheck Goal (8) Wrist Shot, assists: none', 1, 1), hp(4, '5:00', 18, 'Shot', 'Artemi Panarin Wrist Shot saved by Joseph Woll', 1, 1), hp(5, '0:00', 28, 'Shot', 'Auston Matthews Wrist Shot saved by Igor Shesterkin', 1, 1), hp(5, '0:00', 18, 'Goal', 'Artemi Panarin Goal Wrist Shot', 1, 1)] });
  expect(nh.E.map(e => e[2])).toEqual(['Auston Matthews', 'Fin de la 1re période', 'Fin de la 2e période', 'Vincent Trocheck', 'Prolongation', 'Tirs au but', 'Auston Matthews', 'Artemi Panarin', 'Knicks']);
  expect(nh.E[0].slice(0, 2)).toEqual(['1–0', 'Ouverture du score']); expect(nh.E.at(-1)[3]).toBe('Victoire aux tirs au but (1-0)');
  const bp = (i, ty, tx, h, a) => ({ type: { text: 'Play Result' }, text: tx, period: { number: i, type: ty }, homeScore: h, awayScore: a, scoringPlay: true });
  const mb = await film(page, g('mlb', 5, 1, 910013), { format: { regulation: { periods: 9 } }, plays: [bp(2, 'Top', 'Simpson scored on Soto wild pitch.', 0, 1), bp(4, 'Bottom', 'Judge homered to center (420 feet), Volpe scored.', 2, 1), bp(6, 'Bottom', 'Phrase qu’aucune règle ne lit.', 3, 1), bp(8, 'Bottom', 'Wells hit inside-the-park home run to left (410 feet), Rice scored.', 5, 1), bp(9, 'Top', 'Bichette struck out swinging.', 5, 1)] });
  expect(mb.E.map(e => e.slice(0, 5))).toEqual([['1–0', 'Premiers points', 'Simpson', 'Jeu de la défense · 1 point', 'Haut de la 2e manche'], ['1–2', 'Passe devant', 'Judge', 'Coup de circuit · 128 m · 2 points', 'Bas de la 4e manche'], ['1–3', 'Creuse l’écart', 'Knicks', '1 point', 'Bas de la 6e manche'], ['1–5', 'Creuse l’écart', 'Wells', 'Coup de circuit · 125 m · 2 points', 'Bas de la 8e manche'], ['1–5', '', 'Knicks', 'Victoire 5-1', 'Terminé']]);
  // basket : les Knicks prennent 12 points d'avance, les Raptors repassent devant dans la dernière minute
  const bp2 = []; let h = 0, a = 0; const add = (n, c, t, id, v) => { if (t === 18) h += v; else a += v; bp2.push(Object.assign(per(n, c), { id: String(bp2.length), type: { text: 'Jump Shot' }, text: 'x', team: { id: String(t) }, scoringPlay: true, scoreValue: v, homeScore: h, awayScore: a, participants: [{ athlete: { id } }] })); };
  for (let i = 0; i < 6; i++) add(1, `${11 - i}:00`, 18, '1', 2); for (let i = 0; i < 5; i++) add(2, `${11 - i}:00`, 28, '2', 2); for (let i = 0; i < 4; i++) add(3, `${11 - i}:00`, 18, '1', 2); for (let i = 0; i < 4; i++) add(3, `${6 - i}:00`, 28, '2', 2); add(4, '1:30', 28, '3', 2); add(4, '0:20.5', 28, '2', 3); add(4, '0:01', 18, '1', 2);
  const nb = await film(page, g('nba', 22, 23, 910014), { format: { regulation: { periods: 4, clock: 720 }, overtime: { clock: 300 } }, boxscore: { players: [{ statistics: [{ athletes: [['1', 'Jalen Brunson'], ['2', 'Scottie Barnes'], ['3', 'RJ Barrett']].map(([id, n]) => ({ athlete: { id, displayName: n } })) }] }] }, plays: bp2 });
  const by = t => nb.E.find(e => e[2] === t); expect(by('Série de 12-0')[0]).toBe('0–12'); expect(nb.E.map(e => e[1] + ' ' + e[2])).toContain('Égalisation RJ Barrett'); expect(nb.E.map(e => e[1] + ' ' + e[2] + ' ' + e[3])).toContain('Passe devant Scottie Barnes Panier à 3 points');
  expect(nb.E.at(-1).slice(0, 4)).toEqual(['23–22', '', 'Raptors', 'Victoire 23-22']); for (const f of [nf, nh, mb, nb]) expect(f.D).toBeLessThanOrEqual(60.01);
});

test('à 320 px rien ne déborde ; un match en cours ou sans déroulé n’a pas de bouton', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 }); await start(page); await page.locator('#match .mnbt').click(); await expect(page.locator('#page .mnct')).toBeVisible(); await at(page, 99);
  expect(await page.evaluate(() => { const p = document.querySelector('#page'); return p.scrollWidth - p.clientWidth; })).toBe(0);
  const c = await page.locator('#page .mnct').boundingBox(); expect(Math.round(c.y + c.height)).toBe(568); // les commandes restent en bas
  expect(await page.evaluate(() => { const g = findGame('910001'), j = mnJ('910001'); return [mnBtn(Object.assign({}, g, { state: 'in' }), j), mnBtn(g, null), mnBtn(g, { keyEvents: [] })]; })).toEqual(['', '', '']);
});
