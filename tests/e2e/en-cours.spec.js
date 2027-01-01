import { test, expect, boot, homeReady } from '../support/fixtures.js';

// « Tu arrives en cours de match » (idée C de la liste du 29 décembre 2026) : le film « Le match en une minute » pendant un match, puis le direct.
// Le match et son résumé sont fabriqués au format d'ESPN, comme dans minute.spec.js.
const CORS = { 'access-control-allow-origin': '*' }, T = { 364: ['Liverpool', 'LIV'], 331: ['Brighton', 'BHA'] };
const ev = (id, ty, m, n, team, who, x = {}) => ({ id: String(id), type: { text: ty }, scoringPlay: !!x.sc, shootout: false, clock: { value: Math.min(m, 45 * n) * 60, displayValue: x.lab || m + "'" }, period: { number: n }, ...(team ? { team: { id: String(team) } } : {}),
  participants: [who, x.as].filter(Boolean).map(z => ({ athlete: { displayName: z, shortName: z } })) });
const ALL = [ev(1, 'Kickoff', 0, 1), ev(2, 'Goal', 20, 1, 331, 'Danny Welbeck', { sc: 1, as: 'Yankuba Minteh' }), ev(3, 'Red Card', 33, 1, 331, 'João Pedro'), ev(4, 'Halftime', 45, 1), ev(5, 'Penalty - Scored', 60, 2, 364, 'Mohamed Salah', { sc: 1 }), ev(6, 'Goal', 71, 2, 364, 'Alexander Isak', { sc: 1 })];
// l'état à la minute m : { n : actions connues, h, a : score de l'en-tête }
const st = (m, n, name) => ({ period: n, displayClock: m, type: { name: name || (n === 1 ? 'STATUS_FIRST_HALF' : 'STATUS_SECOND_HALF'), state: 'in', completed: false } });
const sum = ({ m = "63'", n = 2, k = 5, h = 1, a = 1, name } = {}) => ({ header: { id: '920001', season: { type: 2 }, competitions: [{ id: '920001', status: st(m, n, name), competitors: [{ id: '364', homeAway: 'home', score: String(h), team: { id: '364' } }, { id: '331', homeAway: 'away', score: String(a), team: { id: '331' } }] }] }, format: { regulation: { periods: 2, clock: 2700 } }, boxscore: { teams: [] }, keyEvents: ALL.slice(0, k) });
const game = ({ m = "63'", n = 2, h = 1, a = 1, name } = {}) => { const d = '2026-12-17T21:00:00Z', s = st(m, n, name); const side = (t, ha, sc) => ({ id: String(t), homeAway: ha, score: String(sc), team: { id: String(t), displayName: T[t][0], shortDisplayName: T[t][0], abbreviation: T[t][1], logo: '' } });
  return { id: '920001', date: d, name: 'x', shortName: 'x', status: s, competitions: [{ id: '920001', date: d, status: s, competitors: [side(364, 'home', h), side(331, 'away', a)] }] }; };
const start = async (page, o = {}, store = {}, rm = 'no-preference') => {
  await page.emulateMedia({ reducedMotion: rm }); const S = { j: sum(o) }; await page.route(/summary\?event=920001/, r => (S.n = (S.n || 0) + 1, S.down) ? r.fulfill({ status: 503, body: '', headers: CORS }) : r.fulfill({ json: S.j, headers: CORS }));
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl'], ...store } }); await homeReady(page);
  await page.evaluate(g => { const x = normGame(g, 'pl'); D.extra[x.id] = x; openMatch(x.id); }, game(o)); await expect(page.locator('#match .chips.mtabs')).toBeVisible(); return S; };
const btn = page => page.locator('#match .mnbt'), last = page => page.locator('#mnls li').first();
const toEnd = page => page.evaluate(() => { mnPlay(false); MN.s = MN.lf.f.D - .2; mnPlay(true); });

test('le bouton, le film en vingt secondes au plus, l’instant présent, puis le retour au direct', async ({ page }) => {
  await start(page); await expect(btn(page).locator('b')).toHaveText('Tu arrives en cours de match ?'); await expect(btn(page).locator('small')).toHaveText(/^3 moments clés en \d+\ss, puis le direct$/);
  await btn(page).click(); await expect(page.locator('#page .pgt')).toHaveText('Depuis le début du match'); await expect(page.locator('#page .mngo')).toBeHidden();
  expect(await page.evaluate(() => [MN.lf.f.D <= 20, MN.lf.f.E.map(e => e.m.b)])).toEqual([true, ['Danny Welbeck', 'João Pedro', 'Mi-temps', 'Mohamed Salah', 'En direct · 63e minute']]);
  await toEnd(page); await expect(page.locator('#mnck')).toHaveText('En direct · 63e minute'); await expect(page.locator('#mnck')).toHaveClass(/lv/); await expect(last(page)).toHaveText('En direct · 63e minute1–1'); await expect(page.locator('#page .mngo')).toBeVisible();
  // la courbe s'arrête à la 63e minute : la suite reste vide
  expect(await page.evaluate(() => +document.querySelector('#mncu').getAttribute('x1') / MN_W)).toBeCloseTo(63 / 90, 2);
  await expect.poll(() => page.evaluate(() => PG.stack.length), { timeout: 6000 }).toBe(0); await expect(page.locator('#match .mft>b')).toHaveText(['1', '1']);
});

test('toucher la page annule le retour ; « Voir le direct » y ramène', async ({ page }) => {
  await start(page); await btn(page).click(); await toEnd(page); await expect(page.locator('#mnpl')).toHaveAttribute('aria-label', 'Revoir le film'); await page.locator('#mnls li').nth(1).click(); await page.waitForTimeout(3200);
  expect(await page.evaluate(() => PG.stack.length)).toBe(1); await expect(page.locator('#mnpl')).toHaveAttribute('aria-label', 'Revoir le film');
  await page.locator('#page .mngo').click(); await expect.poll(() => page.evaluate(() => PG.stack.length)).toBe(0); await expect(page.locator('#match .mft>b')).toHaveText(['1', '1']);
});

test('toucher la page dès que « Voir le direct » apparaît, juste avant la dernière image, annule aussi le retour ; revoir le film le rend', async ({ page }) => {
  await start(page); await btn(page).click();
  await page.evaluate(() => { mnPlay(true); MN.s = MN.lf.f.D - .2; mnDraw(findGame('920001'), MN.lf.f, true); document.querySelector('#mnls li').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
  await expect(page.locator('#mnpl')).toHaveAttribute('aria-label', 'Revoir le film'); await page.waitForTimeout(3200); expect(await page.evaluate(() => PG.stack.length)).toBe(1);
  await toEnd(page); await expect.poll(() => page.evaluate(() => PG.stack.length), { timeout: 6000 }).toBe(0);
});

test('le film est figé à l’ouverture : un but marqué pendant qu’il passe attend le direct', async ({ page }) => {
  const S = await start(page); await btn(page).click(); await page.evaluate(() => { mnPlay(false); mnSeek(3); });
  S.j = sum({ m: "71'", k: 6, h: 2 }); await page.evaluate(({ j, g }) => { D.summary['920001'].j = j; const x = normGame(g, 'pl'); Object.assign(findGame(x.id), x); renderPage(); renderMatch(); }, { j: S.j, g: game({ m: "71'", h: 2 }) });
  await page.evaluate(() => mnSeek(999)); await expect(page.locator('#mnck')).toHaveText('En direct · 63e minute'); await expect(page.locator('#page .mnsc .n')).toHaveText('1–1'); await expect(page.locator('#mnls')).not.toContainText('Isak');
  await page.locator('#page .mngo').click(); await expect(page.locator('#match .mft>b')).toHaveText(['2', '1']); await expect(btn(page).locator('small')).toHaveText(/^4 moments clés/);
});

test('le score d’ESPN en avance sur son déroulé : le film d’avant reste, sans inventer le but', async ({ page }) => {
  await start(page); await expect(btn(page)).toBeVisible(); const r = await page.evaluate(j => { const g = findGame('920001'); const f = mnFilm(g, j); return [f && f.n, f && f.nw, mnBuild(g, j)]; }, sum({ m: "71'", k: 5, h: 2 })); expect(r).toEqual([3, '63e minute', null]);
});

test('mi-temps, temps additionnel, et rien à montrer', async ({ page }) => {
  await start(page, { m: "45'", n: 1, k: 1, h: 0, a: 0, name: 'STATUS_HALFTIME' }); await expect(btn(page)).toHaveCount(0); // 0-0 sans rien : pas de bouton
  const nw = o => page.evaluate(({ j, g }) => { const x = normGame(g, 'pl'), f = mnBuild(x, j); return f && [f.nw, +f.E.at(-1).t.toFixed(3)]; }, { j: sum(o), g: game(o) });
  expect(await nw({ m: "45'", n: 1, k: 3, h: 0, a: 1, name: 'STATUS_HALFTIME' })).toEqual(['Mi-temps', .5]); expect(await nw({ m: "45'+2'", n: 1, k: 3, h: 0, a: 1 })).toEqual(['45e+2 minute', .5]); expect(await nw({ m: "90'+4'", n: 2, k: 6, h: 2, a: 1 })).toEqual(['90e+4 minute', 1]);
});

test('sans spoiler : aucun chiffre avant le film, puis le score est révélé et le direct reprend', async ({ page }) => {
  await start(page, {}, { spoiler: { liv: true } }); await expect(btn(page).locator('small')).toHaveText('Le score se découvre au fil du film, puis le direct'); expect(await btn(page).innerText()).not.toMatch(/\d/);
  await btn(page).click(); await page.evaluate(() => { mnPlay(false); mnSeek(0); }); expect(await page.locator('#page-in').innerText()).not.toMatch(/Welbeck|Salah|1–1|63/); expect(await page.evaluate(() => masked(findGame('920001')))).toBe(true);
  await toEnd(page); await expect.poll(() => page.evaluate(() => PG.stack.length), { timeout: 6000 }).toBe(0); await expect(page.locator('#match .mft>b')).toHaveText(['1', '1']);
});

test('animations réduites : pas de retour automatique', async ({ page }) => {
  await start(page, {}, {}, 'reduce'); await btn(page).click(); await toEnd(page); await expect(page.locator('#page .mngo')).toBeVisible({ timeout: 8000 }); await page.waitForTimeout(3200); expect(await page.evaluate(() => PG.stack.length)).toBe(1); await expect(page.locator('#page .mngo')).toBeVisible();
});

for (const w of [320, 390, 1024]) test(`rien ne dépasse à ${w} px`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 800 }); await start(page); await btn(page).click(); await page.evaluate(() => { mnPlay(false); mnSeek(999); });
  await expect.poll(() => page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('#page .mnw *, #page .mnct *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('svg'); }).length])).toEqual([true, 0]);
});

// La correction demandée avec l'intégration des compétitions (30 décembre 2026) : une réponse manquée d'ESPN vidait la page d'un match en direct jusqu'à la suivante.
test('une réponse manquée d’ESPN laisse le dernier résumé à l’écran, la suivante le met à jour', async ({ page }) => {
  const S = await start(page); await expect(btn(page).locator('small')).toHaveText(/^3 moments clés/); const heads = () => page.locator('#match .bxh h2').allTextContents(), l = await heads(); expect(l.length).toBeGreaterThan(0);
  const again = () => page.evaluate(async () => { await loadSummary(findGame(UI.match)); renderMatch(); });
  S.down = true; const n = S.n; await again(); expect(S.n).toBeGreaterThan(n); // ESPN a bien été interrogé, et a refusé
  await expect(btn(page).locator('small')).toHaveText(/^3 moments clés/); expect(await heads()).toEqual(l);
  S.down = false; S.j = sum({ m: "75'", k: 6, h: 2 }); await again(); await expect(btn(page).locator('small')).toHaveText(/^4 moments clés/);
});
