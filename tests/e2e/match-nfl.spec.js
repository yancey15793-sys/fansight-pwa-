import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';
import { curve } from '../support/match.js';

// Centre de match NFL pendant et après le match (demande n° 62, 24 décembre 2026) : onglets Match, Stats, Joueurs,
// Séries et Classement. Vrai résumé ESPN (fixtures/match/nfl.json) : Patriots–Chiefs du 21 décembre 2026 (23-20),
// allégé des champs que l'app ne lit pas.
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const E = JSON.parse(fs.readFileSync(path.join(DIR, 'nfl.json'), 'utf8'));
const ID = '401873139', LIVE = 'simnf';

// le même match arrêté au 3e quart-temps, après la 4e action d'une série des Patriots : sans feuille de match
function simnf() {
  const s = structuredClone(E.sum); const prev = s.drives.previous;
  const i = prev.findIndex(d => d.plays.length >= 6 && d.plays[0].period.number === 3 && d.team.abbreviation === 'NE');
  const cur = prev[i]; cur.plays = cur.plays.slice(0, 4); for (const k of ['end', 'result', 'displayResult', 'shortDisplayResult', 'isScore']) delete cur[k];
  cur.timeElapsed = { displayValue: '' }; s.drives = { previous: prev.slice(0, i), current: cur };
  const ids = new Set([...s.drives.previous.flatMap(d => d.plays), ...cur.plays].map(p => p.id));
  s.winprobability = s.winprobability.filter(w => ids.has(w.playId)); s.scoringPlays = s.scoringPlays.filter(x => x.period.number <= 2);
  delete s.boxscore; delete s.leaders;
  const last = cur.plays[cur.plays.length - 1]; const clk = last.clock.displayValue;
  const st = { clock: 0, displayClock: clk, period: 3, type: { id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false, description: 'In Progress', detail: clk + ' - 3rd Quarter', shortDetail: clk + ' - 3rd' } };
  const fix = t => { const tot = t.homeAway === 'home' ? last.homeScore : last.awayScore; t.score = String(tot); t.winner = false; delete t.leaders; delete t.statistics;
    if (t.linescores) { t.linescores = t.linescores.slice(0, 3); const b = t.linescores.slice(0, 2).reduce((a, x) => a + (+x.value || +x.displayValue || 0), 0); t.linescores[2] = { value: tot - b, displayValue: String(tot - b) }; } };
  s.header.competitions[0].status = st; s.header.competitions[0].competitors.forEach(fix);
  const ev = structuredClone(E.ev); ev.id = LIVE; const c = ev.competitions[0]; c.id = LIVE; ev.status = st; c.status = st; c.competitors.forEach(fix);
  return { ev, sum: s };
}

async function open(page, id, { width } = {}) {
  const L = simnf(); const sums = { [ID]: E.sum, [LIVE]: L.sum };
  // calendriers des équipes (forme de la demande n° 60) : vides ici, la forme est vérifiée dans match-contexte.spec.js
  await page.route(/\/teams\/\d+\/schedule/, r => r.fulfill({ json: { events: [] } }));
  await page.route(/\/summary\?event=/, r => { const k = new URL(r.request().url()).searchParams.get('event'); return sums[k] ? r.fulfill({ json: sums[k] }) : r.fulfill({ json: {} }); });
  if (width) await page.setViewportSize({ width, height: 844 });
  await boot(page); await homeReady(page);
  await page.evaluate(evs => { for (const [k, lk, ev] of evs) { const g = normGame(ev, lk); D.extra[g.id] = g; } }, [[ID, 'nfl', E.ev], [LIVE, 'nfl', L.ev]]);
  await page.evaluate(() => { const f = findGame; window.findGame = k => D.extra[k] || f(k); });
  await page.evaluate(k => openMatch(k), id);
  await expect(page.locator('#match .mtabs')).toBeVisible();
  await page.waitForFunction(k => D.summary[k] && D.summary[k].j, id);
  await page.waitForTimeout(200);
}
const tabs = page => page.locator('#match .mtabs [data-act="mtab"]');
const boxes = page => page.locator('#match .amb .bxh h2').allTextContents();
const tab = async (page, k) => { await page.locator(`#match .mtabs [data-k="${k}"]`).click(); await page.waitForTimeout(150); };
const box = (page, t) => page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: t }) });

test('NFL terminé : terrain des séries, probabilité d’ESPN, lecture à règles fixes, chiffres, meilleurs joueurs et points en miroir', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, ID);
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Joueurs', 'Séries', 'Classement']);
  expect(await boxes(page)).toEqual(['L’histoire du match', 'Les points', 'Meilleurs joueurs', 'En chiffres', 'Le fil du match', 'À savoir', 'Avant ce match']);
  await expect(page.locator('#match .amb', { hasText: 'En ce moment' })).toHaveCount(0); // seulement pendant le match
  const c = box(page, 'Le fil du match');
  await expect(c.locator('[data-act="md-c"]')).toHaveText(['Terrain des séries', 'Probabilité']);
  await expect(c.locator('svg .br')).toHaveCount(20);
  await expect(c.locator('svg .mk.td')).toHaveCount(4);
  await expect(c).toContainText('Patriots : 10 séries, 5 avec des points. Chiefs : 10 séries, 4 avec des points.');
  await expect(await curve(page, 'Probabilité')).toContainText('Au plus bas, New England n’avait que 3 % de chances de gagner selon ESPN, au 4e quart-temps.');
  const r = box(page, 'L’histoire du match');
  await expect(r.locator('.mxrd')).toHaveText(['New England a pris l’avance pour de bon au 4e quart-temps, à 0:08 de la fin : un touchdown au bout d’une série de 10 actions et 59 yards.',
    'New England a converti 9 de ses 17 troisièmes tentatives (53 %), Kansas City 3 sur 11 (27 %).']);
  const k = box(page, 'En chiffres');
  await expect(k.locator('.stat small')).toHaveText(['Yards gagnés', 'Premiers essais', '3e tentatives', 'Ballons perdus', 'Temps de possession']);
  await expect(k.locator('.stat').first()).toContainText('336');
  // l'équipe qui se déplace à gauche, comme l'en-tête
  await expect(k.locator('.amch')).toContainText('NE');
  // huit cartes au plus, les deux équipes alternées ; la liste garde les plaquages
  const cj = box(page, 'Meilleurs joueurs').locator('.cgp'); await expect(cj.first()).toContainText('Tommy DeVito'); await expect(cj.first().locator('.cgi span')).toHaveText('255yards'); await expect(cj.nth(1)).toContainText('Patrick Mahomes'); expect(await cj.count()).toBeLessThanOrEqual(8); expect((await cj.allTextContents()).join(' ')).not.toMatch(/undefined|NaN/);
  await box(page, 'Meilleurs joueurs').locator('.ptmr').click(); const l = box(page, 'Meilleurs joueurs');
  await expect(l.locator('.amkt b')).toHaveText(['Tommy DeVito', 'Rhamondre Stevenson', 'Eli Raridon', 'Elijah Ponder', 'Christian Elliss']);
  await expect(l.locator('.amkp').first().locator('.amks .hi b')).toHaveText('255');
  await l.locator('[data-act="am-t"][data-k="1"]').click();
  await expect(box(page, 'Meilleurs joueurs').locator('.amkt b').first()).toHaveText('Patrick Mahomes');
  const p = box(page, 'Les points');
  await expect(p.locator('.mxtl')).toHaveCount(9);
  await expect(p.locator('.mxtl').first()).toContainText('Eli Raridon');
  await expect(p.locator('.mxtl').first()).toContainText('Touchdown, passe de 49 yards de Tommy DeVito · transformation réussie');
  await expect(p.locator('.mxtl').last().locator('.mxtm b')).toHaveText('23–20');
  await expect(p.locator('.mxmk')).toHaveText(['1er quart-temps', '2e quart-temps', '3e quart-temps', '4e quart-temps']);
  expect(errs).toEqual([]);
});

test('NFL terminé : Stats, Joueurs rangés par rôle et Séries dépliables en français', async ({ page }) => {
  await open(page, ID);
  await tab(page, 'stats');
  expect(await boxes(page)).toEqual(['Attaque', 'Efficacité', 'Ballons perdus et discipline', 'Indices du match', 'Par quart-temps']);
  await expect(box(page, 'Indices du match')).toContainText('2,30');
  await expect(box(page, 'Indices du match')).toContainText('1,82');
  await expect(box(page, 'Ballons perdus et discipline')).toContainText('4 (36 yards)');
  await tab(page, 'players');
  const j = page.locator('#match .amb.mxjt');
  await expect(j).toHaveCount(2);
  await expect(j.first().locator('.bxh h2')).toHaveText('Patriots');
  await expect(j.first().locator('.nfpg h3')).toHaveText(['Passe', 'Course', 'Réception', 'Défense', 'Fumbles', 'Coups de pied', 'Punts', 'Retours de coup d’envoi', 'Retours de punt']);
  await expect(j.first().locator('.nfpg').first().locator('tbody tr').first()).toContainText('23/36');
  await tab(page, 'drv');
  const all = await page.locator('#match .nfdv').count(); expect(all).toBeGreaterThan(15);
  await page.locator('#match [data-act="nf-f"][data-k="p"]').click();
  await expect(page.locator('#match .nfdv')).toHaveCount(9);
  await page.locator('#match [data-act="nf-f"][data-k="a"]').click();
  // la plus récente en haut : le field goal manqué des Chiefs, fermé d'office
  const d = page.locator('#match .nfdv').first();
  await expect(d.locator('.nfdh b')).toHaveText('Chiefs · Field goal manqué');
  await expect(d.locator('.nfpl')).toHaveCount(0);
  await d.locator('.nfdh').click();
  await expect(page.locator('#match .nfdv').first().locator('.nfpl').last()).toContainText('Field goal de J. Tucker, 68 yards, manqué, trop court.');
  await expect(page.locator('#match .nfdv').first().locator('.nfpl .dn').last()).toHaveText('1re et 10 · 50');
  // le touchdown décisif des Patriots, lu en français avec la transformation
  const td = page.locator('#match .nfdv').nth(1); await td.locator('.nfdh').click();
  await expect(page.locator('#match .nfdv').nth(1).locator('.nfpl.sc')).toContainText('pour H. Henry, 9 yards, touchdown. Transformation réussie');
  // aucune action en anglais
  const txt = (await page.locator('#match .nfdb').allTextContents()).join(' ');
  expect(txt).not.toMatch(/\b(yards? (to|for)|pass (short|deep)|kicks|punts|TOUCHDOWN|PENALTY)\b/);
});

test('NFL en direct (simulation) : la situation, la série en cours ouverte, sans onglet Joueurs ni feuille', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, LIVE);
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Séries', 'Classement']);
  expect((await boxes(page))[0]).toBe('En ce moment');
  const s = box(page, 'En ce moment');
  await expect(s.locator('.nfsh b')).toHaveText('New England a le ballon');
  await expect(s.locator('.nfsh small')).toHaveText('4e et 15 · sur ses 30 yards · à 70 yards de l’en-but');
  await expect(s).toContainText('Série en cours : 3 actions, perte de 5 yards.');
  await expect(s.locator('.nfsl')).toContainText('Sack de C. Jones sur T. DeVito, perte de 8 yards.');
  await expect(s.locator('svg .ls')).toHaveCount(1); await expect(s.locator('svg .fd')).toHaveCount(1);
  await expect(box(page, 'Le fil du match').locator('svg .mk.lv')).toHaveCount(1);
  await expect(page.locator('#match .amb', { hasText: 'Meilleurs joueurs' })).toHaveCount(0);
  await tab(page, 'drv');
  const d = page.locator('#match .nfdv').first();
  await expect(d).toHaveClass(/live/); await expect(d).toHaveClass(/on/);
  await expect(d.locator('.nfdh b')).toHaveText('Patriots · En cours');
  await expect(d.locator('.nfpl')).toHaveCount(4);
  expect(errs).toEqual([]);
});

test('NFL à 320 px : aucun onglet ne déborde, hors des tableaux de joueurs qui défilent de côté', async ({ page }) => {
  await open(page, ID, { width: 320 });
  for (const k of ['res', 'stats', 'players', 'drv']) {
    await tab(page, k);
    const out = await page.evaluate(() => [...document.querySelectorAll('#match *')].filter(e => !e.closest('.hx') && !e.closest('.bkpw') && e.getBoundingClientRect().right > innerWidth + 1).length);
    expect(out, k).toBe(0);
  }
});

// Carte des actions (27 décembre 2026) : en tête de l'onglet Séries, chaque action de la ligne de mêlée à l'endroit où le ballon s'arrête
const lv = page => box(page, 'Carte des actions');
test('carte des actions, match terminé : en tête de Séries, dernière action, en-buts aux sigles des clubs, frise en français', async ({ page }) => {
  await open(page, ID);
  await expect(lv(page)).toHaveCount(0); // plus dans l'onglet Match
  await tab(page, 'drv');
  expect((await boxes(page))[0]).toBe('Carte des actions');
  const b = lv(page);
  await expect(b.locator('.lvon')).toHaveCount(0); await expect(b.locator('.lvpu')).toHaveCount(0);
  const [aw, hm] = await page.evaluate(k => { const g = findGame(k); return [g.away.abbr, g.home.abbr]; }, ID);
  await expect(b.locator('.nflzt')).toHaveText([aw, hm]); // l'équipe qui se déplace attaque vers la droite
  await expect(b.locator('.lvc')).toHaveCount(14); await expect(b.locator('.lvc').last()).toHaveClass(/on/);
  await expect(b.locator('.nfls')).toHaveCount(1); // la ligne de mêlée de l'action
  await expect(b.locator('.lvlg')).toContainText('Ligne de mêlée');
  // chaque action de la frise se lit en français, avec la tentative en français
  for (let k = 0; k < 14; k++) {
    await b.locator('.lvc').nth(k).click();
    const t = await b.locator('.lvac p').textContent();
    expect(t).not.toMatch(/\b(yards? (to|for)|pass (short|deep)|kicks|punts|TOUCHDOWN|PENALTY|& \d+|1st|2nd|3rd|4th)\b/);
  }
  await expect(b.locator('.bxs')).toContainText('d’après les séries d’ESPN');
  await expect(page.locator('#match .nfdv').first()).toBeVisible(); // les séries restent dessous
});

test('carte des actions pendant le match (simulation) : le sack de la dernière action, ni « En direct » ni « direct »', async ({ page }) => {
  await open(page, LIVE);
  await tab(page, 'drv');
  const b = lv(page);
  await expect(b).not.toContainText('direct');
  await expect(b.locator('.lvc.on small')).toHaveText('Sack'); await expect(b.locator('.lvtg')).toHaveText('Sack');
  await expect(b.locator('.lvac p')).toContainText('Sack de C. Jones sur T. DeVito, perte de 8 yards.');
  await expect(b.locator('.lvpu')).toHaveCount(1);
  await b.locator('.lvb').first().click();
  await expect(b.locator('.lvbk')).toHaveText('Dernière action');
  await b.locator('.lvbk').click();
  await expect(b.locator('.lvc.on small')).toHaveText('Sack'); await expect(b.locator('.lvbk')).toHaveCount(0);
});

test('carte des actions NFL à 320 px : rien ne déborde', async ({ page }) => {
  await open(page, ID, { width: 320 });
  await tab(page, 'drv');
  await expect(lv(page)).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('carte des actions NFL : Lecture, puis retour à la dernière action', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-17T22:18:00Z') });
  await open(page, LIVE);
  await tab(page, 'drv');
  const b = lv(page);
  await b.locator('.lvpl').click();
  await expect(b.locator('.lvbk')).toHaveText('Dernière action'); // en lecture, on n'est plus sur la dernière
  await page.clock.runFor(2700 * 11);
  await expect(b.locator('.lvbk')).toHaveCount(0); await expect(b.locator('.lvc.on small')).toHaveText('Sack');
});
