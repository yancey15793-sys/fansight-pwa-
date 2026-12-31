import { test, expect, boot, homeReady } from '../support/fixtures.js';

// UFC (23 décembre 2026, prototype validé) : les galas et leurs combats. Un combat n'a ni domicile ni extérieur : le module MM lit
// le tableau des scores ESPN sur des plages de dates (les galas des cinq mois à venir, ceux des six derniers mois, les six d'avant
// à la demande) et la fiche d'un combattant. La façon dont un combat s'est fini vient des « details » d'ESPN, le type de décision
// des cartons des juges. Horloge des tests : 17 décembre 2026, après UFC 335 (12 décembre), avant le gala de Dallas (16 janvier).
const hs = id => `https://a.espncdn.com/combiner/i?img=/i/headshots/mma/players/full/${id}.png&w=200&h=200&scale=crop&cquality=60`;
const fi = (id, name, last) => ({ name, abbr: last.slice(0, 3).toUpperCase(), short: last, l: 'ufc', espn: id, m: [], kw: [name, last], logo: hs(id), col: '#2a2b2e', x: true, mm: 1 });
const XT = { xmm4895362: fi('4895362', 'Benoît Saint Denis', 'Saint Denis'), xmm4881999: fi('4881999', 'Diego Lopes', 'Lopes') };
const store = (fav = ['C:xmm4895362', 'C:liv', 'L:ufc', 'L:pl'], extra = {}) => ({ onboarded: true, spo0: 1, fav, xteams: XT, ...extra });
const mmReady = page => page.waitForFunction(() => MM.ok && !MM.p && mmLastEvs().length, null, { timeout: 15000 });
const open = async page => { await page.evaluate(() => pickComp('ufc')); await mmReady(page); await expect(page.locator('#v-home .lhh h1')).toHaveText('UFC'); };
const box = (page, id, root = '#v-home') => page.locator(`${root} section[aria-labelledby="${id}"]`);
const cut = (page, sel) => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()), sel);
const ufc335 = page => page.evaluate(() => mmEvs().find(e => e.t === 'UFC 335').id);

test('la page de l\'UFC : le prochain gala en affiche, le dernier gala et ses résultats, les galas à venir', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  await expect(page.locator('#v-home .lhh')).toContainText('MMA · Ultimate Fighting Championship');
  await expect(page.locator('#v-home .lhh')).toContainText(/\d+ galas à venir/);
  const g = box(page, 'mmg');
  await expect(g.locator('h2')).toHaveText('Prochain gala');
  await expect(g.locator('.f1nm')).toHaveText('UFC Fight Night · Rodriguez vs Garcia');
  await expect(g.locator('.f1pl')).toHaveText('American Airlines Center, Dallas, États-Unis');
  await expect(g.locator('.f1cd')).toHaveText(/Dans \d+ jours/);
  await expect(g.locator('.mmvs .mmf b')).toHaveText(['Yair Rodriguez', 'Steve Garcia']);
  await expect(g.locator('.mmvs .mmf small').first()).toContainText('Mexique');
  await expect(g.locator('.mmwc')).toHaveText('Poids plumes · 5 rounds');
  await expect(g.locator('.mmrest .tnh').first()).toContainText('Combat co-principal · Poids mi-moyens');
  await expect(g.locator('.f1tv')).toHaveText('Diffuseur habituel en France : RMC Sport');
  const l = box(page, 'mml');
  await expect(l.locator('.tneh b')).toHaveText('UFC 335 · Oliveira vs Lopes');
  await expect(l.locator('.mmb').first()).toContainText('Combat principal · Poids légers · 5 rounds');
  await expect(l.locator('.mmb').first().locator('.tnp.w .nm')).toContainText('Diego Lopes');
  await expect(l.locator('.mmr').first()).toHaveText('KO/TKO · 1er round, 0:58');
  await expect(box(page, 'mmn').locator('h2')).toHaveText('Galas à venir');
  // ni journées de l'accueil, ni classement (celui d'ESPN date de 2022)
  expect(await page.evaluate(() => dayLeagues().filter(k => LEAGUES[k].mma))).toEqual([]);
  await expect(page.locator('#v-home section[aria-labelledby="tnr"], #v-home section[aria-labelledby="lht"]')).toHaveCount(0);
});

test('page d\'un gala : le combat principal en affiche, la carte avec l\'issue de chaque combat ; le gala', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  await page.evaluate(id => openMmEv(id), await ufc335(page));
  await expect(page.locator('#page h1').first()).toHaveText('UFC 335');
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['La carte', 'Le gala']);
  const m = box(page, 'mmi1', '#page');
  await expect(m.locator('.mmf b')).toHaveText(['Charles Oliveira', 'Diego Lopes']);
  await expect(m.locator('.mmf.w b')).toHaveText('Diego Lopes');
  await expect(m.locator('.mmr')).toHaveText('Lopes l’emporte · KO/TKO · 1er round, 0:58');
  const c = box(page, 'mmi2', '#page');
  await expect(c.locator('.mmb')).toHaveCount(12);
  await expect(c.locator('.mmb').first()).toContainText('Combat co-principal · Poids lourds');
  await expect(c).toContainText('Décision unanime · 29-28, 29-28, 29-28'); // Moreno contre Johnson
  await expect(c).toContainText('Décision partagée · 28-29, 29-28, 29-28'); // Yannis contre Wellmaker, vu du vainqueur
  await expect(c).toContainText('Soumission · 2e round, 1:36'); // Haddon contre Gutierrez
  await expect(c).toContainText('Sans décision · 2e round, 1:28'); // Hooper contre Padilla, arrêté après des coups bas
  await expect(c).toContainText('Poids pailles féminins');
  // le bilan d'ESPN est celui d'aujourd'hui : pas montré sur un combat passé
  expect(await c.locator('.tnp .rc').evaluateAll(es => es.filter(e => e.textContent.trim()).length)).toBe(0);
  await page.locator('#page [data-act="pg-tab"][data-k="info"]').click();
  const i = box(page, 'mmi', '#page');
  await expect(i).toContainText('T-Mobile Arena');
  await expect(i).toContainText('Las Vegas, États-Unis');
  await expect(i).toContainText('RMC Sport');
  // un gala à venir : le compte à rebours, et les bilans avant le combat
  await page.evaluate(() => { while (PG.stack.length) pgBack(); openMmEv(mmNextEvs()[0].id); });
  await expect(box(page, 'mmi0', '#page')).toContainText(/Dans \d+ jours/);
  await expect(box(page, 'mmi2', '#page').locator('.tnp .rc').first()).toHaveText(/^\d+-\d+-\d+$/);
});

test('un combattant : bilan, âge, derniers combats, fiche ; le suivre', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  await box(page, 'mml').locator('.mmb').first().locator('.tnp', { hasText: 'Diego Lopes' }).click();
  await expect(page.locator('#page h1').first()).toHaveText('Diego Lopes');
  await expect(page.locator('#page .pghd')).toContainText('29-8-0');
  await expect(page.locator('#page .pghd')).toContainText('Poids légers');
  const d = box(page, 'mmpd', '#page');
  await expect(d.locator('.tnh').first()).toContainText('UFC 335 · Combat principal');
  expect(await d.locator('.mmb').count()).toBeGreaterThan(1);
  const f = box(page, 'mmfi', '#page');
  await expect(f).toContainText('Brésil');
  await expect(f).toContainText('13 victoires, 2 défaites');
  await expect(f).toContainText('12 victoires, aucune défaite');
  await expect(f).toContainText('180 cm');
  await expect(f).toContainText('Orthodoxe');
  await expect(f).toContainText('Lobo Gym MMA');
  await page.locator('#page [data-act="pg-follow"]').click();
  expect(await page.evaluate(() => S.fav.includes('C:xmm4881999') && S.xteams.xmm4881999.mm)).toBe(1);
  // un combattant hors du catalogue, suivi depuis sa page
  await page.evaluate(() => openTeam('ufc', '4705658'));
  await expect(page.locator('#page h1').first()).toHaveText('Alex Pereira');
  await page.locator('#page [data-act="pg-follow"]').click();
  expect(await page.evaluate(() => S.xteams.xmm4705658 && S.xteams.xmm4705658.l)).toBe('ufc');
  await page.evaluate(() => { while (PG.stack.length) pgBack(); }); await page.waitForTimeout(400);
  await page.evaluate(() => pickComp('all'));
  await expect(page.locator('#v-home .rail')).toContainText('Pereira');
});

test('mode sans spoiler : le dernier gala masqué, puis révélé ; page complète, premiers pas', async ({ page }) => {
  await boot(page, { store: store(undefined, { spoiler: { ufc: true } }) }); await homeReady(page); await open(page);
  const l = box(page, 'mml');
  await expect(l.locator('.mmr')).toHaveCount(0);
  await expect(l.locator('.tnp.w')).toHaveCount(0);
  await l.locator('[data-act="mm-rev"]').first().click();
  await expect(l.locator('.mmr').first()).toHaveText('KO/TKO · 1er round, 0:58');
  await page.evaluate(() => openLeague('ufc'));
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Calendrier', 'Classement', 'Actus']);
  await expect(box(page, 'mmc1', '#page').locator('h2')).toHaveText('À venir');
  await expect(box(page, 'mmc2', '#page').locator('.f1sr').first()).toContainText('UFC 335 · Oliveira vs Lopes');
  await page.evaluate(() => { while (PG.stack.length) pgBack(); });
  // premiers pas : un onglet UFC, les combattants par catégorie avec leur bilan et leur pays
  await page.evaluate(() => { OB.fromMe = true; OB.step = 1; OB.tab = 'mma'; OB.sel = S.fav.slice(); const o = $('#onb'); o.classList.add('on'); o.setAttribute('aria-hidden', 'false'); obRender(); });
  await expect(page.locator('#onb [data-act="ob-tab"][data-k="mma"]')).toHaveText('UFC');
  await expect(page.locator('#onb')).toContainText('Poids plumes');
  await expect(page.locator('#onb')).toContainText('Poids mi-moyens');
  await expect(page.locator('#onb .ob-row', { hasText: 'Yair Rodriguez' })).toContainText('Mexique');
});

test('Pour toi et Matchs : le gala de tes combattants (UFC 335 daté d\'aujourd\'hui pour le test)', async ({ page }) => {
  await boot(page, { store: store(['C:xmm4881999', 'L:ufc', 'C:liv', 'L:pl']) }); await homeReady(page); await open(page);
  await page.evaluate(() => { const e = mmEvs().find(x => x.t === 'UFC 335'); e.date = Date.now() - 3 * 3600e3; e.bs.forEach(b => { b.date = e.date; }); pickComp('all'); });
  const nt = page.locator('#v-home [data-g="nuit"]');
  await expect(nt).toContainText('UFC 335 · Combat principal');
  await expect(nt).toContainText('Lopes bat Oliveira · KO/TKO');
  const pt = box(page, 'ptmm');
  await expect(pt.locator('h2')).toHaveText('UFC');
  await expect(pt.locator('.mmb')).toHaveCount(1);
  await page.evaluate(() => go('games'));
  const g = page.locator('#v-games section[aria-labelledby="gl-ufc"]');
  await expect(g).toContainText('UFC 335 · 13 combats');
  await expect(g.locator('.mmb')).toHaveCount(8);
  await expect(g.locator('.mmb').first()).toContainText('Diego Lopes');
});

test('à 320 px : aucun nom coupé dans les pages de l\'UFC', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  expect(await cut(page, '#v-home .mmf b, #v-home .tneh b, #v-home .tnp .nm, #v-home .f1sr b')).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.evaluate(id => openMmEv(id), await ufc335(page));
  expect(await cut(page, '#page .tnp .nm, #page .mmf b, #page h1')).toEqual([]);
  await page.evaluate(() => { while (PG.stack.length) pgBack(); openTeam('ufc', '4881999'); });
  expect(await cut(page, '#page .f1fi b, #page h1')).toEqual([]);
});

// Demande n° 68 (25 décembre 2026) : la page d'un combat, ouverte par l'en-tête de sa ligne ou la pilule du combat principal.
// ESPN ne donne pendant un combat que le round et le temps ; après, l'issue et les cartons des trois juges.
test('page d\'un combat fini avant la limite : l\'affiche, les rounds, le face-à-face, le combat en bref, les derniers combats', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  await page.evaluate(id => openMmEv(id), await ufc335(page));
  await box(page, 'mmi1', '#page').locator('[data-act="mm-b"]').click();
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Combat', 'Derniers combats']);
  await expect(page.locator('#page h1').first()).toHaveText('UFC 335');
  const c = box(page, 'mmbb', '#page');
  await expect(c.locator('.tnbh')).toContainText('Combat principal');
  await expect(c.locator('.tnbh')).toContainText('Terminé');
  await expect(c.locator('.mmf.w b')).toHaveText('Diego Lopes');
  await expect(c.locator('.mmr')).toHaveText('Lopes l’emporte · KO/TKO · 1er round, 0:58');
  await expect(c.locator('.mmrd span')).toHaveCount(5);
  await expect(c.locator('.mmrd span.fin')).toHaveText('1');
  await expect(c.locator('.mmrd span.on')).toHaveCount(1);
  await expect(box(page, 'mmbj', '#page')).toHaveCount(0); // pas de cartons après un KO
  const f = box(page, 'mmbf', '#page');
  await expect(f.locator('.mmtr.hd b')).toHaveText(['Oliveira', 'Lopes']);
  await expect(f.locator('.mmtr', { hasText: 'Bilan' })).toContainText(/\d+-\d+-\d+/);
  await expect(f.locator('.mmtr', { hasText: 'Allonge' })).toContainText(/\d{3} cm/);
  const i = box(page, 'mmbi', '#page');
  await expect(i).toContainText('Combat principal');
  await expect(i).toContainText('5 rounds de 5 minutes');
  await expect(i).toContainText('T-Mobile Arena');
  // les derniers combats de chacun avant celui-ci
  await page.locator('#page [data-act="pg-tab"][data-k="par"]').click();
  const p = box(page, 'mmbp', '#page');
  await expect(p.locator('.lhseg button')).toHaveText(['Oliveira', 'Lopes']);
  await p.locator('.lhseg button').nth(1).click();
  await expect(p.locator('.lhseg button').nth(1)).toHaveAttribute('aria-pressed', 'true');
  const exp = await page.evaluate(() => { const [b] = mmFind(pgTop().id); return mmBoutsOf(b.p[1].id).filter(([y]) => y.id !== b.id && y.done && y.date < b.date).length; });
  if (exp) await expect(p.locator('.mmb')).toHaveCount(Math.min(exp, 5)); else await expect(p).toContainText('Aucun autre combat');
});

test('page d\'un combat à la décision : les cartons des trois juges et ce qu\'ils disent ; sans décision, pas de cartons', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  await page.evaluate(id => openMmEv(id), await ufc335(page));
  await box(page, 'mmi2', '#page').locator('.mmb', { hasText: 'Décision partagée' }).locator('.tnh').click();
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"].on')).toHaveText('Combat');
  const exp = await page.evaluate(() => { const [b] = mmFind(pgTop().id); const w = b.p.find(x => x.w), l = b.p.find(x => !x.w); return [f1Last(w.name), f1Last(l.name)]; });
  const j = box(page, 'mmbj', '#page');
  await expect(j.locator('.mmjr:not(.hd)')).toHaveCount(3);
  await expect(j.locator('.mmjr:not(.hd) b.w')).toHaveCount(3);
  await expect(j.locator('.tnsum')).toHaveText(`Deux juges pour ${exp[0]}, un pour ${exp[1]}.`);
  await expect(j).toContainText('Cartons sur 30 points');
  await expect(box(page, 'mmbb', '#page').locator('.mmrd span.on')).toHaveCount(3);
  await page.evaluate(id => { while (PG.stack.length) pgBack(true); openMmEv(id); }, await ufc335(page));
  await box(page, 'mmi2', '#page').locator('.mmb', { hasText: 'Décision unanime' }).first().locator('.tnh').click();
  await expect(box(page, 'mmbj', '#page').locator('.tnsum')).toHaveText(/^Les trois juges donnent la victoire à .+\.$/);
  await page.evaluate(id => { while (PG.stack.length) pgBack(true); openMmEv(id); }, await ufc335(page));
  await box(page, 'mmi2', '#page').locator('.mmb', { hasText: 'Sans décision' }).locator('.tnh').click();
  await expect(box(page, 'mmbb', '#page').locator('.mmr')).toContainText('Sans décision');
  await expect(box(page, 'mmbj', '#page')).toHaveCount(0);
});

test('page d\'un combat en direct (le co-principal d\'UFC 335 remis au 2e round), à venir, et en mode sans spoiler', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  await page.evaluate(id => { const co = MM.ev[id].bs.find(b => b.co); Object.assign(co, { state: 'in', done: false, stn: 'STATUS_IN_PROGRESS', rd: 2, clk: '3:12', how: '' }); co.p.forEach(x => { x.w = false; x.sc = []; });
    MM.at = MM.lv = Date.now() + 1e12; window.__co = co.id; openMmB(co.id); }, await ufc335(page));
  const c = box(page, 'mmbb', '#page');
  await expect(c.locator('.tnst.lv')).toHaveText('En direct · 2e round, 3:12');
  await expect(c.locator('.mmrd span.cur')).toHaveText('2');
  await expect(c.locator('.mmrd span.on')).toHaveCount(1);
  await expect(page.locator('#page')).toContainText('relus toutes les minutes');
  await expect(c.locator('.mmf small').first()).toHaveText(/^\d+-\d+-\d+ · /); // le bilan avant la fin du combat
  // à venir : le jour du gala et le compte à rebours, pas de rounds joués
  await page.evaluate(() => { while (PG.stack.length) pgBack(true); openMmB(mmMain(mmNextEvs()[0]).id); });
  await expect(c.locator('.mmcd')).toHaveText(/Dans \d+ jours/);
  await expect(c.locator('.mmrd span.on')).toHaveCount(0);
  // mode sans spoiler : ni issue, ni rounds, ni bilans, puis « Révéler »
  await page.evaluate(id => { while (PG.stack.length) pgBack(true); S.spoiler.ufc = true; openMmB(mmMain(MM.ev[id]).id); }, await ufc335(page));
  await expect(c.locator('.mmr')).toHaveCount(0);
  await expect(c.locator('.mmrd span.on')).toHaveCount(0);
  await expect(box(page, 'mmbf', '#page')).not.toContainText('Bilan');
  await c.locator('[data-act="mm-rev"]').click();
  await expect(c.locator('.mmf.w b')).toHaveText('Diego Lopes');
  await expect(box(page, 'mmbf', '#page')).toContainText('Bilan');
});

test('à 320 px : la page d\'un combat ne déborde pas, aucun nom coupé', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await boot(page, { store: store() }); await homeReady(page); await open(page);
  await page.evaluate(id => openMmB(mmMain(MM.ev[id]).id), await ufc335(page));
  await expect(box(page, 'mmbf', '#page').locator('.mmtr.hd')).toHaveCount(1);
  expect(await cut(page, '#page .mmf b, #page .mmtr b, #page .mmjr b, #page h1, #page .f1fi b')).toEqual([]);
  await expect.poll(() => page.evaluate(() => Math.max(...[...document.querySelectorAll('#page .lbx')].map(e => e.getBoundingClientRect().right)))).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
