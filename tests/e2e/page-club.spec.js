import { test, expect, boot, homeReady, FAVS, clubTab, method } from '../support/fixtures.js';
import { ruBoot } from '../support/rugby.js';

// La page d'un club, rangée (audit du 29 décembre 2026, prototype validé le 29 décembre 2026, « Oui ») : fonctions `cl…` et `kn…`.
// L'Aperçu dit l'essentiel ; chaque analyse y tient en une ligne (« À savoir », sept au plus) qui mène à sa boîte entière, dans son onglet.
// Horloge des tests : jeudi 17 décembre 2026. Les boîtes elles-mêmes sont vérifiées dans leurs fichiers (series, course, rythme, matchs-serres…).
const kn = page => page.locator('#page section[aria-labelledby="knb"]');
const line = (page, b) => kn(page).locator(`[data-act="kn"][data-v="${b}"]`);
const heads = page => page.locator('#page .lbx h2').allTextContents();
const club = async (page, lk, id, n) => { await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]); await expect(kn(page).locator('.knr')).toHaveCount(n, { timeout: 20000 }); await expect(kn(page).locator('.skel')).toHaveCount(0, { timeout: 15000 }); };
const state = page => page.evaluate(() => { const p = pgTop(), el = $('#page'); return { tab: p && (p.tab || 'res'), y: Math.round(el.scrollTop), on: el.classList.contains('on'), layers: UI.layers.length, skip: UI.skipPop || 0, focus: (document.activeElement.dataset || {}).v || document.activeElement.id }; });
// la boîte est juste sous la barre d'onglets, ou entière à l'écran quand la page ne descend pas plus bas
const under = (page, b) => page.evaluate(b => { const el = $('#page'), s = document.querySelector(`#page section[aria-labelledby="${b}"]`); if (!s) return 'absente'; const r = s.getBoundingClientRect(), g = r.top - document.querySelector('#page-in nav.tabs').getBoundingClientRect().bottom, end = el.scrollTop + el.clientHeight >= el.scrollHeight - 24;
  return g >= 0 && (g <= 24 || (end && r.bottom <= innerHeight)) ? 'sous la barre' : `écart ${Math.round(g)}, bas de page ${end}`; }, b);
const LINES = [['avb', 'matchs'], ['srb', 'matchs'], ['ryb', 'sea'], ['crb', 'table'], ['csb', 'table'], ['msb', 'stats'], ['cab', 'squad']];

test('Knicks : l’Aperçu dans l’ordre, sept lignes au plus, chacune avec sa conclusion', async ({ page }) => {
  await boot(page); await homeReady(page); await club(page, 'nba', '18', 7);
  expect((await heads(page)).filter(t => t !== 'Dernières actus' && t !== 'Joueurs clés')).toEqual(['Prochain match', 'Forme', 'Sa semaine', 'Classement', 'À savoir', 'Pour aller plus loin']);
  expect(await kn(page).locator('.srh').evaluateAll(l => l.map(b => ['.srn', '.srt b', '.srt small'].map(s => b.querySelector(s).textContent.replace(/[\u00a0\u202f]/g, ' ')).join(' | ')))).toEqual([
    '3 | matchs de suite à domicile | Ses 6 prochains matchs, dont 3 à l’extérieur',
    '3 | défaites de suite | Depuis le 27 novembre · à domicile',
    '4 | victoires de moins qu’il y a un an | 15 victoires après 27 matchs',
    '1–15 | Rien n’est encore décidé | Places encore possibles. 4 matchs de retard sur le 1er, Celtics',
    '6e | Au 1er tour, contre le Heat (3e) | Si la saison s’arrêtait ce soir',
    '44 % | de victoires quand c’est serré | 4 sur 9, contre 61 % le reste du temps',
    '3 | points avant un cap pour Karl-Anthony Towns | 17 000 points en carrière']);
  // le rang de l'en-tête est celui du tableau montré dessous
  const rk = await page.locator('#page section[aria-labelledby="tcl"] .cgln.me').evaluate(r => parseInt(r.textContent)); expect(await page.evaluate(() => clRank(pgTop())[0])).toBe(rk + 'e');
  await expect(page.locator('#page section[aria-labelledby="tcl"] .cgln')).toHaveCount(5);
  await expect(page.locator('#page section[aria-labelledby="tcl"] .cgz')).toHaveText('Playoffs'); await expect(page.locator('#page section[aria-labelledby="tfm"] .cgfs > *')).toHaveCount(5); await expect(page.locator('#page .cgwk .cgl')).toHaveText('Sa semaine, 1 victoire et 1 défaite');
  await page.locator('#page section[aria-labelledby="tcl"]').getByRole('button', { name: 'Tout le classement' }).click(); await expect(page.locator('#page nav.tabs [data-k="table"]')).toHaveAttribute('aria-pressed', 'true');
});

test('« Son rythme » attend la saison dernière : la ligne ne change pas de conclusion sous les yeux', async ({ page }) => {
  let ouvre; const porte = new Promise(r => { ouvre = r; }); await boot(page); await homeReady(page); await page.route(/\/teams\/18\/schedule\?season=2026/, async r => { await porte; await r.fallback(); });
  await page.evaluate(() => openTeam('nba', '18')); await expect.poll(() => page.evaluate(() => { const st = ryState(pgTop()); return !!(st && st.pwait); }), { timeout: 20000 }).toBe(true); await page.evaluate(() => renderPage()); // sa saison est là, la dernière pas encore
  await expect(line(page, 'csb')).toBeVisible({ timeout: 20000 }); await expect(line(page, 'ryb')).toHaveCount(0); await expect(kn(page).locator('.knw')).not.toHaveCount(0);
  ouvre(); await expect(line(page, 'ryb').locator('.srt b')).toHaveText(/^victoires de moins qu’il y a un an$/, { timeout: 15000 }); await expect(kn(page).locator('.knw')).toHaveCount(0);
});

test('chaque ligne ouvre sa boîte sous la barre d’onglets ; le bouton, le geste arrière et l’onglet Aperçu ramènent à la ligne', async ({ page }) => {
  await boot(page); await homeReady(page); await page.evaluate(() => { history.replaceState({ t: 'base' }, ''); $('#page').style.overflowAnchor = 'none'; }); await club(page, 'nba', '18', 7); // comme Safari, qui ne recale pas le défilement
  expect(await kn(page).locator('.srh').evaluateAll(l => l.map(b => [b.dataset.v, b.dataset.k]))).toEqual(LINES);
  for (const [i, [b, tab]] of LINES.entries()) {
    await line(page, b).scrollIntoViewIfNeeded(); await line(page, b).click();
    await expect.poll(async () => (await state(page)).tab).toBe(tab); await expect(page.locator(`#page section[aria-labelledby="${b}"]`)).toBeVisible({ timeout: 15000 });
    await expect.poll(() => under(page, b), { message: b, timeout: 6000 }).toBe('sous la barre');
    // l'onglet ouvert est entier dans la barre ; un lecteur d'écran est sur le titre de la boîte
    expect(await page.evaluate(() => { const n = $('#page-in nav.tabs').getBoundingClientRect(), o = $('#page-in nav.tabs .on').getBoundingClientRect(); return o.left >= n.left - 1 && o.right <= n.right + 1; })).toBe(true);
    const y = await page.evaluate(() => pgTop().kn.y);
    if (i % 3 === 0) await page.locator('#page [data-act="pg-back"]').click(); else if (i % 3 === 1) await page.goBack(); else await page.locator('#page nav.tabs [data-k="res"]').click();
    await expect.poll(async () => { const s = await state(page); return [s.tab, s.focus, s.on, s.layers, s.skip, Math.abs(s.y - y) <= 20]; }, { message: 'retour de ' + b }).toEqual(['res', b, true, 1, 0, true]);
  }
  // encore un retour : la page se ferme, l'historique est revenu au départ
  await page.locator('#page [data-act="pg-back"]').click(); await expect(page.locator('#page')).not.toHaveClass(/\bon\b/);
  await expect.poll(() => page.evaluate(() => [history.state && history.state.t, UI.layers.length, UI.skipPop || 0])).toEqual(['base', 0, 0]);
});

test('une ligne, puis un match, puis la navigation de l’iPad : l’historique reste juste ; au clavier aussi', async ({ page }) => {
  await boot(page); await homeReady(page); await page.evaluate(() => history.replaceState({ t: 'base' }, '')); await club(page, 'pl', '364', 4);
  await line(page, 'avb').focus(); await page.keyboard.press('Enter'); await expect.poll(async () => { const s = await state(page); return [s.tab, s.focus]; }).toEqual(['matchs', 'avb']);
  await page.locator('#page section[aria-labelledby="avb"] .avr').nth(1).click(); await expect(page.locator('#match')).toHaveClass(/\bon\b/); await page.goBack();
  await expect(page.locator('#match')).not.toHaveClass(/\bon\b/); expect((await state(page)).tab).toBe('matchs'); // toujours dans l'onglet de la boîte
  await page.goBack(); await expect.poll(async () => (await state(page)).focus).toBe('avb');
  // d'une ligne, un autre onglet puis Retour : l'Aperçu, à la ligne quittée
  await line(page, 'crb').click(); await clubTab(page, 'stats'); await page.goBack(); await expect.poll(async () => { const s = await state(page); return [s.tab, s.focus]; }).toEqual(['res', 'crb']);
  // d'une ligne, directement une autre vue : la navigation reste à portée à côté de la page sur iPad
  await page.setViewportSize({ width: 1180, height: 820 }); await expect(page.locator('#page .pgc2').first()).toBeVisible();
  await line(page, 'msb').click(); await expect.poll(async () => (await state(page)).tab).toBe('stats'); await page.locator('#nav [data-act="go"][data-v="games"]').click();
  await expect(page.locator('#page')).not.toHaveClass(/\bon\b/); await expect(page.locator('#v-games')).toBeVisible();
  await expect.poll(() => page.evaluate(() => [history.state && history.state.t, UI.layers.length, UI.skipPop || 0])).toEqual(['base', 0, 0]);
});

test('les replis : la semaine en détail, la fiche du club et la méthode, une boîte à la fois', async ({ page }) => {
  await boot(page); await homeReady(page); await club(page, 'pl', '364', 4);
  const fiche = page.locator('#page section[aria-labelledby="plb"] .srh', { hasText: 'Fiche du club' }); await expect(fiche).toHaveAttribute('aria-expanded', 'false'); await expect(page.locator('#page .frow2')).toHaveCount(0);
  await fiche.click(); await expect(fiche).toHaveAttribute('aria-expanded', 'true'); await expect(page.locator('#page .frow2')).toContainText(['Ville', 'Stade', 'Fondation', 'Ligue']); await fiche.click(); await expect(page.locator('#page .frow2')).toHaveCount(0);
  const wk = page.locator('#page section[aria-labelledby="wkb"]'); await expect(wk.locator('.bxs, .mth, .wkln')).toHaveCount(0); await wk.locator('.cgl').click(); await expect(wk.locator('.cgl')).toHaveAttribute('aria-expanded', 'true'); await method(wk); await expect(wk.locator('.bxs')).toContainText('Calcul FanSight');
  // une boîte dit toujours « Calcul FanSight » ; sa méthode entière s'ouvre au toucher, et elle seule
  await clubTab(page, 'stats'); const b = id => page.locator(`#page section[aria-labelledby="${id}"]`); await expect(b('msb').locator('.mth')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#page .bxs')).toHaveCount(0); await method(b('msb')); await expect(page.locator('#page .bxs')).toHaveCount(1); await expect(b('msb').locator('.bxs')).toContainText('Calcul FanSight d’après');
  await b('msb').locator('.mth > button').click(); await expect(page.locator('#page .bxs')).toHaveCount(0);
  // deux boîtes de même nom interne dans deux onglets ne s'ouvrent pas ensemble
  expect(await page.evaluate(() => { const h = '<section class="lbx" aria-labelledby="csb"><h2 id="csb">T</h2><p class="bxs">Calcul FanSight.</p></section>', p = { tab: 'sea', mt: { 'sea:csb': true } }, a = /<p class="bxs">/.test(clFold(p, h)); p.tab = 'table'; return [a, /<p class="bxs">/.test(clFold(p, h))]; })).toEqual([true, false]);
});

test('mode sans spoiler : aucune ligne ne dit un résultat ; un club suivi mais non masqué garde les siennes', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: FAVS, spoiler: { liv: true } } }); await homeReady(page); await page.evaluate(() => openTeam('pl', '364'));
  await expect(line(page, 'avb')).toBeVisible({ timeout: 20000 }); const wk = page.locator('#page section[aria-labelledby="wkb"]'); await expect(wk.locator('button.cgl')).toHaveText('Sa semaine', { timeout: 15000 }); await expect(page.locator('#page section[aria-labelledby="tfm"]')).not.toContainText(/[VND]|\d-\d/); await wk.locator('button.cgl').click(); await expect(wk.locator('.lhempty')).toBeVisible();
  await expect(kn(page).locator('.skel')).toHaveCount(0, { timeout: 15000 });
  expect(await kn(page).locator('.srh').evaluateAll(l => l.map(b => b.dataset.v))).toEqual(['avb']); await expect(kn(page)).not.toContainText(/points|victoires|places/i);
  await page.evaluate(() => { pgBack(); }); await club(page, 'nba', '18', 7);
});

test('un championnat sans Stats ni Saisons (rugby, basket universitaire) : les boîtes et les lignes vont dans Classement', async ({ page }) => {
  await ruBoot(page); await page.evaluate(() => openTeam('t14', '25922', { name: 'Stade Toulousain' })); await expect(page.locator('#page .skel')).toHaveCount(0, { timeout: 15000 });
  expect(await page.locator('#page nav.tabs [data-act="pg-tab"]').allTextContents()).toEqual(['Aperçu', 'Actus', 'Matchs', 'Classement']);
  const L = await kn(page).locator('.srh').evaluateAll(l => l.map(b => [b.dataset.v, b.dataset.k])); expect(L.length).toBeGreaterThan(0); expect(L.filter(x => x[1] === 'stats' || x[1] === 'sea')).toEqual([]);
  for (const [b, tab] of L) { await line(page, b).click(); await expect(page.locator(`#page section[aria-labelledby="${b}"]`)).toBeVisible(); expect((await state(page)).tab).toBe(tab); await page.locator('#page [data-act="pg-back"]').click(); await expect(line(page, b)).toBeFocused(); }
  await clubTab(page, 'table'); await expect(page.locator('#page section[aria-labelledby="six"] .sgrid')).toContainText('9-0-4');
  // la même règle pour la NCAA, qui n'a pas ces deux onglets non plus
  expect(await page.evaluate(() => ['ncaa', 't14', 'pl', 'nba'].map(lk => [clAt({ lk }, 'stats'), clAt({ lk }, 'sea'), clAt({ lk }, 'matchs')].join()))).toEqual(['table,table,matchs', 'table,table,matchs', 'stats,sea,matchs', 'stats,sea,matchs']);
});

test('une sélection garde sa page : ni « À savoir », ni méthode repliée', async ({ page }) => {
  await boot(page); await homeReady(page); await page.evaluate(() => openTeam('wc', '478')); await expect(page.locator('#page .lbx').first()).toBeVisible({ timeout: 15000 });
  expect(await page.evaluate(() => clOk(pgTop()))).toBe(false); await expect(page.locator('#page .knbx, #page .mth, #page .clp')).toHaveCount(0);
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : rien ne déborde, aucun nom coupé, 44 px à toucher, dans chaque onglet`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 }); await boot(page, { store: { fav: FAVS, onboarded: true, spo0: 1, theme } }); await homeReady(page); await club(page, 'nba', '18', 7);
  const bad = () => page.evaluate(() => ({ over: Math.max($('#page').scrollWidth - $('#page').clientWidth, document.documentElement.scrollWidth - innerWidth),
    cut: $$('#page .srt b, #page .srt small, #page .srn, #page .strow .nm, #page .mth span, #page .frow2 b').filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent),
    small: $$('#page .knbx button, #page .mth > button, #page .bxp').filter(e => e.offsetWidth).map(e => { const a = getComputedStyle(e, '::after'), x = a.content !== 'none' && a.position === 'absolute' ? -parseFloat(a.top) * 2 : 0; return [e.textContent, e.offsetHeight + (x || 0)]; }).filter(x => x[1] < 44) }));
  expect(await bad()).toEqual({ over: 0, cut: [], small: [] });
  for (const k of ['matchs', 'table', 'squad', 'stats', 'sea']) { await clubTab(page, k); await page.waitForTimeout(400); expect([k, await bad()]).toEqual([k, { over: 0, cut: [], small: [] }]); }
});

test('grand écran : deux colonnes, le match et le classement à gauche, les actus et « À savoir » à droite ; en rétrécissant, tout revient dans l’ordre du téléphone', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 }); await boot(page); await homeReady(page); await club(page, 'nba', '18', 7);
  const col = s => page.locator(`#page ${s} h2`).allTextContents();
  expect((await col('.pgc1')).slice(0, 4)).toEqual(['Prochain match', 'Forme', 'Sa semaine', 'Classement']); const r = await col('.pgc2'); expect(r.slice(0, 2)).toEqual(['Dernières actus', 'À savoir']); expect(r.pop()).toBe('Pour aller plus loin');
  await line(page, 'cab').click(); await expect.poll(() => under(page, 'cab'), { timeout: 6000 }).toBe('sous la barre'); expect((await state(page)).tab).toBe('squad'); await page.goBack(); await expect(line(page, 'cab')).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 }); await expect.poll(async () => (await heads(page)).slice(0, 5)).toEqual(['Prochain match', 'Forme', 'Sa semaine', 'Dernières actus', 'Classement']);
});
