import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Cinq compétitions ajoutées le 23 décembre 2026 (prototype validé) : Eredivisie, Liga Portugal, NCAA (basket
// universitaire, Division I), Coupe du monde et EURO. Les numéros d'équipe NCAA et WNBA recoupent ceux de la NBA :
// chaque ligue a sa famille de clés (xnc…, xwn…), et les favoris WNBA enregistrés avant (xba…) sont repris.
// Données de ces compétitions enregistrées le 23 décembre 2026 (horloge des tests : 17 décembre).
const IND = { name: 'Indiana Hoosiers', abbr: 'IU', l: 'ncaa', espn: '84', m: ['indiana'], kw: ['indiana hoosiers'], logo: 'https://a.espncdn.com/i/teamlogos/ncaa/500/84.png', col: '#ffffff', pc: '#970310', x: true };
const FRA = { name: 'France', abbr: 'FRA', l: 'wc', espn: '478', m: ['france'], kw: [], logo: 'https://a.espncdn.com/i/teamlogos/countries/500/fra.png', col: '#1e3c96', x: true };
const store = (x = {}) => ({ onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl', 'L:ere', 'L:lpt', 'L:ncaa', 'C:xnc84', 'L:wc', 'L:euro', 'C:xso478'], xteams: { xnc84: IND, xso478: FRA }, ...x });
// les compétitions des sélections partagent une bulle : celle qui n'est pas affichée s'ouvre par la boîte de choix
const pick = async (page, k) => { if (await page.locator(`#v-home .comps .spt[data-k="${k}"]`).count()) await page.locator(`#v-home .comps .spt[data-k="${k}"]`).click();
  else { const b = page.locator('#v-home .comps .spt.mg[data-g="sel"]'); if (!(await b.getAttribute('class')).includes(' on')) await b.click(); await page.locator('#v-home .comps .spt.mg.on .chv').click(); await page.locator(`#cmenu [data-k="${k}"]`).click(); } await expect(page.locator('#v-home .lhh h1')).toBeVisible(); };
const notCut = (page, sel) => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()), sel);
const table = page => page.locator('section[aria-labelledby="lht"]');

test('feuille des compétitions : Eredivisie et Liga Portugal après la Bundesliga, NCAA au basket, sélections nationales à part', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await page.locator('#v-home .comps .spt.add').click();
  const blk = t => page.locator('#sheet .cpsp').filter({ has: page.locator('.eyebrow', { hasText: new RegExp('^' + t + '$') }) }).locator('.cprow b');
  const foot = await blk('Football').allTextContents();
  expect(foot.slice(foot.indexOf('Bundesliga'), foot.indexOf('Bundesliga') + 3)).toEqual(['Bundesliga', 'Eredivisie', 'Liga Portugal']);
  await expect(blk('Sélections nationales')).toHaveText(['Coupe du monde', 'Éliminatoires de la Coupe du monde, Europe', 'Éliminatoires de la Coupe du monde, Amérique du Sud', 'Éliminatoires de la Coupe du monde, Amérique du Nord et centrale', 'Éliminatoires de la Coupe du monde, Afrique', 'Éliminatoires de la Coupe du monde, Asie', 'Éliminatoires de la Coupe du monde, Océanie', 'EURO', 'Éliminatoires de l’EURO', 'Ligue des nations', 'Copa América', 'Coupe d’Afrique des nations', 'Éliminatoires de la CAN', 'Coupe d’Asie des nations', 'Gold Cup', 'Ligue des nations de la Concacaf', 'Coupe du monde féminine', 'Ligue des nations féminine', 'Matchs amicaux']);
  await expect(blk('Basket')).toHaveText(['NBA', 'WNBA', 'NCAA']);
});

for (const [k, club] of [['ere', 'Ajax'], ['lpt', 'Benfica']]) {
  test(`${k === 'ere' ? 'Eredivisie' : 'Liga Portugal'} : journée, classement complet avec zones`, async ({ page }) => {
    await boot(page, { store: store() }); await homeReady(page);
    await pick(page, k);
    await expect(page.locator('#lhm')).toHaveText(/journée/, { timeout: 15000 });
    await expect(table(page).locator('.lcrw:not(.hd)').first()).toBeVisible({ timeout: 15000 });
    await expect(table(page).locator('.lcrw:not(.hd)').filter({ hasText: club })).toHaveCount(1);
    expect(await table(page).locator('.lcrw:not(.hd)').count()).toBeGreaterThanOrEqual(6);
    await expect(table(page).locator('.cgz').first()).toHaveText(/\S/);
  });
}

test('NCAA : Top 25 AP (dix d\'abord, puis les 25), classement de la conférence de l\'équipe suivie, autre conférence au choix', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'ncaa');
  const t25 = page.locator('section[aria-labelledby="lht25"]');
  await expect(t25.locator('.bxsub')).toHaveText(/^Sondage AP · semaine \d+/, { timeout: 15000 });
  const n0 = await t25.locator('.lhr:not(.hd)').count(); expect(n0).toBeGreaterThanOrEqual(10); expect(n0).toBeLessThan(25);
  await t25.locator('[data-act="nc-t25"]').click();
  await expect(t25.locator('.lhr:not(.hd)')).toHaveCount(25);
  // Indiana suivie : la Big Ten d'abord, Indiana surlignée
  const tb = table(page);
  await expect(tb.locator('.lhseg.ncs button.on')).toHaveText('Big Ten', { timeout: 20000 });
  await expect(tb.locator('.lhr.me')).toHaveCount(1);
  await expect(tb.locator('.lhr.me')).toContainText('Indiana');
  // les colonnes : bilan de conférence, bilan de saison, série en V/D
  await expect(tb.locator('.lhr.hd')).toContainText('Conf.');
  for (const s of await tb.locator('.lhr:not(.hd) .c:last-child').allTextContents()) expect(s.trim()).toMatch(/^([VD]\d+|—|)$/);
  await tb.locator('.lhseg.ncs button', { hasText: /^SEC$/ }).click();
  await expect(tb.locator('.lhseg.ncs button.on')).toHaveText('SEC');
  await expect(tb.locator('.lhr:not(.hd)').first()).toBeVisible({ timeout: 15000 });
  await expect(tb.locator('.lhr:not(.hd)').filter({ hasText: 'Indiana' })).toHaveCount(0);
});

test('NCAA : deux mi-temps, rang du Top 25 devant le nom, clés à part de la NBA', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  const r = await page.evaluate(() => {
    const g = (period, stName = 'STATUS_IN_PROGRESS') => gStatus({ sport: 'basketball', lk: 'ncaa', state: 'in', stName, period, clock: '12:04', short: '' });
    return { h1: g(1), h2: g(2), ot: g(3), nba: gStatus({ sport: 'basketball', lk: 'nba', state: 'in', stName: 'STATUS_IN_PROGRESS', period: 2, clock: '5:00' }),
      nc: teamEntry('ncaa', { id: '2', displayName: 'Auburn Tigers' }).key, ba: teamEntry('nba', { id: '2', displayName: 'Boston Celtics' }).key, wn: teamEntry('wnba', { id: '18', displayName: 'Connecticut Sun' }).key };
  });
  expect(r.h1.sub).toBe('1re mi-temps'); expect(r.h2.sub).toBe('2e mi-temps'); expect(r.ot.top).toBe('Prol.'); expect(r.nba.top).toBe('QT2');
  expect(r.nc).toBe('xnc2'); expect(r.ba).toBe('bos'); expect(r.wn).toBe('xwn18'); // n° 2 : Auburn et les Celtics, n° 18 : Connecticut Sun et les Knicks
  // le rang devant le nom, dans les matchs du jour NCAA s'il y en a un classé
  const rk = page.locator('#v-home .tline .rk');
  if (await rk.count()) expect(await rk.first().textContent()).toMatch(/^([1-9]|1\d|2[0-5])$/);
});

test('WNBA : un club suivi avant la séparation (clé xba…) est repris sous sa nouvelle clé, sans toucher la NBA', async ({ page }) => {
  const sun = { name: 'Connecticut Sun', abbr: 'CON', l: 'wnba', espn: '18', m: ['sun'], kw: ['connecticut sun'], logo: 'https://a.espncdn.com/i/teamlogos/wnba/500/conn.png', col: '#f05023', x: true };
  const jazz = { name: 'Utah Jazz', abbr: 'UTAH', l: 'nba', espn: '26', m: ['jazz'], kw: ['utah jazz'], logo: 'https://a.espncdn.com/i/teamlogos/nba/500/utah.png', col: '#06143f', x: true };
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'C:xba18', 'C:xba26', 'L:wnba'], xteams: { xba18: sun, xba26: jazz }, spoiler: { xba18: 1 } } });
  const s = await page.evaluate(() => ({ fav: S.fav, clubs: S.clubs, keys: Object.keys(S.xteams).sort(), spo: S.spoiler, saved: JSON.parse(localStorage.getItem('sifflet.v1')) }));
  expect(s.fav).toEqual(['C:liv', 'C:xwn18', 'C:xba26', 'L:wnba']);
  expect(s.keys).toEqual(['xba26', 'xwn18']);
  expect(s.spo).toEqual({ xwn18: 1 });
  await page.evaluate(() => save());
  expect(Object.keys(JSON.parse(await page.evaluate(() => localStorage.getItem('sifflet.v1'))).xteams).sort()).toEqual(['xba26', 'xwn18']);
});

test('Coupe du monde : édition 2026, la finale, un groupe à la fois avec des noms en français, page de la France', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'wc');
  await expect(page.locator('#v-home .lhh')).toContainText('édition 2026', { timeout: 15000 });
  await expect(page.locator('#lhm')).toHaveText('Finale', { timeout: 15000 });
  await expect(page.locator('#v-home .lcf > .pfg .pfm')).toContainText('Espagne');
  await expect(page.locator('#v-home .lcf > .pfg .pfm')).toContainText('Argentine');
  const tb = table(page);
  await expect(tb.locator('.lcsg button')).toHaveText(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'], { timeout: 15000 });
  // le groupe de la sélection suivie d'abord, puis un autre au choix
  await expect(tb.locator('.lcj + .lcsg + .bxsub')).toHaveText('Groupe I');
  await expect(tb.locator('.lcrw:not(.hd)')).toHaveCount(4);
  await expect(tb.locator('.lcrw.me')).toContainText('France');
  await tb.locator('.lcsg button', { hasText: /^A$/ }).click();
  await expect(tb.locator('.lcj + .lcsg + .bxsub')).toHaveText('Groupe A');
  await expect(tb.locator('.lcrw:not(.hd)').filter({ hasText: 'Mexique' })).toHaveCount(1);
  await expect(tb.locator('.lcrw:not(.hd)').filter({ hasText: 'Afrique du Sud' })).toHaveCount(1);
  const sl = page.locator('section[aria-labelledby="lhc"]'); await expect(sl.locator('h2')).toHaveText('Sélections');
  // un drapeau seul se reconnaît mal : chaque sélection garde son nom ; seize d'abord, toutes d'un geste
  await expect(sl.locator('.it .nm')).toHaveCount(16); await sl.locator('[data-act="pt-o"]').click(); await expect(sl.locator('.it .nm')).toHaveCount(48); await expect(sl).toContainText('Uruguay');
  // page de la France : son groupe seulement dans Classement
  await page.evaluate(() => openTeam('wc', '478'));
  await page.locator('#page nav.tabs [data-act="pg-tab"]', { hasText: 'Classement' }).click();
  await expect(page.locator('#page .pgsec')).toHaveText('Groupe I', { timeout: 15000 });
  await expect(page.locator('#page').getByRole('button', { name: /^1 FRA France/ })).toBeVisible();
  await expect(page.locator('#page').getByRole('button', { name: /Mexique/ })).toHaveCount(0);
});

test('EURO : édition 2024, six groupes', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'euro');
  await expect(page.locator('#v-home .lhh')).toContainText('édition 2024', { timeout: 15000 });
  await expect(table(page).locator('.lcsg button')).toHaveText(['A', 'B', 'C', 'D', 'E', 'F'], { timeout: 15000 });
  await expect(table(page).locator('.lcsg + .bxsub')).toHaveText('Groupe D'); // celui de la France
  await table(page).locator('.lcsg button', { hasText: /^A$/ }).click();
  await expect(table(page).locator('.lcrw:not(.hd)').filter({ hasText: 'Allemagne' })).toHaveCount(1);
});

test('Coupe du monde et EURO : seulement les actus de la compétition', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  const r = await page.evaluate(() => {
    const n = (title, desc = '', sport = 'soccer') => ({ title, desc, sport });
    const wc = [
      n('Mondial 2030 : le tirage au sort des éliminatoires'), n('Les Bleus préparent la Coupe du monde'), n('World Cup 2026 final: Spain beat Argentina'),
      n('Gattuso a chassé le scepticisme en faisant briller la Lazio', 'quelques mois après l\'échec de la qualification de l\'Italie pour la Coupe du monde 2026'),
      n('Coupe du monde des clubs : le PSG dans le groupe B'), n('Coupe du monde féminine 2027 : les Bleues qualifiées'), n('Mondial de handball : la France en demie', '', 'handball'),
      n('Les U17, quatrièmes de la dernière Coupe du monde'), n('Lopetegui keen on Premier League return', 'before leading Qatar to the 2026 World Cup')];
    const eu = [n('Euro 2028 : l\'Angleterre favorite'), n('Mbappé vise l\'Euro'), n('Transfert à 50 millions d\'euros'), n('Euro U21 : les Espoirs battus'), n('Championnat d\'Europe de basket : la France')];
    return { wc: wc.filter(x => natNews('wc', x)).map(x => x.title), eu: eu.filter(x => natNews('euro', x)).map(x => x.title) };
  });
  expect(r.wc).toEqual(['Mondial 2030 : le tirage au sort des éliminatoires', 'Les Bleus préparent la Coupe du monde', 'World Cup 2026 final: Spain beat Argentina']);
  expect(r.eu).toEqual(['Euro 2028 : l\'Angleterre favorite', 'Mbappé vise l\'Euro']);
});

for (const w of [320, 390]) {
  test(`nouvelles compétitions à ${w} px : aucun nom coupé`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page, { store: store() }); await homeReady(page);
    for (const k of ['ere', 'lpt', 'ncaa', 'wc', 'euro']) {
      await pick(page, k);
      await expect(table(page).locator('.lhr:not(.hd), .lcrw:not(.hd)').first()).toBeVisible({ timeout: 20000 });
      await page.waitForTimeout(500);
      expect(await notCut(page, '#v-home .lhh h1, #v-home .lbx h2:not(.sr), #v-home .lc .nm, #v-home .lcnm, #v-home .lcrw b, #v-home .lhr .n > span:not(.lg)'), k).toEqual([]);
    }
  });
}
