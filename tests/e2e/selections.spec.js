import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Compétitions des sélections ajoutées le 23 décembre 2026 (prototype validé) : Ligue des nations, Copa América,
// matchs amicaux (une fenêtre internationale par unité), éliminatoires de l'EURO et de la Coupe du monde (six zones).
// Suivies, elles partagent une seule bulle avec un chevron, comme une ligue et ses coupes. La page d'une sélection
// réunit toutes ses compétitions. Données enregistrées le 23 décembre 2026 (horloge des tests : 17 décembre).
const FRA = { name: 'France', abbr: 'FRA', l: 'wc', espn: '478', m: ['france'], kw: [], logo: 'https://a.espncdn.com/i/teamlogos/countries/500/fra.png', col: '#1e3c96', x: true };
const ARG = { name: 'Argentine', abbr: 'ARG', l: 'copa', espn: '202', m: ['argentina', 'argentine'], kw: [], logo: 'https://a.espncdn.com/i/teamlogos/countries/500/arg.png', col: '#43a1d5', x: true };
const NAT = ['L:wc', 'L:wcqe', 'L:wcqs', 'L:wcqa', 'L:euro', 'L:euroq', 'L:unl', 'L:copa', 'L:amis'];
const store = (fav = ['C:xso478', 'C:xso202', 'L:pl', ...NAT]) => ({ onboarded: true, spo0: 1, fav, xteams: { xso478: FRA, xso202: ARG } });
const open = async (page, k) => { await page.evaluate(k => pickComp(k), k); await expect(page.locator('#v-home .lhh h1')).toBeVisible(); };
const table = page => page.locator('section[aria-labelledby="lht"]');
const aff = page => page.locator('#v-home .lcf');
const zones = page => table(page).locator('.cgz').allTextContents().then(l => l.filter(Boolean));
const notCut = (page, sel) => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()), sel);

test('une seule bulle pour les sélections, avec sa boîte de choix ; seule, une compétition garde sa bulle simple', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  const sel = page.locator('#v-home .comps .spt.mg[data-g="sel"]');
  await expect(sel).toHaveCount(1);
  await expect(sel).toContainText('Coupe du monde');
  await expect(page.locator('#v-home .comps .spt[data-k="pl"]')).toHaveCount(1); // une ligue garde sa bulle
  await sel.click(); await expect(page.locator('#v-home .lhh h1')).toHaveText(/Coupe du monde/i);
  await page.locator('#v-home .comps .spt.mg.on .chv').click();
  const items = page.locator('#cmenu [role="menuitemradio"] b');
  await expect(items).toHaveText(['Coupe du monde', 'Éliminatoires de la Coupe du monde, Europe', 'Éliminatoires de la Coupe du monde, Amérique du Sud', 'Éliminatoires de la Coupe du monde, Afrique', 'EURO', 'Éliminatoires de l’EURO', 'Ligue des nations', 'Copa América', 'Matchs amicaux']);
  await expect(page.locator('#cmenu')).toHaveAttribute('aria-label', 'Sélections nationales');
  await expect(page.locator('#cmenu [role="menuitemradio"]').nth(1).locator('small')).toHaveText('Éliminatoires · UEFA');
  await page.locator('#cmenu [role="menuitemradio"]', { hasText: 'Ligue des nations' }).click();
  await expect(page.locator('#v-home .lhh h1')).toHaveText(/Ligue des nations/i);
  await expect(sel).toContainText('Ligue des nations');
  await expect(page.locator('#v-home .comps .spt[data-g="sel"]')).toHaveCount(1);
});

test('une seule compétition de sélections suivie : bulle simple, sans chevron', async ({ page }) => {
  await boot(page, { store: store(['L:pl', 'L:unl']) }); await homeReady(page);
  await expect(page.locator('#v-home .comps .spt[data-k="unl"]:not(.mg)')).toHaveCount(1);
  await expect(page.locator('#v-home .comps .spt.mg')).toHaveCount(0);
});

test('Ligue des nations : la ligue puis le groupe, zones lues pour la ligue du groupe', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await open(page, 'unl');
  await expect(page.locator('#v-home .lhh')).toContainText(/édition 2026.27/, { timeout: 15000 });
  await expect(page.locator('#lhm')).toHaveText('Quarts de finale', { timeout: 15000 });
  await expect(aff(page)).toContainText('Espagne');
  const tb = table(page);
  await expect(tb.locator('.lhseg').first().locator('button')).toHaveText(['Ligue A', 'Ligue B', 'Ligue C', 'Ligue D'], { timeout: 15000 });
  await expect(tb.locator('.lhseg.unl2 button')).toHaveText(['A1', 'A2', 'A3', 'A4']);
  await expect(tb.locator('.bxsub')).toHaveText('Groupe A1'); // celui de la France
  await expect(tb.locator('.lcrw.me')).toContainText('France');
  expect(await zones(page)).toEqual(['Quarts de finale', 'Barrage de relégation', 'Relégation']);
  await tb.locator('.lhseg button', { hasText: 'Ligue B' }).click();
  await expect(tb.locator('.lhseg.unl2 button')).toHaveText(['B1', 'B2', 'B3', 'B4']);
  await expect(tb.locator('.bxsub')).toHaveText('Groupe B1');
  expect((await zones(page))[0]).toMatch(/^Montée/); expect(await zones(page)).not.toContain('Quarts de finale');
  await tb.locator('.lhseg button', { hasText: 'Ligue D' }).click();
  await expect(tb.locator('.lhseg.unl2 button')).toHaveText(['D1', 'D2']);
  const r = await page.evaluate(() => [unlNote('A: Qualifies for QFs; B-D: Promotion playoffs', 'C'), unlNote('A, B: Relegation; C: Relegation or playoffs', 'B'), unlNote('A, B: Relegation; C: Relegation or playoffs', 'D'), unlNote('Qualifies for World Cup', 'A')]);
  expect(r).toEqual(['Promotion playoffs', 'Relegation', '', 'Qualifies for World Cup']);
});

test('Copa América : édition 2024, la finale, quatre groupes', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await open(page, 'copa');
  await expect(page.locator('#v-home .lhh')).toContainText('édition 2024', { timeout: 15000 });
  await expect(page.locator('#lhm')).toHaveText('Finale', { timeout: 15000 });
  await expect(aff(page).locator('> .pfg .pfm')).toContainText('Argentine');
  await expect(aff(page).locator('> .pfg .pfm')).toContainText('Colombie');
  await expect(aff(page)).toContainText('Argentine vainqueur après prolongation');
  await expect(table(page).locator('.lcsg button')).toHaveText(['A', 'B', 'C', 'D'], { timeout: 15000 });
});

test('matchs amicaux : une fenêtre par unité, tes sélections d\'abord, ni classement ni joueurs', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await open(page, 'amis');
  await expect(page.locator('#lhm')).toHaveText('Décembre', { timeout: 15000 });
  await expect(table(page)).toHaveCount(0);
  await expect(page.locator('section[aria-labelledby="lhpl"]')).toHaveCount(0);
  // décembre n'a qu'un match (reporté) : la fenêtre ne se déplie pas ; on remonte aux fenêtres précédentes
  for (let i = 0; i < 4 && (await page.locator('#lhm').textContent()) !== 'Novembre'; i++) { await page.evaluate(() => lhStep('amis', 'l')); await page.waitForTimeout(1500); }
  await expect(page.locator('#lhm')).toHaveText('Novembre', { timeout: 15000 });
  // les tiennes d'abord : l'une en grand, l'autre en tête des petits matchs, chacune une seule fois
  const big = aff(page).locator('> .pfg .pfm'), sm = aff(page).locator('.lcm'); await expect(big).toContainText(/France|Argentine/, { timeout: 15000 });
  const own = [await big.textContent(), await sm.first().textContent()].join(' '); for (const n of ['Argentine', 'Uruguay', 'Costa Rica']) if (await aff(page).filter({ hasText: n }).count()) expect(own + await sm.nth(1).textContent()).toContain(n);
  const ids = await aff(page).locator('[data-act="match"]').evaluateAll(l => l.map(e => e.dataset.id)); expect(new Set(ids).size).toBe(ids.length);
  // page complète : Matchs et Actus seulement
  await page.evaluate(() => openLeague('amis', 'matchs'));
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Matchs', 'Actus']);
});

test('éliminatoires : EURO 2028 en douze groupes, Amérique du Sud en un seul tableau, groupes de l\'Afrique en français', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await open(page, 'euroq');
  await expect(page.locator('#v-home .lhh')).toContainText('édition 2028', { timeout: 15000 });
  await expect(page.locator('#lhm')).toHaveText('Phase de groupes', { timeout: 15000 });
  await expect(table(page).locator('.lcsg button')).toHaveCount(12, { timeout: 15000 });
  await open(page, 'wcqs');
  await expect(table(page).locator('.lcrw:not(.hd)').first()).toContainText('Argentine', { timeout: 15000 });
  await expect(table(page).locator('.lhseg, .lcsg')).toHaveCount(0);
  expect(await zones(page)).toContain('Qualifié pour la Coupe du monde');
  await open(page, 'wcqa');
  await expect(table(page).locator('.bxsub')).toHaveText('Groupe A', { timeout: 15000 });
  await expect(page.locator('#lhm')).toHaveText('Finale des barrages', { timeout: 15000 });
  await expect(aff(page)).toContainText('RD Congo');
});

test('page d\'une sélection : calendrier, prochain match et forme sur toutes ses compétitions', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await page.evaluate(() => openTeam('wc', '478'));
  const nx = page.locator('#page .lbx.tnx');
  await expect(nx).toContainText('Ligue des nations', { timeout: 20000 });
  await expect(nx).toContainText('Espagne');
  await expect(nx.locator('.bxsub')).not.toContainText('journée');
  const lbs = await page.locator('#page .tfm .fc .lb').allTextContents();
  expect(lbs.length).toBe(5); lbs.forEach(l => expect(l).toMatch(/^\d\d\/\d\d$/)); // la date, pas une journée
  await page.locator('#page nav.tabs [data-act="pg-tab"]', { hasText: 'Matchs' }).click();
  await expect(page.locator('#page .mdnav')).toContainText('Mars 2027', { timeout: 20000 });
  await expect(page.locator('#page .tmcal')).toContainText('Ligue des nations');
  await page.locator('#page [data-act="tm-step"]').first().click();
  await expect(page.locator('#page .mdnav')).toContainText('Novembre');
  await expect(page.locator('#page .tmcal')).toContainText('Ligue des nations');
});

test('actus : la compétition dans le titre, les éliminatoires avec un mot des qualifications', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  const r = await page.evaluate(() => {
    const n = (title, desc = '', sport = 'soccer') => ({ title, desc, sport });
    const all = [n('Ligue des nations : la France face à l\'Espagne en quarts'), n('Nations League: Spain v France preview'), n('Copa América 2028 : l\'Argentine en favorite'),
      n('Match amical : la France battue au Brésil'), n('Friendlies: Argentina beat Costa Rica'), n('Éliminatoires de l\'Euro 2028 : le tirage des groupes'), n('Euro 2028 : l\'Angleterre favorite'),
      n('Qualifiers: Nigeria and DR Congo in World Cup playoff'), n('Ligue des nations féminine : les Bleues qualifiées'), n('Mbappé blessé avec le Real Madrid')];
    const on = k => all.filter(x => natNews(k, x)).map(x => x.title);
    return { unl: on('unl'), copa: on('copa'), amis: on('amis'), euroq: on('euroq'), wcqa: on('wcqa') };
  });
  expect(r.unl).toEqual(['Ligue des nations : la France face à l\'Espagne en quarts', 'Nations League: Spain v France preview']);
  expect(r.copa).toEqual(['Copa América 2028 : l\'Argentine en favorite']);
  expect(r.amis).toEqual(['Match amical : la France battue au Brésil', 'Friendlies: Argentina beat Costa Rica']);
  expect(r.euroq).toEqual(['Éliminatoires de l\'Euro 2028 : le tirage des groupes']);
  expect(r.wcqa).toEqual(['Qualifiers: Nigeria and DR Congo in World Cup playoff']);
});

for (const w of [320, 390]) {
  test(`compétitions des sélections à ${w} px : aucun nom coupé, boîte de choix dans l'écran`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page, { store: store() }); await homeReady(page);
    for (const k of ['unl', 'copa', 'amis', 'euroq', 'wcqe', 'wcqs', 'wcqa']) {
      await open(page, k);
      await expect(aff(page)).toBeVisible({ timeout: 15000 });
      await page.waitForTimeout(500);
      expect(await notCut(page, '#v-home .lhh h1, #v-home .lbx h2:not(.sr), #v-home .lc .nm, #v-home .lcnm, #v-home .lcrw b, #v-home .lhr .n > span:not(.lg)')).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
    }
    await page.locator('#v-home .comps .spt.mg.on .chv').click();
    const box = await page.locator('#cmenu').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(w);
    expect(await notCut(page, '#cmenu b')).toEqual([]);
  });
}
