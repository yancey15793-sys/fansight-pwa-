import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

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
  expect(await boxes(page)).toEqual(['Écart au score', 'Probabilité de victoire', 'Lecture FanSight', 'En chiffres', 'Meilleurs joueurs']);
  const w = box(page, 'Écart au score');
  await expect(w.locator('svg')).toHaveCount(1);
  await expect(w).toContainText('Plus gros écart : 17 points pour Utah, 5 points pour New York.');
  await expect(w).toContainText('Plus grosse série : 13-2 pour Utah en 2 min.');
  const p = box(page, 'Probabilité de victoire');
  await expect(p).toContainText('Estimation ESPN');
  await expect(p).toContainText('ne fait aucun pronostic');
  await expect(p).toContainText('Au plus bas, Utah n’avait que 17 %');
  const r = box(page, 'Lecture FanSight');
  await expect(r.locator('.mxrd')).toHaveText(['Utah a signé la plus grosse série du match : 13-2 en 2 min, au 4e quart-temps (de 112-106 à 125-108).', 'Utah a creusé l’écart au 1er quart-temps (30-23).']);
  await expect(r.locator('.bxs')).toContainText('Règles fixes de FanSight');
  // meilleurs joueurs : une équipe à la fois, trois lignes (marqueur, rebondeur, passeur), chiffres du match
  const l = box(page, 'Meilleurs joueurs');
  await expect(l.locator('.lhseg button')).toHaveText(['Jazz', 'Knicks']);
  await expect(l.locator('.amkp')).toHaveCount(3);
  await expect(l.locator('.amkp .amkt em')).toHaveText(['Meilleur marqueur', 'Meilleur rebondeur', 'Meilleur passeur']);
  await expect(l.locator('.amkp').first().locator('.amkt>b')).toHaveText('Lauri Markkanen');
  await expect(l.locator('.amkp').first().locator('.amks span.hi b')).toHaveText('30');
  await l.locator('.lhseg button', { hasText: 'Knicks' }).click();
  await expect(box(page, 'Meilleurs joueurs').locator('.amkp').first().locator('.amks span.hi b')).toHaveText('29');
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
  const rows = page.locator('#match .bkp');
  expect(await rows.count()).toBeGreaterThan(100);
  const txt = (await rows.allTextContents()).join('\n');
  expect(txt).toMatch(/réussit un tir à 3 points à \d+,\d\u00a0m/);
  expect(txt).not.toMatch(/\b(makes|misses|rebound|turnover|foul)\b/i);
  // Paniers et quart-temps
  await page.locator('#match [data-act="bk-f"][data-k="p"]').click(); await page.waitForTimeout(100);
  expect((await page.locator('#match .bkp').allTextContents()).every(s => /réussit/.test(s))).toBe(true);
  await page.locator('#match [data-act="bk-q"][data-k="4"]').click(); await page.waitForTimeout(100);
  expect(await page.locator('#match .bkp').count()).toBeGreaterThan(5);
  expect(errs).toEqual([]);
});

test('direct simulé (QT3, 6:00) : trait du direct, probabilité du moment, rien qui demande la feuille finale', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, LIVE, { width: 320 });
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Joueurs', 'Action par action', 'Classement']);
  const b = await boxes(page);
  expect(b.slice(0, 3)).toEqual(['Écart au score', 'Probabilité de victoire', 'Lecture FanSight']);
  expect(b).not.toContain('Meilleurs joueurs');
  await expect(box(page, 'Écart au score').locator('.pill.live')).toHaveText('En direct');
  await expect(box(page, 'Écart au score').locator('svg .now')).toHaveCount(1);
  await expect(box(page, 'Probabilité de victoire')).toContainText('En ce moment : New York 40 %, Utah 60 %.');
  expect(await noScroll(page)).toBeLessThanOrEqual(0);
  for (const k of ['stats', 'players', 'pbp']) { await tab(page, k); expect(await noScroll(page)).toBeLessThanOrEqual(0); }
  expect(errs).toEqual([]);
});

test('NCAA : mi-temps, pas de plus-moins, actions écrites autrement par ESPN lues aussi', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, LSU, { width: 390 });
  await expect(box(page, 'Écart au score')).toContainText('MT2');
  await expect(box(page, 'Lecture FanSight').locator('.mxrd').first()).toHaveText('LSU a signé la plus grosse série du match : 17-2 en 7 min, en 2e mi-temps (de 41-38 à 43-55).');
  await tab(page, 'stats');
  expect(await boxes(page)).toContain('Par mi-temps');
  await tab(page, 'players');
  await expect(page.locator('#match .ptable thead').first()).not.toContainText('+/-');
  await tab(page, 'pbp');
  await expect(page.locator('#match [data-act="bk-q"]')).toHaveText(['Tout le match', 'MT1', 'MT2']);
  const txt = (await page.locator('#match .bkp').allTextContents()).join('\n');
  expect(txt).toContain('réussit un dunk');
  expect(txt).toMatch(/Faute de [A-Z]/);
  expect(txt).not.toMatch(/\b(subbing|Foul on|Jump Ball|MadeFreeThrow)\b/);
  expect(errs).toEqual([]);
});
