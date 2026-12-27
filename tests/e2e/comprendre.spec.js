import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Comprendre (demande n° 9 de la liste du 27 décembre 2026) : les termes soulignés, la bulle d'une phrase, la page du lexique
// et l'interrupteur « Aide aux termes ». Sur le vrai résumé ESPN de Patriots–Chiefs (fixtures/match/nfl.json), arrêté au
// 3e quart-temps comme dans match-nfl.spec.js.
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

const tab = async (page, k) => { await page.locator(`#match .mtabs [data-k="${k}"]`).click(); await page.waitForTimeout(150); };
const pop = page => page.locator('#glpop');
const box = (page, t) => page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: t }) });

test('NFL en direct : la tentative soulignée, la bulle d’une phrase sous le terme, Échap la ferme', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, LIVE);
  const now = box(page, 'En ce moment');
  const t = now.locator('.glt[data-k="down"]');
  await expect(t).toHaveText(/^\de et (\d+|but)$/);
  await expect(now.locator('.glt')).toHaveText([/e et /, 'l’en-but', 'Ligne de mêlée', 'Premier essai à atteindre', 'Série en cours']);
  await t.click();
  await expect(pop(page)).toBeVisible();
  await expect(pop(page).locator('b')).toHaveText('Tentative');
  await expect(pop(page).locator('p')).toHaveText(/^L’attaque a quatre tentatives pour avancer de 10 yards/);
  await expect(t).toHaveAttribute('aria-expanded', 'true');
  const [b, r] = await Promise.all([pop(page).boundingBox(), t.boundingBox()]);
  expect(b.y).toBeGreaterThan(r.y + r.height - 1); // sous le terme
  await page.keyboard.press('Escape');
  await expect(pop(page)).toHaveCount(0);
  await expect(page.locator('#match')).toHaveClass(/\bon\b/); // Échap ne ferme que la bulle
  await expect(t).toBeFocused();
  // un autre terme, puis toucher ailleurs ferme la bulle
  await now.locator('.glt[data-k="los"]').click(); await expect(pop(page).locator('b')).toHaveText('Ligne de mêlée');
  await now.locator('.bxh h2').click(); await expect(pop(page)).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('feuilles et chiffres : les sigles mènent au lexique ; à 320 px la bulle tient dans l’écran', async ({ page }) => {
  await open(page, ID, { width: 320 });
  const k = box(page, 'En chiffres');
  await expect(k.locator('.stat small .glt')).toHaveText(['Premiers essais', 'Ballons perdus']);
  await tab(page, 'players');
  const th = page.locator('#match table.nfpt th .glt');
  expect(await th.count()).toBeGreaterThan(3);
  const td = page.locator('#match table.nfpt th .glt', { hasText: /^TD/ }).first();
  await td.scrollIntoViewIfNeeded(); await td.click();
  await expect(pop(page).locator('b')).toHaveText('Touchdown');
  const b = await pop(page).boundingBox();
  expect(b.x).toBeGreaterThanOrEqual(12); expect(b.x + b.width).toBeLessThanOrEqual(308);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('la page du lexique : le terme touché en évidence, la recherche, les sept sports', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, LIVE);
  await box(page, 'En ce moment').locator('.glt[data-k="los"]').click();
  await pop(page).locator('[data-act="gl-page"]').click();
  await expect(page.locator('#page .glhd h1')).toHaveText('Comprendre la NFL');
  await expect(page.locator('#page .gli.on dt')).toHaveText('Ligne de mêlée');
  await expect(page.locator('#page .glsp button')).toHaveText(['NFL', 'Basket', 'NHL', 'MLB', 'F1', 'Tennis', 'UFC']);
  const n = await page.locator('#page .gli').count(); expect(n).toBeGreaterThan(20);
  await page.locator('#glq').fill('quarterback');
  await expect(page.locator('#page .gli:visible dt')).toHaveText([/^Sack/, /^Quarterback/]);
  await page.locator('#glq').fill('zzz'); await expect(page.locator('#page .glno')).toBeVisible();
  await page.locator('#glq').fill('');
  await page.locator('#page .glsp [data-sp="baseball"]').click();
  await expect(page.locator('#page .glhd h1')).toHaveText('Comprendre la MLB');
  await expect(page.locator('#page .gli', { hasText: 'MPM' }).first()).toContainText('ramenés à 9 manches');
  await page.locator('#page [data-act="pg-back"]').click();
  await expect(page.locator('#page.on')).toHaveCount(0);
  await expect(page.locator('#match')).toHaveClass(/\bon\b/); // retour au match d'où l'on venait
  expect(errs).toEqual([]);
});

test('Aide aux termes coupée dans Préférences : plus rien de souligné, gardé ; le football n’a rien de souligné', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: ['L:nfl', 'L:pl'], glOff: true } });
  await homeReady(page);
  expect(await page.evaluate(() => [glOn(), glA('baseball', 'MPM'), glW('football', 'down', '3e et 7')])).toEqual([false, 'MPM', '3e et 7']);
  await page.evaluate(() => { S.glOff = false; save(); });
  expect(await page.evaluate(() => glA('baseball', 'MPM'))).toContain('class="glt"');
  expect(await page.evaluate(() => [glA('soccer', 'J'), glA('baseball', 'PM'), glA('football', 'PM')])).toEqual(['J', expect.stringContaining('data-k="er"'), 'PM']);
  await page.evaluate(() => { S.glOff = 'oui'; save(); });
  await page.reload(); await homeReady(page);
  expect(await page.evaluate(() => S.glOff)).toBeUndefined(); // valeur mal formée écartée : l'aide revient
});
