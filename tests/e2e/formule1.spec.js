import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Formule 1 (23 décembre 2026, prototype validé) : une course n'a ni domicile ni extérieur. Ses données passent par F1
// (calendrier ESPN des saisons 2026 et 2027 avec chaque séance, classements des pilotes et des constructeurs, couleurs
// des écuries), jamais par les journées de l'accueil. L'écurie d'un pilote est déduite des points de chaque Grand Prix.
// Données enregistrées le 23 décembre 2026 (horloge des tests : 17 décembre, saison 2026 terminée, prochain Grand Prix en mars).
const hs = id => `https://a.espncdn.com/combiner/i?img=/i/headshots/f1/players/full/${id}.png&w=200&h=200&scale=crop&cquality=60`;
const VER = { name: 'Max Verstappen', abbr: 'VER', short: 'Verstappen', l: 'f1', espn: '4665', m: [], kw: ['Max Verstappen', 'Verstappen'], logo: hs('4665'), col: '#2a2b2e', x: true, f1: 'd' };
const MCL = { name: 'McLaren', abbr: 'MCL', l: 'f1', espn: 't106892', m: [], kw: ['McLaren f1', 'McLaren formula', 'McLaren'], logo: '', col: '#2a2b2e', x: true, f1: 'c' };
const store = (fav = ['C:xrc4665', 'C:liv', 'L:f1', 'C:xrt106892', 'L:pl'], extra = {}) => ({ onboarded: true, spo0: 1, fav, xteams: { xrc4665: VER, xrt106892: MCL }, ...extra });
const f1Ready = page => page.waitForFunction(() => F1.ok && F1.dr.length && F1.ct.length && !F1.p, null, { timeout: 15000 });
const open = async page => { await page.evaluate(() => pickComp('f1')); await expect(page.locator('#v-home .lhh h1')).toHaveText(/Formule 1/i); await f1Ready(page); };
const box = (page, id) => page.locator(`section[aria-labelledby="${id}"]`);
const cut = (page, sel) => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()), sel);

test('la page de la Formule 1 : prochain Grand Prix et son programme, dernier podium, pilotes et constructeurs', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  await expect(page.locator('#v-home .lhh')).toContainText('Saison 2027');
  const g = box(page, 'f1g');
  await expect(g.locator('h2')).toHaveText('Prochain Grand Prix');
  await expect(g.locator('.f1nm')).toHaveText('Grand Prix de Bahreïn'); // sans le sponsor (« Gulf Air Bahrain Grand Prix »)
  await expect(g.locator('.bxsub')).toContainText('Manche 1');
  await expect(g.locator('.f1pl')).toContainText('Bahrain International Circuit · Sakhir, Bahreïn');
  await expect(g.locator('.f1sr b')).toHaveText(['Essais libres 1', 'Qualifications du sprint', 'Sprint', 'Qualifications', 'Course']);
  await expect(g.locator('.f1tv')).toContainText('Canal+');
  await expect(g.locator('.f1cd')).toContainText(/Dans \d+ jours/);
  const l = box(page, 'f1l');
  await expect(l.locator('.bxsub')).toContainText('Grand Prix d’Abou Dhabi');
  await expect(l.locator('.f1pd b')).toHaveText(['Piastri', 'Verstappen', 'Antonelli']); // le vainqueur au centre
  await expect(l.locator('.f1pd.p1 small')).toHaveText('Red Bull'); // écurie déduite des points
  await expect(l.locator('.f1pole')).toContainText('Isack Hadjar');
  const d = box(page, 'f1d');
  await expect(d.locator('.bxsub')).toHaveText('Saison 2026, classement final');
  await expect(d.locator('.lhr:not(.hd)')).toHaveCount(6);
  await expect(d.locator('.lhr:not(.hd)').first()).toContainText('Kimi Antonelli');
  await expect(d.locator('.lhr.me')).toContainText('Max Verstappen');
  await expect(box(page, 'f1c').locator('.f1ct')).toHaveCount(11);
  await expect(box(page, 'f1c').locator('.f1ct.me')).toContainText('McLaren');
  await expect(box(page, 'f1n').locator('.f1sr')).toHaveCount(3);
  // aucune course dans les journées de l'accueil
  expect(await page.evaluate(() => dayLeagues().includes('f1'))).toBe(false);
});

test('écuries déduites des points : un doute, et le pilote n\'en a pas', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  const r = await page.evaluate(() => { const n = id => (f1Team(id) || {}).name || ''; const by = nm => F1.dr.find(d => d.name === nm).id;
    return { n: Object.keys(F1.own).length, ver: n(by('Max Verstappen')), ham: n(by('Lewis Hamilton')), nor: n(by('Lando Norris')), gas: n(by('Pierre Gasly')), alb: n(by('Alexander Albon')), str: n(by('Lance Stroll')) }; });
  expect(r).toEqual({ n: 17, ver: 'Red Bull', ham: 'Ferrari', nor: 'McLaren', gas: 'Alpine', alb: '', str: '' });
});

test('page d\'un Grand Prix : programme, puis un onglet par séance jouée, avec les points du week-end', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  await box(page, 'f1l').locator('[data-act="f1-gp"]').click();
  await expect(page.locator('#page h1').first()).toContainText(/Grand Prix d.Abou Dhabi/i);
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Programme', 'Course', 'Qualifications', 'EL3', 'EL2', 'EL1']);
  const cl = page.locator('#page section[aria-labelledby="f1cl"]');
  await expect(cl.locator('h2')).toHaveText('Course');
  const first = cl.locator('.lhr:not(.hd)').first();
  await expect(first).toContainText('Max Verstappen'); await expect(first).toContainText('Red Bull'); await expect(first.locator('.c')).toHaveText('25');
  expect(await cl.locator('.lhr:not(.hd)').count()).toBeGreaterThan(19);
  await page.locator('#page nav.tabs [data-act="pg-tab"]', { hasText: 'Qualifications' }).click();
  await expect(cl.locator('h2')).toHaveText('Qualifications');
  await expect(cl.locator('.lhr:not(.hd)').first()).toContainText('Isack Hadjar');
  await page.locator('#page nav.tabs [data-act="pg-tab"]', { hasText: 'Programme' }).click();
  await expect(page.locator('#page section[aria-labelledby="f1gp"] .f1sr')).toHaveCount(5);
  await expect(page.locator('#page section[aria-labelledby="f1ci"]')).toContainText('Yas Marina');
});

test('pilote et écurie : se suivent comme un club, forme, saison, résultats, pilotes de l\'écurie', async ({ page }) => {
  await boot(page, { store: store(['L:f1', 'L:pl']) }); await homeReady(page); await open(page);
  await page.evaluate(() => openTeam('f1', F1.dr.find(d => d.name === 'Lewis Hamilton').id));
  await expect(page.locator('#page h1').first()).toHaveText(/Lewis Hamilton/i);
  await expect(page.locator('#page .pghd')).toContainText('Ferrari');
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Aperçu', 'Résultats', 'Actus']);
  await expect(page.locator('#page section[aria-labelledby="f1fm"] .fc')).toHaveCount(5);
  await expect(page.locator('#page section[aria-labelledby="f1sa"] .f1sts b')).toHaveCount(4);
  await page.locator('#page [data-act="pg-follow"]').first().click();
  const st = await page.evaluate(() => { const k = 'xrc' + F1.dr.find(d => d.name === 'Lewis Hamilton').id; return { fav: S.fav.includes('C:' + k), x: !!S.xteams[k], col: S.xteams[k] && S.xteams[k].col, f1: S.xteams[k] && S.xteams[k].f1 }; });
  expect(st).toEqual({ fav: true, x: true, col: '#dc0000', f1: 'd' }); // la couleur de Ferrari
  await page.locator('#page nav.tabs [data-act="pg-tab"]', { hasText: 'Résultats' }).click();
  expect(await page.locator('#page section[aria-labelledby="f1rs"] .f1sr').count()).toBeGreaterThan(20);
  await page.evaluate(() => { while (PG.stack.length) pgBack(); openTeam('f1', 't106892'); });
  await expect(page.locator('#page h1').first()).toHaveText(/McLaren/i);
  await expect(page.locator('#page section[aria-labelledby="f1cp"] .lhr b')).toHaveText(['Lando Norris', 'Oscar Piastri']);
  expect(await page.locator('#page section[aria-labelledby="f1cg"] .f1sr').count()).toBeGreaterThan(20);
});

test('mode sans spoiler : podium et classement masqués jusqu\'à « Révéler »', async ({ page }) => {
  await boot(page, { store: store(undefined, { spoiler: { f1: true } }) }); await homeReady(page); await open(page);
  const l = box(page, 'f1l');
  await expect(l.locator('.f1pd')).toHaveCount(0);
  await expect(l).toContainText('Résultat masqué');
  await expect(box(page, 'f1n')).not.toContainText('Verstappen');
  await l.locator('[data-act="f1-rev"]').click();
  await expect(l.locator('.f1pd')).toHaveCount(3);
});

test('Pour toi, Matchs et premiers pas avec des pilotes suivis', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  // la page répond (un pilote n'a pas de calendrier de club : Prochainement ne le redemande pas sans fin)
  await page.evaluate(() => pickComp('all')); await page.waitForTimeout(1500);
  expect(await page.evaluate(() => document.querySelectorAll('#v-home section.lbx').length)).toBeGreaterThan(0);
  await expect(page.locator('#v-home .rail')).toContainText('Verstappen');
  await expect(page.locator('#v-home section[aria-labelledby="ptf1"]')).toHaveCount(0); // pas de Grand Prix cette semaine
  await page.evaluate(() => go('games')); await page.waitForTimeout(800);
  await expect(page.locator('#v-games h1')).toHaveText('Matchs');
  await page.evaluate(() => go('me')); await page.locator('#v-me [data-act="ob-open"]').click();
  await page.locator('#onb [data-act="ob-tab"][data-k="racing"]').first().click();
  await expect(page.locator('#onb .ob-sec', { hasText: 'Pilotes · Formule 1' })).toHaveCount(1, { timeout: 15000 });
  await expect(page.locator('#onb .ob-sec', { hasText: 'Écuries · Formule 1' })).toHaveCount(1);
  await expect(page.locator('#onb')).toContainText('Max Verstappen');
});

test('à 320 px : aucun nom coupé dans les pages de la Formule 1', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  expect(await cut(page, '#v-home .f1sr b, #v-home .lhr b, #v-home .f1ct b, #v-home .f1pd b')).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.evaluate(() => openLeague('f1')); await page.evaluate(() => { const p = pgTop(); p.tab = 'drivers'; renderPage(); });
  expect(await cut(page, '#page .lhr b')).toEqual([]);
});
