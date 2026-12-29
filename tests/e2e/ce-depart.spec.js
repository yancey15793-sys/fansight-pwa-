import { test, expect, boot, homeReady, FAVS, method } from '../support/fixtures.js';

// N° 2 de la liste du 29 décembre 2026 au soir : « Ce départ face aux autres » (fonctions `hs…`, `teamDebut`), en tête de l'onglet Saisons.
// La saison en cours vient des calendriers du rythme (rythme.spec.js), au 17 décembre 2026 : Liverpool 26 points en 15 matchs, les Knicks 15-12.
// Les saisons passées sont fabriquées ici, au format d'ESPN : une suite de V, N, D par saison.
const box = page => page.locator('#page section[aria-labelledby="csb"]');
const ev = (id, tid, y, i, r, o = {}) => { const [a, b] = r === 'V' ? [2, 1] : r === 'N' ? [1, 1] : [1, 2], h = i % 2 === 0, d = new Date(Date.UTC(o.d || y, 7, 10 + i * 3, 15)).toISOString().replace('.000', '');
  const me = { homeAway: h ? 'home' : 'away', winner: a > b, team: { id: tid, displayName: 'Club' }, score: { value: a, displayValue: String(a) } }, op = { homeAway: h ? 'away' : 'home', winner: b > a, team: { id: String(o.op || 331), displayName: 'Rivaux' }, score: { value: b, displayValue: String(b) } };
  return { id: String(id), date: d, name: 'x', ...(o.st ? { seasonType: o.st } : {}), competitions: [{ id: String(id), date: d, status: { type: { name: 'STATUS_FINAL', state: 'post', completed: true } }, competitors: h ? [me, op] : [op, me] }] }; };
// S : { année: suite } ; une année absente : le club n'était pas dans ce championnat ; 'x' : ESPN ne répond pas
const passe = async (page, path, tid, S, back = 0) => { const lus = []; await page.route(new RegExp(`${path}/teams/${tid}/schedule\\?season=\\d+&fs-idx=1`), r => { const y = +/season=(\d+)/.exec(r.request().url())[1]; lus.push(y); const s = S[y]; if (s === 'x') return r.fulfill({ status: 500, body: '' });
  const events = [...(s || '')].map((c, i) => ev(y * 100 + i, tid, y, i, c, { op: 300 + i % 19, d: y - back })); return r.fulfill({ json: { status: 'success', team: { id: tid }, season: { year: 2026 }, ...(events.length ? { requestedSeason: { year: y } } : {}), events } }); }); return lus; };
const ouvre = async (page, lk, id) => { await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]); await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="sea"]').click(); };
const f = (v, n, d, reste = 'D') => ('V'.repeat(v) + 'N'.repeat(n) + 'D'.repeat(d)).padEnd(38, reste);
// au bout de 15 matchs : 39, 27, 26, 28, 16 et 27 points ; 2022 : 37 matchs chez ESPN ; 2019 : arrêtée après 28 ; 2018 : autre division ; 2017 : pas de réponse
const LIV = { 2025: f(13, 0, 3, 'V'), 2024: f(9, 0, 7), 2023: f(8, 2, 6), 2022: f(16, 0, 0).slice(0, 37), 2021: f(9, 1, 6), 2020: f(5, 1, 10), 2019: f(9, 0, 7).slice(0, 28), 2017: 'x' };

test('Liverpool : le rang parmi ses saisons, les plus proches, une frise à parcourir, lue une seule fois', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); const lus = await passe(page, 'eng\\.1', '364', LIV);
  await boot(page); await homeReady(page); const n = await page.evaluate(async () => { openTeam('pl', '364'); for (let i = 0; i < 80 && !(ryState(pgTop()) || {}).ln; i++) await new Promise(r => setTimeout(r, 100)); const l = ryState(pgTop()).ln; return [l.length, l[l.length - 1].v]; });
  expect(n).toEqual([15, 26]); await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="sea"]').click(); const b = box(page);
  await expect(b.locator('h2')).toHaveText('Ce départ face aux autres'); await expect(b.locator('.ryln')).toHaveText('26 points après 15 matchs : son 5e total en 7 saisons, à égalité avec 2023-24.', { timeout: 15000 });
  await expect(b.locator('.rynt')).toHaveText('Le meilleur : 39 points en 2025-26. Le plus faible : 16 points en 2020-21.');
  // une colonne par saison depuis la première connue ; les saisons à part gardent une place, sans hauteur
  await expect(b.locator('.csf .rvfx>span')).toHaveCount(8); await expect(b.locator('.csf i.z')).toHaveCount(1); await expect(b.locator('.csf i.c')).toHaveCount(1); await expect(b.locator('.csx span')).toHaveText(['2019-20', '2026-27']);
  await expect(b.locator('.csh ~ .hsr > b')).toHaveText(['26 pts', '27 pts', '27 pts']); await expect(b.locator('.csh ~ .hsr > span')).toHaveText(['2023-24', '2024-25', '2019-20']);
  await expect(b.locator('.csc .hsr')).toHaveText(/^2026-2726\spts\s*En cours/);
  // le clavier ou le doigt : la saison choisie est dite, et gardée
  const g = b.locator('.rvrg'); await g.focus(); await page.keyboard.press('ArrowLeft'); await expect(b.locator('.csc .hsr')).toHaveText(/^2025-2639\spts/); await expect(g).toHaveAttribute('aria-valuetext', '2025-26 : 39 points après 15 matchs');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft'); await expect(b.locator('.csc .hsr')).toHaveText(/^2022-23Incomplète chez ESPN/);
  await method(b); await expect(b.locator('.bxs')).toHaveText('Calcul FanSight d’après les résultats d’ESPN, en championnat, au même nombre de matchs joués. Les points retirés par décision ne sont pas comptés. 1 saison n’a pas répondu et manque ici. Un départ proche ne dit pas comment celui-ci finira.');
  // gardé sur l'appareil : au retour, seule la saison sans réponse est redemandée
  expect(lus.length).toBe(21); const st = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.histo'))); expect(Object.keys(st['pl:364'])).toHaveLength(20); expect(st['pl:364']['2018']).toBe(''); expect(st['pl:364']['2025']).toMatch(/^V300V301V302/);
  lus.length = 0; await page.evaluate(() => { HS.c = null; HS.bad = {}; renderPage(); }); await expect.poll(() => lus.join()).toBe('2017'); await expect(b.locator('.ryln')).toHaveText(/son 5e total en 7\ssaisons/);
  // une saison s'ouvre
  await b.locator('.csh ~ .hsr').first().click(); await expect.poll(() => page.evaluate(() => [pgTop().kind, pgTop().y])).toEqual(['sea', 2023]); expect(errs).toEqual([]);
});

test('Hull, promu : les saisons ailleurs sont dites, pas inventées ; moins de trois saisons, pas de boîte', async ({ page }) => {
  await passe(page, 'eng\\.1', '306', { 2016: f(3, 3, 10), 2014: f(3, 5, 8), 2013: f(5, 4, 7) }); await boot(page); await homeReady(page); await ouvre(page, 'pl', '306'); const b = box(page);
  await expect(b.locator('.ryln')).toHaveText(/en 4\ssaisons/, { timeout: 15000 }); await expect(b.locator('.csf .rvfx>span')).toHaveCount(14); await expect(b.locator('.csf i.z')).toHaveCount(10);
  await b.locator('.rvrg').focus(); await page.keyboard.press('ArrowLeft'); await expect(b.locator('.csc .hsr')).toHaveText(/^2025-26Pas en Premier League/);
  await page.evaluate(() => { const c = HS.c['pl:306']; c['2016'] = ''; renderPage(); }); await expect(b).toHaveCount(0); await expect(page.locator('#page section[aria-labelledby="ssl"]')).toBeVisible();
});

test('les barrages et les playoffs qu’ESPN mêle au championnat ne comptent pas, dans le rythme non plus', async ({ page }) => {
  await boot(page); await homeReady(page); const e = [ev(1, '182', 2025, 0, 'V'), ev(2, '182', 2025, 1, 'N', { st: { name: 'Regular Season' } })].concat(['Eastern Conference Playoffs - Round One', 'MLS Cup', 'Promotion Semifinals', 'Relegation Playoffs', 'Conference Semi-finals'].map((name, i) => ev(10 + i, '182', 2025, 3 + i, 'D', { st: { type: 13131, name } })));
  expect(await page.evaluate(e => ryGames({ events: e }, 'mls', '182').gs.map(g => g.id), e)).toEqual(['1', '2']);
});

test('Knicks non suivis : un bouton dit d’abord le poids ; mode sans spoiler : tout reste caché', async ({ page }) => {
  const S = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [2006 + i, ('V'.repeat(i) + 'D'.repeat(82)).slice(0, 82)])); const lus = await passe(page, 'basketball\\/nba', '18', S, 1);
  await boot(page, { store: { fav: ['liv'], onboarded: true, comp: 'all', spo0: 1 } }); await homeReady(page); await ouvre(page, 'nba', '18'); const b = box(page);
  await expect(b.locator('.slgo')).toHaveText('Comparer', { timeout: 15000 }); await expect(b.locator('.bxs')).toHaveText('Pour comparer, FanSight doit lire 21 saisons passées chez ESPN (environ 1,1 Mo), une seule fois.'); expect(lus).toEqual([]);
  await b.locator('.slgo').click(); await expect(b.locator('.ryln')).toHaveText('15 victoires et 12 défaites après 27 matchs : son 6e bilan en 22 saisons, à égalité avec 2020-21.', { timeout: 15000 }); expect(lus.length).toBe(21);
  await expect(b.locator('.csh ~ .hsr > b')).toHaveText(['15‑12', '16‑11', '14‑13']); await method(b); await expect(b.locator('.bxs')).not.toContainText('points retirés');
  await page.evaluate(() => { S.spoiler = { nba: true }; save(); renderPage(); }); await expect(b.locator('.lhempty b')).toHaveText('Résultats masqués'); await expect(b).not.toContainText('victoires');
  await b.locator('[data-act="ry-rev"]').click(); await expect(b.locator('.ryln')).toHaveText(/son 6e bilan/);
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : rien de coupé ni de débordant`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 }); await passe(page, 'eng\\.1', '364', LIV); await boot(page, { store: { fav: FAVS, onboarded: true, comp: 'all', spo0: 1, theme } }); await homeReady(page); await ouvre(page, 'pl', '364'); await expect(box(page).locator('.csf')).toBeVisible({ timeout: 15000 });
  expect(await box(page).evaluate(b => [document.documentElement.scrollWidth <= innerWidth, [...b.querySelectorAll('*')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline' && !x.closest('svg')).map(x => x.className + ' ' + x.textContent.slice(0, 40))])).toEqual([true, []]);
});
