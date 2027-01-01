import { test, expect, boot, homeReady, FAVS, clubTab, method } from '../support/fixtures.js';

// Idée D de la liste du 29 décembre 2026 : « Le calendrier qui l'attend » dans l'onglet Matchs d'un club (fonctions `av…`) : les prochains matchs
// de toutes les compétitions, le rang du jour des adversaires, les jours de repos et la distance des déplacements.
// L'horloge des tests est au jeudi 17 décembre 2026 ; calendriers d'ESPN enregistrés le 26 décembre 2026.
const box = page => page.locator('#page section[aria-labelledby="avb"]');
const VILLES = { Liverpool: ['England', 53.411, -2.978, 552267], Hull: ['England', 53.745, -0.336, 314018], Birmingham: ['England', 52.481, -1.9, 1144919], Sunderland: ['England', 54.905, -1.381, 335415], Nottingham: ['England', 52.954, -1.15, 729977] };
// le géocodage d'Open-Meteo : `villes` par nom ; un nom absent ne donne rien
const geo = async (page, villes, cc = 'GB') => { const lus = []; await page.route('https://geocoding-api.open-meteo.com/**', r => { const n = new URL(r.request().url()).searchParams.get('name'); lus.push(n); const v = villes[n];
  return r.fulfill({ json: v ? { results: [{ name: n, admin1: v[0], country_code: cc, feature_code: 'PPLA', latitude: v[1], longitude: v[2], population: v[3] }] } : {} }); }); return lus; };
const club = async (page, lk, id) => { await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]); await expect(page.locator('#page section[aria-labelledby="wkb"] button.cgl')).toBeVisible({ timeout: 15000 }); await clubTab(page, 'matchs'); };
const T = (id, n) => ({ id: String(id), displayName: n, shortDisplayName: n, abbreviation: n.slice(0, 3).toUpperCase(), logos: [] });
// un match du calendrier d'un club de Premier League
const ev = (id, date, home, away, city, o = {}) => ({ id: String(id), date, name: 'x', league: { slug: o.slug || 'eng.1' }, season: { year: 2026 }, timeValid: true, competitions: [{ id: String(id), date, timeValid: o.tba ? false : true, neutralSite: false,
  venue: { fullName: 'Stade', address: city ? { city, country: 'England' } : {} }, status: { type: { name: o.name || (o.post ? 'STATUS_FULL_TIME' : 'STATUS_SCHEDULED'), state: o.post ? 'post' : 'pre', completed: !!o.post } },
  competitors: [{ homeAway: 'home', team: T(...home), ...(o.post ? { score: { value: 1, displayValue: '1' } } : {}) }, { homeAway: 'away', team: T(...away), ...(o.post ? { score: { value: 0, displayValue: '0' } } : {}) }] }] });
const LIV = [364, 'Liverpool'], HUL = [306, 'Hull'], AVL = [362, 'Aston Villa'];
const sched = (page, evs) => page.route(/soccer\/all\/teams\/364\/schedule/, r => r.fulfill({ json: { events: /fixture=true/.test(r.request().url()) ? evs.filter(e => e.competitions[0].status.type.state === 'pre') : evs.filter(e => e.competitions[0].status.type.state !== 'pre') } }));

test('Liverpool : la phrase, trois chiffres, un match par ligne avec le rang et le repos, dans l’onglet Matchs', async ({ page }) => {
  await geo(page, VILLES); await boot(page); await homeReady(page); await club(page, 'pl', '364');
  const b = box(page); await expect(b.locator('h2')).toHaveText('Le calendrier qui l’attend');
  await expect(b.locator('.bxsub')).toHaveText('Ses 6 prochains matchs, du 19 décembre au 9 janvier');
  await expect(b.locator('.avs')).toHaveText('3 matchs en une semaine.');
  // Hull 178 km, Birmingham 126, Sunderland 196, Nottingham 132 à vol d’oiseau : 632 km, aller et retour
  await expect(b.locator('.avc > span')).toHaveText(['22jours pour 6 matchs', /^4déplacements, environ 1\s250\skm$/, '12erang moyen des adversaires']);
  const rows = b.locator('.avr'); await expect(rows).toHaveCount(6);
  await expect(rows.nth(0)).toContainText('Spurs'); await expect(rows.nth(0)).toContainText('À domicile'); await expect(rows.nth(0)).toContainText('Sam. 19 déc., 13:30'); await expect(rows.nth(0).locator('.r')).toHaveText('12e2 jours de repos');
  await expect(rows.nth(1)).toContainText('À l’extérieur'); await expect(rows.nth(1).locator('.r')).toHaveText('6e6 jours de repos');
  await expect(rows.nth(5)).toContainText('À l’extérieur · FA Cup');
  await method(b); await expect(b.locator('.bxs')).toHaveText('Rangs du jour d’après ESPN. Repos : les jours pleins entre deux matchs. Distance à vol d’oiseau entre les villes (Open-Meteo), aller et retour. Calcul FanSight.');
  // la première boîte sous la liste des matchs
  const titles = await page.locator('#page .lbx h2').allTextContents(); expect(titles[0]).toBe('Le calendrier qui l’attend');
  expect(await b.locator('.avs, .avr, .avc').evaluateAll(l => l.map(x => x.textContent).join(' '))).not.toMatch(/facile|difficile|favori|chance/i);
  await rows.nth(1).click(); await expect(page.locator('#match')).toBeVisible(); await expect(page.locator('#match')).toContainText('Hull');
});

test('Knicks : le bilan des adversaires et leur conférence ; sans toutes les villes, pas de distance', async ({ page }) => {
  await geo(page, {}, 'US'); await boot(page); await homeReady(page); await club(page, 'nba', '18');
  const b = box(page); await expect(b.locator('.avs')).toHaveText('3 matchs de suite à domicile.');
  await expect(b.locator('.avc > span')).toHaveText(['13jours pour 6 matchs', '3déplacements', /^40\s%de victoires chez les adversaires$/]);
  await expect(b.locator('.avr').first().locator('.r')).toHaveText('13eConférence Est1 jour de repos');
  await method(b); await expect(b.locator('.bxs')).not.toContainText('Distance');
});

test('les villes : le nom exact, une vraie ville, gardées sur l’appareil ; une donnée abîmée est écartée', async ({ page }) => {
  const lus = await geo(page, VILLES);
  await boot(page, { ls: { 'sifflet.geo': { 'hull|GB|': [53.745, -0.336], 'liverpool|GB|': ['x', 2], 'birmingham|GB|': [999, 0], 'pas une ville': 'abîmé' } } }); await homeReady(page); await club(page, 'pl', '364');
  await expect(box(page).locator('.avc > span').nth(1)).toContainText('environ');
  expect(lus).not.toContain('Hull'); expect(lus.sort()).toEqual(['Birmingham', 'Liverpool', 'Nottingham', 'Sunderland']);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.geo'))); expect(Object.keys(st).sort()).toEqual(['birmingham|GB|', 'hull|GB|', 'liverpool|GB|', 'nottingham|GB|', 'sunderland|GB|']); expect(st['birmingham|GB|']).toEqual([52.481, -1.9]);
  // ESPN écrit la ville de trois façons ; un hameau homonyme, un autre pays ou un nom proche ne comptent pas
  const r = await page.evaluate(async () => { const K = [['Salt Lake City', 'UT', ''], ['Miami', 'Florida', ''], ['Austin, Texas', '', 'USA'], ['Saint-Ouen, Paris', '', 'France'], ['Washington', 'DC', 'USA'], ['Montreal', 'QC', 'Canada'], ['Bayonne', 'France', ''], ['Istanbul', '', 'Türkiye']].map(avKey); return K.concat([!!AV_FIX['washington|US|DC']]); });
  expect(r).toEqual(['salt lake city|US|UT', 'miami|US|FL', 'austin|US|TX', 'saint ouen paris|FR|', 'washington|US|DC', 'montreal|CA|QC', 'bayonne|FR|', 'istanbul|TR|', true]);
  await page.unroute('https://geocoding-api.open-meteo.com/**');
  await page.route('https://geocoding-api.open-meteo.com/**', r => r.fulfill({ json: { results: [{ name: 'Roma', country_code: 'IT', latitude: 44.99, longitude: 11.1 }, { name: 'Romano', country_code: 'IT', latitude: 45, longitude: 9, population: 90000 }, { name: 'Roma', country_code: 'RO', latitude: 47, longitude: 26, population: 99000 }].concat(/language=it/.test(r.request().url()) ? [{ name: 'Roma', country_code: 'IT', latitude: 41.892, longitude: 12.511, population: 2318895 }] : []) } }));
  await page.evaluate(() => avGeo([['Roma', '', 'Italy'], ['Romano di Prova', '', 'Italy']])); await expect.poll(() => page.evaluate(() => avStore()['roma|IT|'])).toEqual([41.892, 12.511]); expect(await page.evaluate(() => avStore()['romano di prova|IT|'])).toBeUndefined();
});

test('match reporté sauté, match du lendemain signalé, heure à fixer, matchs de suite à l’extérieur', async ({ page }) => {
  await geo(page, VILLES);
  await sched(page, [ev(1, '2026-12-13T17:30Z', LIV, HUL, 'Liverpool', { post: 1 }), ev(2, '2026-12-18T20:00Z', LIV, AVL, 'Liverpool', { name: 'STATUS_POSTPONED' }), ev(3, '2026-12-20T17:30Z', HUL, LIV, 'Hull'), ev(4, '2026-12-21T17:30Z', AVL, LIV, 'Birmingham'), ev(5, '2026-12-29T05:00Z', HUL, LIV, 'Hull', { tba: 1 }), ev(6, '2027-03-20T17:30Z', LIV, AVL, 'Liverpool')]);
  await boot(page); await homeReady(page); await page.evaluate(() => openTeam('pl', '364')); await clubTab(page, 'matchs');
  const b = box(page), rows = b.locator('.avr'); await expect(rows).toHaveCount(3, { timeout: 15000 }); // le match reporté et celui de mars n'y sont pas
  await expect(b.locator('.avs')).toHaveText('Ses 3 prochains matchs sont tous à l’extérieur. Une fois 2 matchs en 2 jours.');
  await expect(rows.nth(0).locator('.r')).toContainText('6 jours de repos'); await expect(rows.nth(1).locator('.r .bb')).toHaveText('Le lendemain'); await expect(rows.nth(2)).toContainText('heure à fixer'); await expect(rows.nth(2).locator('.r')).toContainText('7 jours de repos');
  // Hull deux fois (178 km) et Birmingham (126 km), aller et retour
  await expect(b.locator('.avc > span').nth(1)).toHaveText(/^3déplacements, environ 970\skm$/);
});

test('mode sans spoiler : ni rang ni moyenne ; un seul match à venir ou une sélection : pas de boîte', async ({ page }) => {
  await geo(page, VILLES); await boot(page, { store: { onboarded: true, fav: FAVS, spoiler: { liv: true }, spo0: 1 } }); await homeReady(page); await page.evaluate(() => openTeam('pl', '364')); await clubTab(page, 'matchs');
  const b = box(page); await expect(b.locator('.avr')).toHaveCount(6, { timeout: 15000 }); await expect(b.locator('.avr .r b')).toHaveCount(0); await expect(b).not.toContainText('rang moyen'); await method(b); await expect(b.locator('.bxs')).toContainText('Rangs masqués par le mode sans spoiler.');
  await expect(b.locator('.avr').first()).toContainText('2 jours de repos');
  expect(await page.evaluate(() => teamAhead({ lk: 'wc', id: '478' }))).toBe('');
  await page.evaluate(() => { const c = wkSched('pl', '364'); c.gs = c.gs.filter(g => g.state !== 'pre').concat(c.gs.filter(g => g.state === 'pre').slice(0, 1)); renderPage(); }); await expect(b).toHaveCount(0);
});

test('petit écran en clair et grand écran : rien ne déborde, aucun nom coupé', async ({ page }) => {
  await geo(page, VILLES); await page.setViewportSize({ width: 320, height: 700 }); await boot(page, { store: { onboarded: true, fav: FAVS, theme: 'light' } }); await homeReady(page); await club(page, 'pl', '364'); await expect(box(page).locator('.avr')).toHaveCount(6);
  const cut = () => box(page).evaluate(el => [document.documentElement.scrollWidth > innerWidth, [...el.querySelectorAll('.avr .tx b, .avr small, .avc small, .avc b, .avs')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map(x => x.textContent)]);
  await expect.poll(cut).toEqual([false, []]); await page.setViewportSize({ width: 1024, height: 768 }); await expect.poll(cut).toEqual([false, []]);
});
