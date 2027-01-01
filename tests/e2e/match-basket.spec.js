import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';
import { method, curve, periods, openPeriods, period } from '../support/match.js';

// Centre de match basket pendant et après le match (demande n° 59, 24 décembre 2026) : onglets Match, Stats, Joueurs,
// Action par action et Classement. Vrais résumés ESPN (fixtures/match/basket.json) : Jazz–Knicks (NBA, 127-114) et
// Louisiana–LSU (NCAA, 66-83), allégés des champs que l'app ne lit pas.
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const E = JSON.parse(fs.readFileSync(path.join(DIR, 'basket.json'), 'utf8'));
const NY = '401910178', LSU = '401921813', LIVE = 'simbk';

// le même match Jazz–Knicks arrêté au 3e quart-temps à 6:00 : actions et probabilités coupées, sans feuille de match
function simbk() {
  const s = structuredClone(E.sum[NY]), CUT = 2 * 720 + 360;
  const sec = p => { const m = /^(\d+):(\d+(?:\.\d+)?)$/.exec(p.clock.displayValue); const c = m ? +m[1] * 60 + +m[2] : +p.clock.displayValue || 0; return (p.period.number - 1) * 720 + 720 - c; };
  s.plays = s.plays.filter(p => sec(p) <= CUT && !/^End/.test(p.type.text));
  const ids = new Set(s.plays.map(p => p.id)); s.winprobability = s.winprobability.filter(w => ids.has(w.playId));
  delete s.boxscore; delete s.leaders;
  const L = { home: [0, 0, 0], away: [0, 0, 0] }; let ph = 0, pa = 0;
  for (const p of s.plays) { const k = p.period.number - 1; L.home[k] += p.homeScore - ph; L.away[k] += p.awayScore - pa; ph = p.homeScore; pa = p.awayScore; }
  const st = { clock: 360, displayClock: '6:00', period: 3, type: { id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false, description: 'In Progress', detail: '6:00 - 3rd Quarter', shortDetail: '6:00 - 3rd' } };
  const fix = t => { t.score = String(t.homeAway === 'home' ? ph : pa); t.winner = false; t.linescores = L[t.homeAway].map(v => ({ value: v, displayValue: String(v) })); delete t.leaders; delete t.statistics; };
  s.header.competitions[0].status = st; s.header.competitions[0].competitors.forEach(fix);
  const ev = structuredClone(E.ev[NY]); ev.id = LIVE; const c = ev.competitions[0]; c.id = LIVE; ev.status = st; c.status = st; c.competitors.forEach(fix);
  return { ev, sum: s };
}

async function open(page, id, { width } = {}) {
  const L = simbk();
  const sums = { [NY]: E.sum[NY], [LSU]: E.sum[LSU], [LIVE]: L.sum };
  // calendriers des équipes (forme de la demande n° 60) : vides ici, la forme est vérifiée dans match-contexte.spec.js
  await page.route(/\/teams\/\d+\/schedule/, r => r.fulfill({ json: { events: [] } }));
  await page.route(/\/summary\?event=/, r => { const id = new URL(r.request().url()).searchParams.get('event'); return sums[id] ? r.fulfill({ json: sums[id] }) : r.fulfill({ json: {} }); });
  if (width) await page.setViewportSize({ width, height: 844 });
  await boot(page); await homeReady(page);
  await page.evaluate(evs => { for (const [id, lk, ev] of evs) { const g = normGame(ev, lk); D.extra[g.id] = g; } }, [[NY, 'nba', E.ev[NY]], [LSU, 'ncaa', E.ev[LSU]], [LIVE, 'nba', L.ev]]);
  // le jour enregistré peut contenir le même match à un autre moment : le match du test passe d'abord
  await page.evaluate(() => { const f = findGame; window.findGame = id => D.extra[id] || f(id); });
  await page.evaluate(id => openMatch(id), id);
  await expect(page.locator('#match .mtabs')).toBeVisible();
  await expect(page.locator('#match .skel')).toHaveCount(0);
  await page.waitForFunction(id => D.summary[id] && D.summary[id].j, id);
  await page.waitForTimeout(200);
}
const tabs = page => page.locator('#match .mtabs [data-act="mtab"]');
const boxes = page => page.locator('#match .amb .bxh h2').allTextContents();
const tab = async (page, k) => { await page.locator(`#match .mtabs [data-k="${k}"]`).click(); await page.waitForTimeout(150); };
const box = (page, t) => page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: t }) });
const noScroll = page => page.evaluate(() => document.querySelector('#match').scrollWidth - document.querySelector('#match').clientWidth);

test('NBA terminé : Match avec écart, probabilité signée ESPN, lecture à règles fixes et meilleurs joueurs comme les Joueurs clés', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, NY);
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Joueurs', 'Action par action', 'Classement']);
  expect(await boxes(page)).toEqual(['L’histoire du match', 'Meilleurs joueurs', 'En chiffres', 'La courbe du match', 'À savoir']);
  // une boîte, deux boutons : l'écart au score d'abord, la probabilité au toucher
  const w = box(page, 'La courbe du match');
  await expect(w.locator('[data-act="md-c"]')).toHaveText(['Écart au score', 'Probabilité']);
  await expect(w.locator('[data-act="md-c"]').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(w.locator('svg')).toHaveCount(1);
  await expect(w).toContainText('Plus gros écart : 17 points pour Utah, 5 points pour New York.');
  await expect(w).toContainText('Plus grosse série : 13-2 pour Utah en 2 min.');
  const p = await curve(page, 'Probabilité');
  await expect(p.locator('svg')).toHaveCount(1); await expect(p).not.toContainText('Plus gros écart');
  await expect(p).toContainText('Estimation ESPN');
  await expect(p).toContainText('ne fait aucun pronostic');
  await expect(p).toContainText('Au plus bas, Utah n’avait que 17 %');
  const r = box(page, 'L’histoire du match');
  await expect(r.locator('.mxrd')).toHaveText(['Utah a signé la plus grosse série du match : 13-2 en 2 min, au 4e quart-temps (de 112-106 à 125-108).', 'Utah a creusé l’écart au 1er quart-temps (30-23).']);
  await expect(await method(r)).toContainText('Règles fixes de FanSight');
  // meilleurs joueurs : les deux équipes en cartes, tous leurs chiffres visibles ; « Voir la liste » rend une équipe à la fois
  const c = box(page, 'Meilleurs joueurs').locator('.cgp'); await expect(c.first()).toContainText('Lauri Markkanen'); await expect(c.first().locator('.cgi span')).toHaveText('30points'); await expect(c.first()).toContainText('Meilleur marqueur'); await expect(c.nth(1).locator('.cgi span')).toHaveText('29points');
  expect((await c.allTextContents()).join(' ')).not.toMatch(/undefined|NaN|PTS/);
  await box(page, 'Meilleurs joueurs').locator('.ptmr').click(); const l = box(page, 'Meilleurs joueurs');
  await expect(l.locator('.lhseg button')).toHaveText(['Jazz', 'Knicks']);
  await expect(l.locator('.amkp')).toHaveCount(3);
  await expect(l.locator('.amkp .amkt em')).toHaveText(['Meilleur marqueur', 'Meilleur rebondeur', 'Meilleur passeur']);
  await expect(l.locator('.amkp').first().locator('.amkt>b')).toHaveText('Lauri Markkanen');
  await expect(l.locator('.amkp').first().locator('.amks span.hi b')).toHaveText('30');
  await l.locator('.lhseg button', { hasText: 'Knicks' }).click();
  await expect(box(page, 'Meilleurs joueurs').locator('.amkp').first().locator('.amks span.hi b')).toHaveText('29');
  await box(page, 'Meilleurs joueurs').locator('.ptmr').click(); await expect(c.first()).toBeVisible();
  expect(errs).toEqual([]);
});

test('NBA terminé : Stats (tirs par zone, répartition, indices calculés), Joueurs (feuille complète) et Action par action en français', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, NY);
  await tab(page, 'stats');
  expect(await boxes(page)).toEqual(['Carte des tirs', 'Répartition des points', 'Indices du match', 'Équipes', 'Par quart-temps']);
  const sh = box(page, 'Carte des tirs');
  await expect(sh.locator('svg circle, svg .bkm, svg .bkx').first()).toBeVisible();
  for (const z of ['Raquette', 'Mi-distance', '3 points dans le coin', '3 points de face']) await expect(sh).toContainText(z);
  const ix = box(page, 'Indices du match');
  await expect(ix).toContainText('124,3'); await expect(ix).toContainText('116,6'); await expect(ix).toContainText('Calcul FanSight');
  await tab(page, 'players');
  const t = page.locator('#match .ptable');
  await expect(t).toHaveCount(2);
  await expect(t.first().locator('tr.bkg')).toHaveText([/Cinq de départ/, /Banc/]);
  await expect(t.first().locator('thead')).toContainText('+/-');
  await expect(page.locator('#match .bkdn').first()).toContainText('N’ont pas joué');
  await tab(page, 'pbp');
  // le dernier quart-temps ouvert, les autres repliés avec leur score de fin
  const rows = page.locator('#match .bkp');
  expect(await periods(page)).toEqual(['4e quart-temps', '3e quart-temps', '2e quart-temps', '1er quart-temps']);
  await expect(page.locator('#match .nfdv.on')).toHaveCount(1); await expect(period(page, 4)).toHaveClass(/\bon\b/);
  await expect(page.locator('#match .nfdh .s')).toHaveText(['127-114', '103-90', '65-59', '30-23']); // ceux qu'ESPN donne quart-temps par quart-temps
  const q4 = await rows.count(); await openPeriods(page);
  expect(await rows.count()).toBeGreaterThan(q4); expect(await rows.count()).toBeGreaterThan(100);
  const txt = (await rows.allTextContents()).join('\n');
  expect(txt).toMatch(/réussit un tir à 3 points à \d+,\d\u00a0m/);
  expect(txt).not.toMatch(/\b(makes|misses|rebound|turnover|foul)\b/i);
  // Paniers et quart-temps
  await page.locator('#match [data-act="bk-f"][data-k="p"]').click(); await page.waitForTimeout(100);
  expect((await page.locator('#match .bkp').allTextContents()).every(s => /réussit/.test(s))).toBe(true);
  expect(await period(page, 4).locator('.bkp').count()).toBeGreaterThan(5);
  await period(page, 1).locator('.nfdh').click(); await expect(period(page, 1).locator('.bkp')).toHaveCount(0); // un quart-temps se replie aussi
  expect(errs).toEqual([]);
});

test('direct simulé (QT3, 6:00) : trait du direct, probabilité du moment, rien qui demande la feuille finale', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, LIVE, { width: 320 });
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Joueurs', 'Action par action', 'Classement']);
  const b = await boxes(page);
  expect(b.slice(0, 2)).toEqual(['L’histoire du match', 'La courbe du match']);
  expect(b).not.toContain('Meilleurs joueurs');
  // la dernière action sous le score, et elle mène à l'action par action
  await expect(page.locator('#match .score .mdla')).toContainText('Balle perdue');
  await expect(box(page, 'La courbe du match').locator('.pill.live')).toHaveText('En direct');
  await expect(box(page, 'La courbe du match').locator('svg .now')).toHaveCount(1);
  await expect(await curve(page, 'Probabilité')).toContainText('En ce moment : New York 40 %, Utah 60 %.');
  expect(await noScroll(page)).toBeLessThanOrEqual(0);
  for (const k of ['stats', 'players', 'pbp']) { await tab(page, k); expect(await noScroll(page)).toBeLessThanOrEqual(0); }
  expect(errs).toEqual([]);
});

test('NCAA : mi-temps, pas de plus-moins, actions écrites autrement par ESPN lues aussi', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, LSU, { width: 390 });
  await expect(box(page, 'La courbe du match')).toContainText('MT2');
  await expect(box(page, 'L’histoire du match').locator('.mxrd').first()).toHaveText('LSU a signé la plus grosse série du match : 17-2 en 7 min, en 2e mi-temps (de 41-38 à 43-55).');
  await tab(page, 'stats');
  expect(await boxes(page)).toContain('Par mi-temps');
  await tab(page, 'players');
  await expect(page.locator('#match .ptable thead').first()).not.toContainText('+/-');
  await tab(page, 'pbp');
  expect(await periods(page)).toEqual(['2e mi-temps', '1re mi-temps']); await openPeriods(page);
  const txt = (await page.locator('#match .bkp').allTextContents()).join('\n');
  expect(txt).toContain('réussit un dunk');
  expect(txt).toMatch(/Faute de [A-Z]/);
  expect(txt).not.toMatch(/\b(subbing|Foul on|Jump Ball|MadeFreeThrow)\b/);
  expect(errs).toEqual([]);
});

// Carte des actions (demande du 27 décembre 2026, validée le 28) : en tête de l'onglet Action par action, les actions qu'ESPN place sur le terrain
const lv = page => box(page, 'Carte des actions');
const lvPick = (page, id, k) => page.evaluate(([id, k]) => { const g = findGame(id); const J = D.summary[id].j; const A = g.sport === 'basketball' ? bkLvActs(g, J) : g.sport === 'hockey' ? nhLvActs(g, J) : mbLvActs(g, J);
  let ix = -1; A.forEach((a, n) => { if (a.k === k) ix = n; }); UI.lvg = id; UI.lvi = ix; renderMatch(); return ix; }, [id, k]);

test('carte des actions NBA, match terminé : en tête, la dernière action, la frise en français', async ({ page }) => {
  await open(page, NY);
  await expect(lv(page)).toHaveCount(0);
  await tab(page, 'pbp');
  expect((await boxes(page))[0]).toBe('Carte des actions');
  const b = lv(page);
  await expect(b.locator('.bkfl')).toHaveCount(1); await expect(b.locator('.lvon')).toHaveCount(0); await expect(b.locator('.lvpu')).toHaveCount(0);
  await expect(b.locator('.lvc')).toHaveCount(14); await expect(b.locator('.lvc').last()).toHaveClass(/on/);
  for (let k = 0; k < 14; k++) {
    await b.locator('.lvc').nth(k).click();
    expect(await b.locator('.lvac p').textContent()).not.toMatch(/\b(makes|misses|rebound|turnover|foul|assists)\b/i);
    expect(['Panier', 'Panier à 3 pts', 'Tir manqué', '3 pts manqué', 'Rebond offensif', 'Rebond défensif', 'Perte de balle', 'Faute']).toContain(await b.locator('.lvtg').textContent());
  }
  await expect(b.locator('.bxs')).toContainText('actions situées par ESPN');
  await expect(page.locator('#match .bkp').first()).toBeVisible(); // l'action par action reste dessous
});

test('carte des actions NBA : un panier à 3 points va au panier et s’allume, un tir manqué s’arrête à côté', async ({ page }) => {
  await open(page, NY); await tab(page, 'pbp'); const b = lv(page);
  expect(await lvPick(page, NY, 'm3')).toBeGreaterThan(0);
  await expect(b.locator('.lvtg')).toHaveText('Panier à 3 pts'); await expect(b.locator('.lvsh')).toHaveCount(1); await expect(b.locator('.lvgo')).toHaveCount(1);
  await expect(b.locator('.lvac p')).toContainText('réussit un tir à 3 points');
  await lvPick(page, NY, 'x2');
  await expect(b.locator('.lvtg')).toHaveText('Tir manqué'); await expect(b.locator('.lvmx')).toHaveCount(1); await expect(b.locator('.lvgo')).toHaveCount(0);
  await lvPick(page, NY, 'rd');
  await expect(b.locator('.lvtg')).toHaveText('Rebond défensif'); await expect(b.locator('.lvsh')).toHaveCount(0);
});

test('carte des actions NBA pendant le match (simulation) : la dernière action bat, « Dernière action », et Lecture', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-17T22:18:00Z') });
  await open(page, LIVE); await tab(page, 'pbp'); const b = lv(page);
  await expect(b).not.toContainText('direct'); await expect(b.locator('.lvpu')).toHaveCount(1);
  await b.locator('.lvb').nth(1).click();
  await expect(b.locator('.lvbk')).toHaveText('Dernière action'); await expect(b.locator('.lvpu')).toHaveCount(0);
  await b.locator('.lvbk').click(); await expect(b.locator('.lvbk')).toHaveCount(0);
  await b.locator('.lvpl').click(); await expect(b.locator('.lvbk')).toHaveText('Dernière action');
  await page.clock.runFor(2700 * 11);
  await expect(b.locator('.lvbk')).toHaveCount(0); await expect(b.locator('.lvc').last()).toHaveClass(/on/);
});

test('carte des actions NBA à 320 px : rien ne déborde', async ({ page }) => {
  await open(page, NY, { width: 320 }); await tab(page, 'pbp');
  await expect(lv(page)).toHaveCount(1);
  expect(await noScroll(page)).toBe(0);
});
