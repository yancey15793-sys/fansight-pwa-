import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// La page Matchs, rangée (audit du 29 décembre 2026, prototype validé le 30, « Oui, intègre-la à FanSight ») : fonctions `gm…`, `mrow`.
// Tes favoris (ou le prochain match de tes clubs), tes compétitions en entier, les autres en une ligne chacune, dépliée sur place.
// Données figées, jeudi 17 décembre 2026 au soir. Hier : NBA 13 et NHL 4 finis, Knicks–Pelicans. Aujourd'hui : NBA 3, NHL 8, NFL 1, aucun club suivi.
// Demain : NBA 12, NHL 8, Serie A 2, Bundesliga 1.
const V = '#v-games';
const start = async (page, fav, d = 0, x = {}) => { await boot(page, { store: { onboarded: true, spo0: 1, fav, ...x } }); await homeReady(page); await jour(page, d); };
const jour = async (page, d) => { await page.evaluate(async d => { go('games'); changeDay(d); await loadDay(ymd(dayOf(d))); renderGames(); }, d); await expect(page.locator(`${V} .gmain`)).toBeVisible(); };
const line = (page, k) => page.locator(`${V} [data-act="gm-o"][data-k="${k}"]`);
const lines = page => page.locator(`${V} [data-act="gm-o"]`).evaluateAll(l => l.map(b => [b.dataset.k, b.querySelector('small').textContent, b.getAttribute('aria-expanded')].join(' | ')));
const heads = page => page.locator(`${V} .eyebrow`).allTextContents();
const row = (page, id) => page.locator(`${V} .mrow[data-id="${id}"]`).first();
const txt = async l => (await l.innerText()).replace(/\s+/g, ' ').trim();

test('l’ordre : tes favoris, tes compétitions en entier, les autres en une ligne chacune', async ({ page }) => {
  await start(page, ['C:nyk', 'L:nba'], -1);
  expect(await heads(page)).toEqual(['mercredi 16 décembre', 'Tes compétitions', 'Les autres compétitions']);
  await expect(page.locator(`${V} .sechead .count`)).toHaveText('1 match');
  await expect(page.locator(`${V} section[aria-labelledby="gl-nba"] .mrow`)).toHaveCount(13);
  expect(await lines(page)).toEqual(['nhl | 4 matchs terminés | false']);
  await jour(page, 1);
  expect(await lines(page)).toEqual(['sa | 2 matchs, dès 13:30 | false', 'bl | 1 match, à 15:30 | false', 'nhl | 8 matchs, dès 14:00 | false']);
  await expect(page.locator(`${V} .gmrs .mrow`)).toHaveCount(0);
});

test('une ligne se déplie sur place : rien ne bouge, le focus reste, l’ouverture tient d’un jour à l’autre, puis la page de la compétition', async ({ page }) => {
  await start(page, ['C:nyk', 'L:nba'], -1);
  const b = line(page, 'nhl'); await b.scrollIntoViewIfNeeded(); const y = await b.evaluate(e => Math.round(e.getBoundingClientRect().top));
  await b.focus(); await page.keyboard.press('Enter');
  await expect(b).toHaveAttribute('aria-expanded', 'true'); await expect(page.locator(`${V} .gmr.on .mrow`)).toHaveCount(4);
  expect(await b.evaluate(e => [document.activeElement === e, Math.round(e.getBoundingClientRect().top)])).toEqual([true, y]);
  await jour(page, 0); await expect(line(page, 'nhl')).toHaveAttribute('aria-expanded', 'true'); await expect(page.locator(`${V} .gmr.on .mrow`)).toHaveCount(8);
  await expect(line(page, 'nfl')).toHaveAttribute('aria-expanded', 'false');
  const l = page.locator(`${V} .gmlk[data-k="nhl"]`); await expect(l).toHaveText('Voir la page NHL'); await l.click();
  await expect(page.locator('#page')).toHaveClass(/\bon\b/); await expect(page.locator('#page')).toContainText('NHL');
  await page.evaluate(() => { while (PG.stack.length) pgBack(); }); await line(page, 'nhl').click(); await expect(page.locator(`${V} .gmrs .mrow`)).toHaveCount(0);
});

test('en direct : la ligne repliée le dit, le match aussi, une seule fois', async ({ page }) => {
  await start(page, ['C:nyk', 'L:nba'], 0);
  const id = await page.evaluate(() => { const g = D.days[ymd(dayOf(0))].games.filter(g => g.lk === 'nhl')[0]; Object.assign(g, { state: 'in', stName: 'STATUS_IN_PROGRESS', period: 2, clock: '4:12' }); g.home.score = '3'; g.away.score = '1'; renderGames(); return g.id; });
  await expect(line(page, 'nhl').locator('small')).toHaveText('1 en direct · 8 matchs'); await expect(line(page, 'nhl').locator('.dot')).toHaveCount(1);
  await line(page, 'nhl').click(); const r = row(page, id);
  await expect(page.locator(`${V} .gmr.on .mrow`).first()).toHaveAttribute('data-id', id); // le direct d'abord
  await expect(r.locator('.st b.lv')).toContainText('2e pér.'); await expect(r.locator('.st .sr')).toHaveText('En direct, '); await expect(r).not.toContainText('EN DIRECT');
  // gardé pour plus tard : il dit qu'il est en direct, sans le score
  await page.evaluate(id => { const g = findGame(id); S.later[id] = { d: g.date, at: now(), lk: g.lk, h: rgSide(g.home), a: rgSide(g.away) }; renderGames(); }, id);
  expect(await txt(r.locator('.st'))).toBe('En Direct Score masqué'); await expect(r.locator('.sc')).toHaveCount(0); await expect(r.locator('[data-act="reveal"]')).toHaveCount(0);
});

test('un jour sans match de tes clubs : le prochain, qui s’ouvre d’un toucher', async ({ page }) => {
  await start(page, FAVS, 0);
  const n = page.locator(`${V} .gmnx`); await expect(n.locator('b')).toHaveText('Knicks – Wizards', { timeout: 15000 });
  await expect(page.locator(`${V} .sechead .count`)).toHaveText('Aucun match');
  await expect(n.locator('small')).toHaveText(['Leur prochain match', 'Demain, 20:00 · NBA']); await expect(page.locator(`${V} .gnone`)).toHaveCount(0);
  await n.click(); await expect(page.locator('#match')).toBeVisible(); await expect(page.locator('#match')).toContainText('Wizards');
});

test('le prochain match : un autre jour en toutes lettres ; sans calendrier, la phrase d’avant', async ({ page }) => {
  await start(page, ['C:liv', 'L:nba'], 0);
  const n = page.locator(`${V} .gmnx`); await expect(n.locator('small').last()).toHaveText('Samedi 19 décembre, 13:30 · Premier League', { timeout: 15000 }); await expect(n.locator('b')).toHaveText('Liverpool – Spurs');
  await page.evaluate(() => { S.clubs.forEach(k => { if (D.nx[k]) D.nx[k].gs = []; }); Object.values(D.days).forEach(d => { d.games = d.games.filter(g => !isMine(g)); }); renderGames(); });
  await expect(n).toHaveCount(0); await expect(page.locator(`${V} .gnone`)).toHaveText('Aucun match de tes clubs ce jour-là.');
  // un jour sans aucun match dit aussi le prochain
  await page.evaluate(() => { D.nx.liv.at = 0; D.days[ymd(dayOf(0))].games = []; renderGames(); });
  await expect(page.locator(`${V} .empty`)).toContainText('Aucun match ce jour-là'); await expect(n.locator('b')).toHaveText('Liverpool – Spurs', { timeout: 15000 });
});

test('sans aucun suivi : la première compétition s’ouvre seule, et reste fermée si on la ferme', async ({ page }) => {
  await start(page, [], -1);
  expect(await heads(page)).toEqual(['mercredi 16 décembre', 'Toutes les compétitions']); await expect(page.locator(`${V} .gnone`)).toHaveText('Tu ne suis encore aucun club ni aucune ligue.');
  expect(await lines(page)).toEqual(['nba | 13 matchs terminés | true', 'nhl | 4 matchs terminés | false']); await expect(page.locator(`${V} .gmrs .mrow`)).toHaveCount(13);
  await line(page, 'nba').click(); await expect(page.locator(`${V} .gmrs .mrow`)).toHaveCount(0);
  await jour(page, 0); await jour(page, -1); await expect(line(page, 'nba')).toHaveAttribute('aria-expanded', 'false');
});

test('chaque chose une fois : le bilan au bout du nom, le stade sous l’heure, le diffuseur français en tête de la compétition', async ({ page }) => {
  await start(page, ['C:nyk', 'L:nba', 'L:sa'], 1);
  const v = page.locator(V); await expect(v).not.toContainText('Bilans'); await expect(v).not.toContainText('Meilleurs marqueurs');
  await expect(page.locator(`${V} section[aria-labelledby="gl-nba"] .gbh small`)).toHaveText('12 matchs · beIN Sports et NBA League Pass');
  const nba = page.locator(`${V} section[aria-labelledby="gl-nba"] .mrow`, { hasText: 'Wizards' }); expect(await txt(nba)).toBe('Knicks 15-12 Wizards 9-18 20:00 Capital One Arena');
  // dans « Tes favoris », la ligne porte sa compétition et son diffuseur
  expect(await txt(page.locator(`${V} .tmlist .mrow`))).toBe('NBA · beIN Sports et NBA League Pass Knicks 15-12 Wizards 9-18 20:00 Capital One Arena');
  // aucun diffuseur français connu : la chaîne d'ESPN reste, sous l'heure
  const sa = page.locator(`${V} section[aria-labelledby="gl-sa"]`); await expect(sa.locator('.gbh small')).toHaveText('2 matchs'); await expect(sa.locator('.mrow .st').first()).toContainText('Paramount+'); await expect(sa.locator('.mrow .st').first()).toContainText('Stadio Benito Stirpe');
  // un match fini : les deux meilleurs marqueurs, sans intitulé ni date
  await jour(page, -1); expect(await txt(page.locator(`${V} .tmlist .mrow`))).toBe('NBA Knicks 114 Pelicans 113 Final Z. Williamson 28 pts · J. Brunson 25 pts');
});

test('les raccourcis : une seule rangée dès qu’il y en a deux, sinon la grande ligne', async ({ page }) => {
  await start(page, FAVS, 0); const b = page.locator(`${V} .mpbt`);
  await expect(b).toHaveCount(1); await expect(page.locator(`${V} .gmgo`)).toHaveCount(0); await expect(b.locator('small')).toHaveText('12 matchs de tes suivis, de 20:00 à 22:00');
  await page.evaluate(() => { D.days[ymd(dayOf(0))].games.filter(g => g.lk === 'nhl').slice(0, 5).forEach((g, i) => { const lv = i < 2; Object.assign(g, lv ? { state: 'in', stName: 'STATUS_IN_PROGRESS', period: 2, clock: '4:12' } : { state: 'post', stName: 'STATUS_FINAL' }); g.home.score = '3'; g.away.score = '1'; }); renderGames(); });
  await expect(page.locator(`${V} .gmgo .mpbt b`)).toHaveText(['Multiplex', 'La grille de ta soirée', 'Quel match regarder ?']);
  await expect(page.locator(`${V} .gmgo .mpbt small`)).toHaveText(['2 en direct', /^\d+ matchs, dès \d\d:\d\d$/, '3 matchs, sans le score']);
  expect(await b.evaluateAll(l => new Set(l.map(e => Math.round(e.getBoundingClientRect().top))).size)).toBe(1);
  await b.nth(0).click(); await expect(page.locator('#page .mphd h1')).toHaveText('Multiplex'); // ses tuiles : multiplex.spec.js
});

test('sans spoiler : ni score ni marqueur, dans une boîte comme dans une ligne dépliée ; « Révéler » rend le match', async ({ page }) => {
  await start(page, ['C:nyk', 'L:nba'], -1, { spoiler: { nba: true, nhl: true } }); await line(page, 'nhl').click();
  await expect(page.locator(`${V} .mrow`)).toHaveCount(18); await expect(page.locator(`${V} .mrow .sc`)).toHaveCount(0); await expect(page.locator(`${V} .enj`)).toHaveCount(0);
  await expect(page.locator(`${V} .mrow .meta .lk`).first()).toHaveText('SANS SPOILER');
  const r = page.locator(`${V} .gmr.on .mrow`).first(); await r.locator('[data-act="reveal"]').click(); await expect(r.locator('.sc')).toHaveCount(2); await expect(page.locator(`${V} .gmr.on .mrow .sc`)).toHaveCount(2);
});

test('la F1, le tennis et l’UFC non suivis tiennent aussi en une ligne ; seuls ce jour-là, le premier s’ouvre', async ({ page }) => {
  await start(page, ['C:nyk', 'L:nba'], 0);
  const d = await page.evaluate(async () => { mmLoad(); for (let i = 0; i < 80 && !MM.ok; i++) await new Promise(r => setTimeout(r, 100)); const ev = mmEvs().find(e => e.bs.length > 8), o = Math.round((new Date(ev.date).setHours(12, 0, 0, 0) - dayOf(0)) / 864e5); D.days[ymd(dayOf(o))] = { games: [], at: now() }; UI.day = o; renderGames(); return [o, ev.t, ev.bs.length]; });
  await expect(line(page, 'ufc').locator('small')).toHaveText(`${d[1]} · ${d[2]} combats`); await expect(line(page, 'ufc')).toHaveAttribute('aria-expanded', 'true'); await expect(page.locator(`${V} .gmr.on .mmb`)).toHaveCount(8);
  // avec un match à toi, elle reste repliée
  await page.evaluate(o => { D.days[ymd(dayOf(o))].games = D.days[ymd(dayOf(-1))].games.slice(); renderGames(); }, d[0]); await expect(line(page, 'ufc')).toHaveAttribute('aria-expanded', 'false');
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : rien ne déborde, aucun nom coupé, 44 px au moins à toucher`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 }); await start(page, FAVS, 0, { theme });
  await page.evaluate(() => { D.days[ymd(dayOf(0))].games.filter(g => g.lk === 'nhl').slice(0, 5).forEach((g, i) => { Object.assign(g, i < 2 ? { state: 'in', stName: 'STATUS_IN_PROGRESS', period: 2, clock: '4:12' } : { state: 'post', stName: 'STATUS_FINAL' }); g.home.score = '3'; g.away.score = '1'; }); renderGames(); });
  await expect(page.locator(`${V} .gmgo.n3`)).toBeVisible(); await expect(page.locator(`${V} .gmnx b`)).toBeVisible({ timeout: 15000 });
  for (const d of [0, 1, -1]) { if (d) await jour(page, d); await page.evaluate(() => document.querySelectorAll('#v-games [data-act="gm-o"][aria-expanded="false"]').forEach(e => e.click()));
    expect(await page.evaluate(() => { const o = []; if (document.documentElement.scrollWidth > innerWidth) o.push('page ' + document.documentElement.scrollWidth);
      document.querySelectorAll('#v-games .gmain button').forEach(e => { const r = e.getBoundingClientRect(); if (r.height < 44) o.push('petit ' + e.innerText.slice(0, 30)); if (r.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 1) o.push('déborde ' + e.innerText.slice(0, 30)); });
      document.querySelectorAll('#v-games .gmain b, #v-games .gmain small, #v-games .gmain .nm').forEach(e => { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') o.push('coupé ' + e.textContent.slice(0, 30)); }); return o; }), `jour ${d}`).toEqual([]); }
});

test.describe('iPad', () => {
  test.use({ viewport: { width: 1180, height: 820 } });
  test('chaque boîte prend toute la largeur, ses matchs sur deux colonnes ; la dernière rangée sans filet', async ({ page }) => {
    await start(page, FAVS, 1); await line(page, 'sa').click();
    const r = await page.evaluate(() => { const W = document.querySelector('#v-games .gmain').getBoundingClientRect(); const X = s => [...new Set([...document.querySelectorAll(s)].map(e => Math.round(e.getBoundingClientRect().left)))].length; const l = [...document.querySelectorAll('#v-games section[aria-labelledby="gl-nba"] .mrow')], w = e => parseFloat(getComputedStyle(e).borderBottomWidth);
      return { boites: X('#v-games .gbx'), larges: [...document.querySelectorAll('#v-games .gbx')].every(e => e.getBoundingClientRect().width > W.width - 80), nba: X('#v-games section[aria-labelledby="gl-nba"] .mrow'), sa: X('#v-games .gmr.on .mrow'), filets: [w(l[9]) > 0, w(l[10]), w(l[11])], over: document.documentElement.scrollWidth - innerWidth }; });
    expect(r).toEqual({ boites: 1, larges: true, nba: 2, sa: 2, filets: [true, 0, 0], over: 0 });
  });
});
