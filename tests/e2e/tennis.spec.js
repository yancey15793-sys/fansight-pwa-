import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Tennis (23 décembre 2026, prototype validé) : les circuits ATP et WTA, en simple seulement. Un match n'a ni domicile ni
// extérieur : le module TN lit le tableau des scores ESPN sur des plages de dates (les tournois des cinq mois à venir, ceux des
// douze derniers jours, les deux mois d'avant à la demande), le classement (150 premiers) et la fiche d'un joueur.
// Horloge des tests : 17 décembre 2026, intersaison (Brisbane reprend le 3 janvier).
const hs = id => `https://a.espncdn.com/combiner/i?img=/i/headshots/tennis/players/full/${id}.png&w=200&h=200&scale=crop&cquality=60`;
const pl = (id, name, last, tn, photo = true) => ({ name, abbr: last.slice(0, 3).toUpperCase(), short: last, l: tn, espn: id, m: [], kw: [name, last], logo: photo ? hs(id) : '', col: '#2a2b2e', x: true, tn });
const XT = { xtn3623: pl('3623', 'Jannik Sinner', 'Sinner', 'atp'), xtn10052: pl('10052', 'Arthur Fils', 'Fils', 'atp', false), xtn3038: pl('3038', 'Aryna Sabalenka', 'Sabalenka', 'wta') };
const store = (fav = ['C:xtn3623', 'C:liv', 'L:atp', 'C:xtn10052', 'L:wta', 'C:xtn3038', 'L:pl'], extra = {}) => ({ onboarded: true, spo0: 1, fav, xteams: XT, ...extra });
const tnReady = (page, lk) => page.waitForFunction(lk => TN[lk].ok && TN[lk].rk.length && !TN[lk].p, lk, { timeout: 15000 });
const open = async (page, lk) => { await page.evaluate(lk => pickComp(lk), lk); await tnReady(page, lk); await expect(page.locator('#v-home .lhh h1')).toHaveText(lk.toUpperCase()); };
const box = (page, id, root = '#v-home') => page.locator(`${root} section[aria-labelledby="${id}"]`);
const cut = (page, sel) => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()), sel);

test('la page de l\'ATP : prochains tournois et leur tenant du titre, dernier vainqueur, classement avec tes joueurs', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'atp');
  await expect(page.locator('#v-home .lhh')).toContainText('Tennis, circuit masculin, saison 2027');
  await expect(page.locator('#v-home .lcs')).toHaveText(/^Alexander Zverev est premier avec 2.400 points d’avance sur Jannik Sinner\.$/);
  const g = box(page, 'tng');
  await expect(g.locator('h2')).toHaveText('Prochains tournois');
  await expect(g.locator('.pfh')).toHaveText(/Dans \d+ jours/);
  await expect(g.locator('.lcnm')).toHaveText('Brisbane International'); // sans « presented by ANZ »
  await expect(g.locator('.pfp')).toHaveText('Brisbane, Australie. Tenant du titre : Daniil Medvedev.');
  await expect(g.locator('.lcdt')).toHaveCount(2); await expect(g.locator('.lcdt').first()).toContainText('Tenant du titre : Jakub Mensik');
  const l = box(page, 'tnl');
  await expect(l.locator('.tnw b')).toHaveText('Martin Landaluce');
  await expect(l.locator('.tnw')).toContainText('Next Gen ATP Finals');
  await expect(l.locator('.tnw')).toContainText(/Finale contre Darwin Blanch : 4.0 4.2 3.4 \(4\) 4.2/); // le jeu décisif perdu par le vainqueur
  const r = box(page, 'tnr');
  await expect(r.locator('.lhr:not(.hd)')).toHaveCount(10);
  await expect(r.locator('.lhr:not(.hd)').first()).toContainText('Alexander Zverev');
  await expect(r.locator('.lhr:not(.hd)').first()).toContainText('Allemagne');
  await expect(r.locator('.lhr.me')).toHaveCount(2); // Sinner et Fils
  await expect(r.locator('.bxsub')).toContainText('Classement du');
  const n = box(page, 'tnn');
  await expect(n.locator('h2')).toHaveText('À venir');
  await expect(n.locator('.lcdt').filter({ hasText: 'Open d’Australie' }).locator('small')).toHaveText('Melbourne, Australie. Grand Chelem');
  // le tennis n'entre pas dans les journées de l'accueil
  expect(await page.evaluate(() => dayLeagues().filter(k => LEAGUES[k].ten))).toEqual([]);
});

test('une seule bulle Tennis pour les deux circuits, avec sa boîte de choix', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  const b = page.locator('.comps .spt.mg');
  await expect(b).toHaveCount(1);
  await expect(b).toContainText('ATP');
  await page.evaluate(() => pickComp('atp'));
  await page.locator('.comps .spt.mg .chv').click();
  const m = page.locator('#cmenu');
  await expect(m).toHaveAttribute('aria-label', 'Tennis');
  await expect(m.locator('b')).toHaveText(['ATP', 'WTA']);
  await expect(m.locator('small')).toHaveText(['Circuit masculin', 'Circuit féminin']);
  await m.locator('[data-k="wta"]').click();
  await tnReady(page, 'wta');
  await expect(page.locator('#v-home .lhh h1')).toHaveText('WTA');
  await expect(box(page, 'tng').locator('.pfp')).toContainText('Tenante du titre : Aryna Sabalenka');
  await expect(box(page, 'tnr').locator('.lhr.me')).toContainText('Aryna Sabalenka');
});

test('page d\'un tournoi : le tournoi, puis un onglet par tour, le vainqueur en gras ; un tableau pas encore tiré', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'atp');
  await box(page, 'tnl').locator('.tnw').click();
  await expect(page.locator('#page h1').first()).toHaveText('Next Gen ATP Finals');
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Le tournoi', 'Groupes', 'Demies', 'Finale']);
  const f = box(page, 'tnrd', '#page');
  await expect(f.locator('h2')).toHaveText('Finale');
  await expect(f.locator('.tnm')).toHaveCount(1);
  await expect(f.locator('.tnp.w .nm')).toHaveText('1Martin Landaluce'); // la tête de série, puis le nom
  await expect(f.locator('.tnp.w .s')).toHaveText(['4', '4', '34', '4']); // 3-4 avec 4 points au jeu décisif
  await expect(f.locator('.tnp.l .nm')).toContainText('Darwin Blanch');
  await page.locator('#page [data-act="pg-tab"][data-k="info"]').click();
  await expect(box(page, 'tni2', '#page')).toContainText('Reggio Calabria, Italie'); // la ville avant le pays, sans le court
  await page.evaluate(() => { while (PG.stack.length) pgBack(); });
  // l'Open d'Australie : la finale « annulée » d'ESPN entre deux inconnus ne fait pas un tour en cours
  await page.evaluate(() => openTnEv('atp', tnNextEvs('atp').find(e => e.major).id));
  await expect(page.locator('#page h1').first()).toHaveText('Open d’Australie');
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Le tournoi']);
  await expect(box(page, 'tni0', '#page')).toContainText('Le tableau n’est pas encore tiré.');
  await expect(box(page, 'tni2', '#page')).toContainText('Grand Chelem');
  await expect(box(page, 'tni2', '#page')).toContainText('Melbourne, Australie');
});

test('un joueur : rang, points, derniers matchs (deux mois d\'avant chargés à la demande), fiche ; le suivre', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'atp');
  await box(page, 'tnr').locator('.lhr', { hasText: 'Alexander Zverev' }).click();
  await expect(page.locator('#page h1').first()).toHaveText('Alexander Zverev');
  await expect(page.locator('#page .pghd')).toContainText('1re');
  await expect(page.locator('#page')).toContainText('10350');
  const d = box(page, 'tnpd', '#page');
  await expect(d.locator('.tnh').first()).toContainText('ATP Finals · Finale');
  expect(await d.locator('.tnm').count()).toBeGreaterThan(3);
  const fi = box(page, 'tnfi', '#page');
  await expect(fi).toContainText('Allemagne');
  await expect(fi).toContainText(/Droitier|Gaucher/);
  await expect(fi).toContainText(/\d{3} cm/);
  await page.locator('#page [data-act="pg-follow"]').click();
  expect(await page.evaluate(() => S.fav.includes('C:xtn2375') && S.xteams.xtn2375.tn)).toBe('atp');
  await page.evaluate(() => { while (PG.stack.length) pgBack(); pickComp('all'); });
  await expect(page.locator('#v-home .rail')).toContainText('Zverev');
  // un joueur sans match récent : sa fiche seulement, rien d'inventé
  await page.evaluate(() => openTeam('atp', '3623'));
  await expect(box(page, 'tnfi', '#page')).toContainText('Italie');
  await expect(box(page, 'tnpd', '#page')).toHaveCount(0);
});

test('mode sans spoiler : le dernier vainqueur masqué, puis révélé ; page complète, premiers pas', async ({ page }) => {
  await boot(page, { store: store(undefined, { spoiler: { atp: true } }) }); await homeReady(page); await open(page, 'atp');
  const l = box(page, 'tnl');
  await expect(l).toContainText('Finale masquée');
  await expect(l).not.toContainText('Landaluce');
  await l.locator('[data-act="tn-rev"]').click();
  await expect(l.locator('.tnw b')).toHaveText('Martin Landaluce');
  await page.evaluate(() => openLeague('atp'));
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Calendrier', 'Classement', 'Actus']);
  await expect(box(page, 'tnc1', '#page').locator('h2')).toHaveText('À venir');
  await page.locator('#page [data-act="pg-tab"][data-k="rank"]').click();
  await expect(box(page, 'tnra', '#page').locator('.lhr:not(.hd)')).toHaveCount(150);
  await page.evaluate(() => { while (PG.stack.length) pgBack(); });
  // premiers pas : un onglet Tennis, les 50 premiers de chaque circuit
  await page.evaluate(() => { OB.fromMe = true; OB.step = 1; OB.tab = 'tennis'; OB.sel = S.fav.slice(); const o = $('#onb'); o.classList.add('on'); o.setAttribute('aria-hidden', 'false'); obRender(); });
  await expect(page.locator('#onb [data-act="ob-tab"][data-k="tennis"]')).toHaveText('Tennis');
  await expect(page.locator('#onb')).toContainText('Joueurs · ATP');
  await expect(page.locator('#onb')).toContainText('Joueuses · WTA');
  await expect(page.locator('#onb')).toContainText('1re · Allemagne');
});

test('Pour toi et Matchs : les matchs de tes joueurs (un vrai match daté d\'aujourd\'hui pour le test)', async ({ page }) => {
  await boot(page, { store: store(['C:xtn3623', 'L:atp', 'C:liv', 'L:pl']) }); await homeReady(page); await open(page, 'atp');
  // la finale du Next Gen, jouée il y a deux heures par un joueur que l'on suit
  await page.evaluate(() => { const e = tnLastEvs('atp')[0]; const f = tnFinal(e); f.date = Date.now() - 2 * 3600e3;
    const w = f.p.find(x => x.w); const k = tnKey(w.id, 'atp', { name: w.name }); addXTeam(k, XT[k] || TEAMS[k]); setFav(S.fav.concat('C:' + k)); pickComp('all'); });
  const nt = page.locator('#v-home [data-g="nuit"]');
  await expect(nt).toContainText('Next Gen ATP Finals · Finale');
  await expect(nt).toContainText('Landaluce bat Blanch 4-0 4-2 3-4 (4) 4-2');
  await expect(nt.locator('.pfl0 b')).toHaveText('Depuis ta visite');
  await expect(box(page, 'pttn').locator('.tnm')).toHaveCount(1);
  await page.evaluate(() => go('games'));
  const g = page.locator('#v-games section[aria-labelledby="gl-atp"]');
  await expect(g).toContainText('Next Gen ATP Finals');
  await expect(g.locator('.tnm')).toHaveCount(1);
});

test('à 320 px : aucun nom coupé dans les pages du tennis', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'atp');
  expect(await cut(page, '#v-home .tneh b, #v-home .tnw b, #v-home .lhr .n b')).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.evaluate(() => openTnEv('wta', tnLastEvs('wta')[0].id, 'Round 1'));
  expect(await cut(page, '#page .tnp .nm, #page h1')).toEqual([]);
  await page.evaluate(() => { while (PG.stack.length) pgBack(); openLeague('atp'); });
  expect(await cut(page, '#page .f1sr b')).toEqual([]);
});

// Demande n° 67 (25 décembre 2026) : la page d'un match, ouverte par l'en-tête de sa ligne. ESPN ne donne que les jeux de chaque set.
test('page d\'un match terminé : score set par set, le vainqueur, le match, face-à-face, parcours des deux joueurs', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'atp');
  await box(page, 'tnr').locator('.lhr', { hasText: 'Alexander Zverev' }).click();
  const d = box(page, 'tnpd', '#page'); await expect(d.locator('.tnh').first()).toContainText('ATP Finals · Finale');
  await d.locator('.tnh[data-act="tn-m"]').first().click();
  await expect(page.locator('#page h1').first()).toHaveText('ATP Finals');
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Match', 'Parcours']);
  const exp = await page.evaluate(() => { const p = pgTop(); const [m] = tnFind('atp', p.id); const w = m.p.find(x => x.w); return { n: m.p[0].sets.length, w: w.name, sum: tnSum(m) }; });
  const sc = box(page, 'tnmb', '#page');
  await expect(sc.locator('.tnbr:not(.hd)')).toHaveCount(2);
  await expect(sc.locator('.tnbr.hd .c')).toHaveCount(exp.n);
  await expect(sc.locator('.tnbr.w')).toContainText(exp.w);
  await expect(sc.locator('.tnwin')).toHaveText('Vainqueur');
  await expect(sc.locator('.tnsum')).toHaveText(exp.sum); expect(exp.sum).toMatch(/ bat .+ \d-\d/);
  await expect(sc.locator('.c.cur')).toHaveCount(0);
  await expect(sc).toContainText('mondial');
  await expect(box(page, 'tnmn', '#page')).toHaveCount(0); // une finale n'a pas de tour suivant
  const mi = box(page, 'tnmi', '#page');
  await expect(mi).toContainText('Turin, Italie');
  await expect(mi).toContainText('Au meilleur des trois sets');
  // parcours : les matchs de chacun avant la finale, phase de groupes comprise
  await page.locator('#page [data-act="pg-tab"][data-k="par"]').click();
  const pa = box(page, 'tnmp', '#page');
  await expect(pa.locator('.lhseg button')).toHaveCount(2);
  expect(await pa.locator('.tnm').count()).toBeGreaterThan(1);
  await expect(pa.locator('.tnm').first()).toContainText('Phase de groupes');
  await pa.locator('.lhseg button').nth(1).click();
  await expect(pa.locator('.lhseg button').nth(1)).toHaveAttribute('aria-pressed', 'true');
  // une demi-finale : son vainqueur au tour suivant
  await page.evaluate(() => { const p = pgTop(); const ev = TN.atp.ev[p.ev]; const f = tnFinal(ev); const w = f.p[0].id; const sf = ev.ms.find(x => x.rd === 'Semifinal' && x.p.some(y => y.id === w)); openTnM('atp', sf.id); });
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"].on')).toHaveText('Match');
  await expect(box(page, 'tnmn', '#page').locator('.tnh')).toContainText('Finale');
});

test('page d\'un match en direct (match terminé remis au 2e set) et en mode sans spoiler', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'atp');
  await page.evaluate(async () => { await tnOld('atp'); const e = TN.atp.ev[Object.keys(TN.atp.ev).find(k => TN.atp.ev[k].name === 'ATP Finals')]; const m = tnFinal(e);
    m.state = 'in'; m.done = false; m.stn = 'STATUS_IN_PROGRESS'; m.p.forEach(x => { x.w = false; });
    m.p[0].sets = [{ v: 6, tb: null, w: true }, { v: 3, tb: null, w: false }]; m.p[1].sets = [{ v: 4, tb: null, w: false }, { v: 2, tb: null, w: false }];
    window.__m = m.id; openTnM('atp', m.id); });
  const sc = box(page, 'tnmb', '#page');
  await expect(sc.locator('.tnst.lv')).toHaveText('En direct · 2e set');
  await expect(sc.locator('.c.cur')).toHaveCount(3); // le numéro du set et les deux joueurs
  await expect(sc.locator('.tnsum')).toHaveText(/ mène un set à zéro · 2e set : 3-2 pour /);
  await expect(sc).toContainText('relu toutes les minutes');
  await expect(sc.locator('.tnwin')).toHaveCount(0);
  // le même match terminé, en mode sans spoiler : rien du score, puis « Révéler »
  await page.evaluate(() => { const [m] = tnFind('atp', window.__m); m.state = 'post'; m.done = true; m.stn = 'STATUS_FINAL'; m.p[0].w = true; S.spoiler.atp = true; renderPage(); });
  await expect(sc.locator('.tnbr .c')).toHaveCount(0);
  await expect(sc.locator('.tnsum')).toHaveCount(0);
  await sc.locator('[data-act="tn-rev"]').click();
  await expect(sc.locator('.tnwin')).toHaveText('Vainqueur');
});

test('à 320 px : la page d\'un match ne déborde pas, aucun nom coupé', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'atp');
  await page.evaluate(async () => { await tnOld('atp'); const e = Object.values(TN.atp.ev).find(x => x.name === 'ATP Finals'); openTnM('atp', tnFinal(e).id); });
  await expect(box(page, 'tnmb', '#page').locator('.tnbr:not(.hd)')).toHaveCount(2);
  expect(await cut(page, '#page .tnbp b, #page h1, #page .f1fi b')).toEqual([]);
  // la page glisse en entrant : mesurer une fois arrivée
  await expect.poll(() => page.evaluate(() => Math.max(...[...document.querySelectorAll('#page .lbx')].map(e => e.getBoundingClientRect().right)))).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
