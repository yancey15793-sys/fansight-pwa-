import { test, expect, boot, homeReady } from '../support/fixtures.js';

// La page d'un joueur (demande n° 72, partie 1) : la fiche, l'aperçu et les matchs de la saison chez ESPN (common/v3 athletes).
// Elle s'ouvre depuis l'effectif, les joueurs clés, les meilleurs joueurs, les compositions et la feuille de match. Un joueur suivi
// est rangé comme un pilote (S.xteams, clé xpa…, pa: 1) et n'est jamais pris pour un club. Réponses enregistrées le 25 décembre 2026.
const JK = 'xpabasketballn3112335', FW = 'xpasoccern303748';
const page$ = page => page.locator('#page');
const box = (page, id) => page.locator(`#page section[aria-labelledby="${id}"]`);
const home = (page, id) => page.locator(`#v-home section[aria-labelledby="${id}"]`);
const openAthP = async (page, lk, id) => { await page.evaluate(([lk, id]) => openAth(lk, id), [lk, id]); await expect(page$(page).locator('.pgid h1, .pgid h2').first()).not.toHaveText(''); await expect(box(page, 'pafi')).toBeVisible({ timeout: 10000 }); };

test('depuis l’effectif du club : la vignette s’ouvre (au doigt et au clavier) sur la page du joueur', async ({ page }) => {
  await boot(page); await homeReady(page);
  await page.evaluate(() => openTeam('pl', '364'));
  await page.evaluate(() => { pgTop().tab = 'squad'; renderPage(); });
  const row = page.locator('#page .sqrow[data-act="page-ath"][data-id="303748"]');
  await expect(row).toBeVisible({ timeout: 10000 });
  expect(await page.locator('#page .sqrow:not([data-act="page-ath"])').count()).toBe(0);
  await row.click();
  await expect(box(page, 'pafi')).toBeVisible({ timeout: 10000 });
  await expect(page$(page).locator('.pgid')).toContainText('Florian Wirtz');
  await expect(page$(page).locator('.pgid')).toContainText('Milieu · Allemagne · Liverpool');
  await expect(page$(page).locator('nav.tabs [data-act="pg-tab"]')).toHaveText(['Aperçu', 'Matchs', 'Actus']);
  // au clavier : Entrée sur la vignette
  await page.evaluate(() => pgBack());
  await expect(row).toBeVisible();
  await row.focus(); await page.keyboard.press('Enter');
  await expect(box(page, 'pafi')).toBeVisible({ timeout: 10000 });
});

test('un footballeur : saison du championnat, derniers matchs, statistiques par compétition en français, fiche convertie', async ({ page }) => {
  await boot(page); await homeReady(page); await openAthP(page, 'pl', '303748');
  await expect(box(page, 'pasu').locator('.bxsub')).toHaveText('2026-27 · Premier League');
  await expect(box(page, 'pasu').locator('.pasts small')).toHaveText(['titularisations (entrées)', 'buts', 'passes décisives', 'tirs']);
  await expect(box(page, 'pasu').locator('.pasts b').first()).toHaveText(/^\d+ \(\d+\)$/);
  await expect(box(page, 'pals').locator('tbody tr')).toHaveCount(5);
  await expect(box(page, 'pals').locator('thead th')).toContainText(['Adv.', 'Rés.', 'RÔLE']);
  await expect(box(page, 'pals').locator('tbody tr').first()).toContainText(/Titulaire|Entré/);
  const comp = box(page, 'pasp').locator('tbody td:first-child');
  await expect(comp).toContainText(['Ligue des champions', 'Premier League', 'Coupe de la Ligue anglaise', 'Matchs amicaux internationaux']);
  await expect(box(page, 'pasp').locator('.zlnote')).toContainText('TIT. titularisations');
  const fi = box(page, 'pafi');
  await expect(fi).toContainText('Né le'); await expect(fi).toContainText('3 mai 2003');
  await expect(fi).toContainText('175 cm'); await expect(fi).toContainText(/\d+ kg/);
  await expect(fi).toContainText('Allemagne');
  await expect(box(page, 'paaw')).toHaveCount(0); // ESPN ne donne pas de distinctions en football : pas de boîte vide
  // Matchs : la saison du championnat, avec la note d'ESPN
  await page.evaluate(() => { pgTop().tab = 'games'; renderPage(); });
  await expect(page.locator('#page .pagl tbody tr').first()).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#page .pgbody')).toContainText('ESPN ne donne les matchs que d’une compétition à la fois');
});

test('un joueur NBA : rangs de la ligue, distinctions traduites, draft et taille en français, la saison match par match', async ({ page }) => {
  await boot(page); await homeReady(page); await openAthP(page, 'nba', '3112335');
  await expect(page$(page).locator('.pgid')).toContainText('Pivot · Serbie · Denver Nuggets');
  await expect(box(page, 'pasu').locator('.pasts small')).toHaveText(['points par match', 'rebonds par match', 'passes déc. par match', 'adresse aux tirs (%)']);
  await expect(box(page, 'pasu').locator('.pasts b').first()).toHaveText(/^\d+,\d$/);
  await expect(box(page, 'pasu').locator('.pasts i').first()).toHaveText(/^(ex aequo, )?\d+e$/);
  await expect(box(page, 'pasu')).toContainText('Rang dans la ligue, d’après ESPN.');
  await expect(box(page, 'pasp').locator('tbody td:first-child')).toHaveText(['Saison régulière', 'Carrière']);
  const aw = box(page, 'paaw');
  await expect(aw).toContainText('Meilleur joueur de la saison (MVP)'); await expect(aw).toContainText('MVP des finales');
  await expect(aw).toContainText('Équipe type de la NBA (1re)'); await expect(aw).toContainText('D’après ESPN.');
  const fi = box(page, 'pafi');
  await expect(fi).toContainText('2014, 2e tour, 41e choix (DEN)'); await expect(fi).toContainText('211 cm');
  await expect(fi).toContainText('Sombor, Serbie'); await expect(fi).toContainText('12e saison');
  await page.evaluate(() => { pgTop().tab = 'games'; renderPage(); });
  await expect(page.locator('#page section .pagl').first()).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#page .pgbody h2').first()).toHaveText(/Saison régulière|Playoffs/);
  await expect(page.locator('#page .pagl thead th')).toContainText(['MIN', 'PTS', 'REB', 'PD']);
});

test('suivre un joueur : rail, Pour toi (Tes joueurs), jamais pris pour un club, retrait', async ({ page }) => {
  await boot(page); await homeReady(page); await openAthP(page, 'nba', '3112335');
  await page.click('#page [data-act="pg-follow"]');
  await expect(page.locator('#page [data-act="pg-follow"]')).toContainText('Suivi');
  const st = await page.evaluate(k => ({ fav: S.fav.includes('C:' + k), x: S.xteams[k], solo: isSoloK(k), pa: isPaK(k) }), JK);
  expect(st.fav).toBe(true); expect(st.solo).toBe(true); expect(st.pa).toBe(true);
  expect(st.x).toMatchObject({ name: 'Nikola Jokic', l: 'nba', espn: '', ath: '3112335', tm: '7', pa: 1 });
  // le rail ouvre la page du joueur, pas celle d'un club
  await page.evaluate(() => { while (pgTop()) pgBack(); UI.comp = 'all'; renderHome(); });
  const tile = page.locator(`[data-act="filter"][data-k="${JK}"]`);
  await expect(tile).toBeVisible();
  await expect(home(page, 'ptpa')).toContainText('Nikola Jokic', { timeout: 10000 });
  await tile.click();
  await expect.poll(() => page.evaluate(() => { const p = pgTop(); return p && p.kind + ':' + p.id + ':' + p.ck; })).toBe(`ath:3112335:${JK}`);
  // ne plus suivre
  await expect(box(page, 'pafi')).toBeVisible({ timeout: 10000 });
  await page.click('#page [data-act="pg-follow"]');
  const after = await page.evaluate(k => ({ fav: S.fav.includes('C:' + k), x: !!S.xteams[k] }), JK);
  expect(after).toEqual({ fav: false, x: false });
});

test('un joueur suivi reste suivi après un rechargement, et sa boîte de Pour toi donne son dernier match', async ({ page }) => {
  const XT = { [FW]: { name: 'Florian Wirtz', abbr: 'FW', short: 'Wirtz', l: 'pl', espn: '', ath: '303748', tm: '364', m: [], kw: ['Florian Wirtz', 'Wirtz'], logo: '', col: '#d11317', x: true, pa: 1 } };
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'C:' + FW, 'L:pl'], xteams: XT } }); await homeReady(page);
  await expect(page.locator(`[data-act="filter"][data-k="${FW}"]`)).toBeVisible();
  const row = home(page, 'ptpa').locator(`[data-act="page-ath"][data-id="303748"]`);
  await expect(row).toContainText('Florian Wirtz', { timeout: 10000 });
  // des phrases entières (2 janvier 2027) : les chiffres, puis le jour, le résultat et l'adversaire, à domicile ou à l'extérieur
  await expect(row.locator('small').filter({ hasText: /(victoire|nul|défaite) \d+-\d+ face (à|aux) .+, (à domicile|à l’extérieur)$/ })).toHaveCount(1); await expect(row).toContainText('Prochain match : samedi 26 décembre à 13:30, face à Hull City, à l’extérieur'); // le match qui vient de finir n'est plus « prochain »
  await page.reload(); await homeReady(page);
  expect(await page.evaluate(k => S.fav.includes('C:' + k) && TEAMS[k].pa === 1 && TEAMS[k].ath === '303748', FW)).toBe(true);
  await row.click();
  await expect(box(page, 'pafi')).toBeVisible({ timeout: 10000 });
});

test('mode sans spoiler : les résultats de moins de 7 jours sont masqués jusqu’au bouton Révéler', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl'], spoiler: { pl: true } } }); await homeReady(page);
  await openAthP(page, 'pl', '303748');
  const last = box(page, 'pals');
  await expect(last.locator('tbody tr')).toHaveCount(5);
  const shown = await last.locator('.par').count(); expect(shown).toBeLessThan(5); // les plus anciens restent visibles, comme dans l'avant-match
  await expect(last.getByRole('button', { name: 'Révéler les résultats' })).toBeVisible();
  await last.getByRole('button', { name: 'Révéler les résultats' }).click();
  await expect(box(page, 'pals').locator('.par')).toHaveCount(5);
});

test('les nombres et la fiche à la française, les distinctions traduites ou laissées telles quelles', async ({ page }) => {
  await boot(page); await homeReady(page);
  const r = await page.evaluate(() => ({ n: ['3,550', '52.9', '39,489', '12', '-'].map(paNum), d: paDraft('2014: Rd 2, Pk 41 (DEN)'), cm: paCm(`6' 11"`), kg: paKg('284 lbs'),
    dob: paDob('19/2/1995'), bt: paBt('Left/Right'), aw: ['Finals MVP', 'All-NBA 2nd Team', 'Conn Smythe Trophy', 'Some New Award'].map(paAw), rk: ['3rd', 'Tied-8th', ''].map(paRank) }));
  expect(r.n).toEqual(['3\u202f550', '52,9', '39\u202f489', '12', '-']);
  expect(r.d).toBe('2014, 2e tour, 41e choix (DEN)');
  expect(r.cm).toBe('211 cm'); expect(r.kg).toBe('129 kg'); expect(r.dob).toBe('19 février 1995');
  expect(r.bt).toBe('Frappe à gauche, lance à droite');
  expect(r.aw).toEqual(['MVP des finales', 'Équipe type de la NBA (2e)', 'Trophée Conn-Smythe', 'Some New Award']);
  expect(r.rk).toEqual(['3e', 'ex aequo, 8e', '']);
});

test('feuille de match NBA : chaque nom ouvre la page du joueur', async ({ page }) => {
  await boot(page); await homeReady(page); await openAthP(page, 'nba', '3112335');
  const tr = box(page, 'pals').locator('tr[data-act="match"]').first();
  await expect(tr).toBeVisible({ timeout: 10000 }); // le calendrier du club est chargé : le match s'ouvre
  await tr.click();
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
  // la feuille d'abord : sans elle, l'onglet Joueurs n'existe pas et renderMatch repasse sur le premier onglet
  await page.waitForFunction(() => { const g = findGame(UI.match); return g && D.summary[g.id] && D.summary[g.id].j; }, null, { timeout: 10000 });
  await page.evaluate(() => { UI.mtab = 'players'; renderMatch(); });
  const pn = page.locator('#match .pn[data-act="page-ath"][data-id="3112335"]');
  await expect(pn).toBeVisible({ timeout: 10000 });
  await pn.click();
  await expect.poll(() => page.evaluate(() => { const p = pgTop(); return p && p.kind + ':' + p.id; })).toBe('ath:3112335');
});

test('un joueur inconnu d’ESPN : la page le dit et propose de réessayer', async ({ page }) => {
  await boot(page); await homeReady(page);
  await page.evaluate(() => openAth('nba', '99999999', { name: 'Joueur inconnu' }));
  await expect(page.locator('#page .pgbody')).toContainText('Pas encore de données', { timeout: 15000 });
  await expect(page.locator('#page [data-act="pg-retry"]')).toBeVisible();
});
