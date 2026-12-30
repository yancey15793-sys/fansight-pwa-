import { test, expect } from '../support/fixtures.js';
import { ruBoot, ruFollow } from '../support/rugby.js';
import { unfold } from '../support/match.js';

// Le rugby (n° 11 de la liste du 29 décembre 2026) : Top 14, Champions Cup, Tournoi des Six Nations et Coupe du monde 2027.
// Données figées : la saison relevée chez ESPN le 29 décembre 2026 (support/rugby.js), horloge à 14 h ce jour-là en Guadeloupe.
const comp = async (page, k) => { await page.evaluate(k => pickComp(k), k); await expect(page.locator('#v-home .skel')).toHaveCount(0, { timeout: 15000 }); };
const league = async (page, k, tab) => { await page.evaluate(k => openLeague(k), k); if (tab) await page.locator(`#page nav.tabs [data-act="pg-tab"][data-k="${tab}"]`).click(); await expect(page.locator('#page .skel')).toHaveCount(0, { timeout: 15000 }); };
const team = async (page, lk, id, name) => { await page.evaluate(([lk, id, name]) => openTeam(lk, id, { name }), [lk, id, name]); await expect(page.locator('#page .bubx .skel, #page .skel')).toHaveCount(0, { timeout: 15000 }); };
const match = async (page, lk, tm, id) => { await page.evaluate(async ([lk, tm, id]) => { await pgLoad({ kind: 'team', lk, id: tm, name: '' }); openMatch(id); }, [lk, tm, id]); await expect(page.locator('#match .skel')).toHaveCount(0, { timeout: 15000 }); };
const mtab = (page, k) => page.locator(`#match .mtabs [data-k="${k}"]`);
const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('Top 14 : l’accueil de la compétition, la prochaine journée et son match', async ({ page }) => {
  await ruBoot(page); await comp(page, 't14'); const v = page.locator('#v-home');
  await expect(v).toContainText('14e journée'); await expect(v).toContainText('La Rochelle'); await expect(v).toContainText('09:30'); await expect(v).toContainText('Canal+'); expect(await fits(page)).toBe(true);
});

test('Top 14 : le classement calculé par FanSight, ses zones, et chaque club une seule fois malgré les doublons d’ESPN', async ({ page }) => {
  await ruBoot(page); await league(page, 't14', 'table'); const rows = page.locator('#page .stand .r, #page table.stand tbody tr, #page [data-act="page-team"]');
  const st = await page.evaluate(() => { const g = D.stand.t14.groups[0]; return sortEntries(g.entries).map(e => [e.team.displayName, stv(e, ['points']), stv(e, ['gamesPlayed'])]); });
  expect(st.length).toBe(14); expect(new Set(st.map(x => x[0])).size).toBe(14); expect(st[0]).toEqual(['Section Paloise', '46', '13']); expect(st[1]).toEqual(['Stade Toulousain', '43', '13']); expect(st[13][0]).toBe('Castres Olympique');
  expect(await rows.count()).toBeGreaterThan(0); const p = page.locator('#page');
  for (const x of ['Demi-finale directe', 'Barrage', 'Match d’accession', 'Relégation', 'Calcul FanSight']) await expect(p).toContainText(x);
});

test('Champions Cup : les quatre poules ; Coupe du monde : les six poules du tirage', async ({ page }) => {
  await ruBoot(page); await league(page, 'erc', 'table'); const p = page.locator('#page'); await expect(p).toContainText('Poule 1'); await expect(p).toContainText('Poule 4');
  expect(await page.evaluate(() => D.stand.erc.groups.map(g => g.entries.length))).toEqual([6, 6, 6, 6]);
  await page.evaluate(() => pgBack()); await league(page, 'cmr', 'table'); await expect(p).toContainText('Poule A'); await expect(p).toContainText('Poule F'); expect(await page.evaluate(() => D.stand.cmr.groups.map(g => g.entries.length))).toEqual([4, 4, 4, 4, 4, 4]);
});

test('page de Toulouse : bilan, forme, toutes ses compétitions, une heure pas encore fixée', async ({ page }) => {
  await ruBoot(page); await team(page, 't14', '25922', 'Stade Toulousain'); const p = page.locator('#page');
  await expect(p).toContainText('2e'); await expect(p).toContainText('9-0-4'); await expect(p).toContainText('Bayonne');
  await page.locator('#page section[aria-labelledby="plb"] .srh', { hasText: 'Fiche du club' }).click(); await expect(p).toContainText('Stade Ernest-Wallon');
  await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="matchs"]').click(); await expect(p).toContainText('Janvier 2027'); await expect(p).toContainText('Champions Cup'); await expect(p).toContainText('À fixer'); await expect(p).toContainText('15 matchs joués');
});

test('page de la France : le Tournoi joué, la Coupe du monde à venir, pas de boîte de semaine sans match', async ({ page }) => {
  await ruBoot(page); await team(page, 'tsn', '9', 'France'); const p = page.locator('#page');
  await expect(p).toContainText('Tournoi des Six Nations'); await expect(p).toContainText('4-0-1'); await expect(p).toContainText('États-Unis'); await expect(p).toContainText('Fiche de la sélection'); await expect(page.locator('#page #wkb, #page .wkbx')).toHaveCount(0);
});

test('un match joué : écart au score, points, temps forts, forme de cinq matchs, les deux quinze, le classement', async ({ page }) => {
  await ruBoot(page); await match(page, 't14', '25922', '604451'); const m = page.locator('#match');
  await expect(m).toContainText('Écart au score'); await expect(m).toContainText('Plus gros écart : 25 points pour Toulouse.');
  await expect(m).toContainText('Julien Marchand'); await expect(m).toContainText('Essai, transformé par Thomas Ramos'); await unfold(page, 'La forme'); await expect(m).toContainText('Les cinq matchs joués avant celui-ci'); await expect(m).not.toContainText('n’apparaissent pas');
  await expect(m.locator('.mtabs button')).toHaveText(['Match', 'Compos', 'Classement']); // pas de statistiques d'ESPN en Top 14 : pas d'onglet vide
  await mtab(page, 'lineup').click(); await expect(m.locator('.lupt.ru .lup')).toHaveCount(30); await expect(m).toContainText('Dupont'); await expect(m).toContainText('Peato Mauvaka');
  await mtab(page, 'table').click(); await expect(m).toContainText('Section Paloise'); expect(await fits(page)).toBe(true);
});

test('Tournoi : un essai de pénalité absent d’ESPN est signalé, les statistiques et les meilleurs du match', async ({ page }) => {
  await ruBoot(page); await match(page, 'tsn', '9', '602516'); const m = page.locator('#match');
  await expect(m).toContainText('France : 7 points n’apparaissent pas dans les actions d’ESPN'); await expect(m).toContainText('Essais avec marqueur'); await expect(m).not.toContainText('Écart au score');
  await mtab(page, 'stats').click(); await expect(m).toContainText('Possession'); await expect(m).toContainText('88/90'); await expect(m).toContainText('Les meilleurs du match'); await expect(m).toContainText('Charles Ollivon');
});

test('avant-match : la journée, le diffuseur ; une heure pas fixée le dit au lieu d’une heure fausse', async ({ page }) => {
  await ruBoot(page); await match(page, 't14', '25922', '604452'); const m = page.locator('#match');
  await expect(m).toContainText('14e journée'); await expect(m).toContainText('Canal+'); await expect(m).toContainText('16:00');
  const id = await page.evaluate(() => Object.values(D.extra).find(g => g.lk === 't14' && g.tba && [g.home.id, g.away.id].includes('25922')).id);
  await page.evaluate(() => closeMatch()); await page.waitForTimeout(700); await match(page, 't14', '25922', id); await expect(m).toContainText('Clermont'); await expect(m).toContainText('· À FIXER'); await expect(m.locator('.amr', { hasText: 'Horaire' })).toContainText('Heure à fixer');
});

test('en direct (simulé) : le score, le multiplex et le fil ; en mode sans spoiler, rien ne s’affiche', async ({ page }) => {
  // le dimanche 27 décembre : Toulouse–Toulon à la 54e, Racing 92–Stade Français à la 40e
  const live = (e, n, h, a, clk, per) => { const c = e.competitions[0]; Object.assign(e.status, { period: per, displayClock: clk, type: { name: per > 1 ? 'STATUS_SECOND_HALF' : 'STATUS_FIRST_HALF', state: 'in', completed: false } }); c.details = c.details.slice(0, n); c.competitors[0].score = h; c.competitors[1].score = a; c.competitors.forEach(x => { x.winner = false; }); return e; };
  const r92 = { id: '' }; await ruBoot(page, { fav: ['L:t14'] }, { at: '2026-12-27T21:20:00Z', edit: e => { if (e.id === '604451') return live(e, 8, '17', '3', "54'", 2); const t = e.competitions[0].competitors.map(x => x.team.id).join(); if (t === '99855,25921' && e.date.startsWith('2026-12-2')) { r92.id = e.id; return live(e, 0, '0', '0', "3'", 1); } } });
  await ruFollow(page, [['t14', '25922']]); const v = page.locator('#v-home'); await expect(v).toContainText('17'); await expect(v).toContainText('54'); expect(r92.id).not.toBe('');
  await page.evaluate(() => mpOpen()); const p = page.locator('#page'); await expect(p.locator('.mpt')).toHaveCount(2); await expect(p).toContainText('Essai de J. Marchand, transformé'); await expect(p).toContainText('Toulouse 17–3 Toulon'); await expect(p).toContainText('Pas encore de point'); await expect(p).toContainText('Pénalité de T. Albornoz');
  await page.evaluate(() => { S.spoiler[S.clubs.find(k => TEAMS[k].espn === '25922')] = true; renderPage(); }); await expect(p).toContainText('Score masqué'); await expect(p).not.toContainText('Marchand'); await expect(p).not.toContainText('17–3');
});

test('alertes et calendrier : une équipe de rugby part avec ses deux compétitions', async ({ page }) => {
  await ruBoot(page); await ruFollow(page, [['t14', '25922'], ['tsn', '9']]);
  const x = await page.evaluate(() => { S.spoiler[S.clubs[0]] = true; const p = alPayload(); return { t: p.t.map(y => [y.sp, y.lg, y.id, y.c]), spo: p.spo.t, cal: calItems().map(y => y.code) }; });
  expect(x).toEqual({ t: [['rugby', '270559', '25922', ['271937']], ['rugby', '180659', '9', ['164205']]], spo: ['rugby:25922'], cal: ['rn9', 'rc25922'] });
});

test('premiers pas : l’onglet Rugby, les clubs et les sélections', async ({ page }) => {
  await ruBoot(page); await page.evaluate(() => obOpen(true)); const o = page.locator('#onb'); await o.locator('[data-act="ob-tab"][data-k="rugby"]').first().click();
  for (const x of ['Top 14', 'Champions Cup', 'Tournoi des Six Nations', 'Coupe du monde de rugby', 'Stade Rochelais', 'Aviron Bayonnais', 'France (rugby)']) await expect(o).toContainText(x);
  await o.locator('.ob-row', { hasText: 'Stade Rochelais' }).first().click(); expect(await page.evaluate(() => OB.sel.some(id => /^C:xru119318$/.test(id)))).toBe(true);
});

test('l’image à partager : les marqueurs d’essais sous le score', async ({ page }) => {
  await ruBoot(page); await match(page, 't14', '25922', '604451'); await page.waitForFunction(() => (D.summary['604451'] || {}).j); // le résumé arrive après l'en-tête
  const r = await page.evaluate(async () => { const g = findGame('604451'), G = shGoals(g, D.summary['604451'].j); const b = await shDraw(g); return { h: G.h.map(x => x.who), a: G.a.length, size: b.size, type: b.type }; });
  expect(r.h).toEqual(['Celian Pouzelgues', 'Julien Marchand']); expect(r.a).toBe(0); expect(r.type).toBe('image/png'); expect(r.size).toBeGreaterThan(10000);
});

test('ESPN en panne : la page le dit, sans chiffre inventé', async ({ page }) => {
  await ruBoot(page, {}, { fail: () => true }); await page.evaluate(() => openLeague('t14')); await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="table"]').click();
  await expect(page.locator('#page')).toContainText('Réessayer', { timeout: 15000 }); await expect(page.locator('#page')).not.toContainText('Section Paloise');
});

test('aucune demande vers ce qu’ESPN refuse (calendrier d’équipe, plage de dates), un mois lu une fois, rien de relu à l’ouverture suivante', async ({ page }) => {
  const seen = await ruBoot(page); await league(page, 't14', 'table'); await team(page, 't14', '25922', 'Stade Toulousain');
  expect(seen.filter(u => /schedule|dates=\d+-\d+/.test(u))).toEqual([]); const mo = seen.filter(u => /270559\/scoreboard\?dates=\d{6}&/.test(u)); expect(mo.length).toBe(new Set(mo).size); expect(mo.length).toBe(10);
  await page.waitForTimeout(1500); seen.length = 0; await page.reload(); await page.waitForTimeout(2500); await league(page, 't14', 'table'); await expect(page.locator('#page')).toContainText('Section Paloise');
  expect(seen.filter(u => /270559\/scoreboard\?dates=2026(09|10|11)/.test(u))).toEqual([]);
});

for (const w of [320, 820]) test(`à ${w} px : aucun débordement sur les pages du rugby`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 900 }); await ruBoot(page); await comp(page, 't14'); expect(await fits(page)).toBe(true); await league(page, 'erc', 'table'); expect(await fits(page)).toBe(true); await page.evaluate(() => pgBack());
  await match(page, 'tsn', '9', '602516'); for (const k of ['res', 'stats', 'lineup', 'table']) { await mtab(page, k).click(); expect(await fits(page), k).toBe(true); }
});
