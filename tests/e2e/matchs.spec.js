import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Depuis le 21 décembre 2026 (demande n° 25) : l'onglet Matchs remplace Découvrir. « Tes favoris » (les matchs
// des clubs suivis), puis « Tes compétitions » (une boîte par ligue suivie, dans l'ordre des favoris),
// puis « Toutes les compétitions ». Les matchs des favoris restent aussi dans la boîte de leur ligue.
test('onglet Matchs : favoris, puis une boîte par compétition, les favoris aussi dans leur ligue', async ({ page }) => {
  const fav = ['C:nyk', 'L:nba', 'L:pl', 'L:ll'];
  await boot(page, { store: { onboarded: true, fav, spo0: 1 } });
  await homeReady(page);
  await page.locator('#nav [data-v="games"]').click();
  await expect(page.locator('#v-games')).toBeVisible();
  const r = await page.evaluate(async () => {
    UI.day = -1; await loadDay(ymd(dayOf(-1))); renderGames();
    const games = D.days[ymd(dayOf(-1))].games;
    const ids = sel => [...document.querySelectorAll(sel)].map(e => e.dataset.id);
    const boxes = [...document.querySelectorAll('#v-games .gbx')].map(b => ({ k: b.querySelector('.gbh').dataset.k, ids: [...b.querySelectorAll('[data-act="match"]')].map(e => e.dataset.id) }));
    const secs = [...document.querySelectorAll('#v-games .gsec')].map(s => s.textContent.trim());
    return { total: games.length, mine: games.filter(isMine).map(g => g.id), favs: ids('#v-games section[aria-labelledby="gf"] [data-act="match"]'), boxes, secs,
      leagues: [...new Set(games.map(g => g.lk))] };
  });
  expect(r.leagues, 'données figées : la NBA et une ligue non suivie jouent ce jour-là').toEqual(expect.arrayContaining(['nba', 'nhl']));
  expect(r.favs.length).toBeGreaterThan(0);
  expect(r.favs.sort()).toEqual(r.mine.sort());
  const all = r.boxes.flatMap(b => b.ids);
  expect(all.length, 'chaque match du jour est dans la boîte de sa compétition').toBe(r.total);
  r.favs.forEach(id => expect(r.boxes.find(b => b.k === 'nba').ids, 'le match des Knicks est aussi dans la boîte NBA').toContain(id));
  const keys = r.boxes.map(b => b.k), mineK = keys.filter(k => ['nba', 'pl', 'll'].includes(k));
  expect(keys.slice(0, mineK.length), 'les compétitions suivies d\'abord, dans l\'ordre des favoris').toEqual(['nba', 'pl', 'll'].filter(k => mineK.includes(k)));
  expect(keys).toContain('nhl');
  expect(r.secs).toEqual(['Tes compétitions', 'Toutes les compétitions']);
  // le titre d'une boîte ouvre la ligue
  await page.locator('#v-games .gbh[data-k="nhl"]').click();
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page')).toContainText('NHL');
});

test('onglet Matchs : la barre des jours change le jour affiché', async ({ page }) => {
  await boot(page);
  await homeReady(page);
  await page.locator('#nav [data-v="games"]').click();
  await expect(page.locator('#v-games .gbx').first()).toBeVisible();
  const before = await page.locator('#v-games section[aria-labelledby="gf"] .eyebrow').textContent();
  await page.locator('#v-games .days [data-act="day"]').first().click();
  await expect(page.locator('#v-games section[aria-labelledby="gf"] .eyebrow, #v-games .empty')).not.toHaveText(before, { timeout: 10000 });
  expect(await page.evaluate(() => UI.view)).toBe('games');
});

test('la barre des jours n’est que dans l’onglet Matchs ; l’accueil montre toujours aujourd’hui, son calendrier ouvre Matchs au jour choisi', async ({ page }) => {
  await boot(page);
  await homeReady(page);
  await expect(page.locator('#v-home .days')).toHaveCount(0);
  await expect(page.locator('#v-home .ptday .bxh h2')).toHaveText('Aujourd’hui');
  // un jour choisi dans l'onglet Matchs ne change pas l'accueil
  await page.locator('#nav [data-v="games"]').click();
  await expect(page.locator('#v-games .days [data-act="day"]')).toHaveCount(7);
  await page.locator('#v-games .days [data-act="day"]').first().click();
  await page.locator('#nav [data-v="home"]').click();
  await expect(page.locator('#v-home .ptday .bxh h2')).toHaveText('Aujourd’hui');
  await expect(page.locator('#v-home .days')).toHaveCount(0);
  // le calendrier de l'accueil : un jour choisi ouvre l'onglet Matchs sur ce jour
  const d = await page.evaluate(() => { const x = dayOf(-1); return { iso: x.toISOString().slice(0, 10), o: -1 }; });
  await page.evaluate(v => { const p = $('#datepick'); p.value = v; p.dispatchEvent(new Event('change')); }, d.iso);
  await expect.poll(() => page.evaluate(() => [UI.view, UI.day])).toEqual(['games', -1]);
  await expect(page.locator('#v-games .days .on')).toHaveCount(1);
});

// Validé par Yancey le 2 janvier 2027 : le statut choisit le groupe, l'heure du coup d'envoi range dans le groupe.
test('l’ordre au fil de la journée : direct, à venir, terminés, reportés ; les matchs changent de place tout seuls, la page ne bouge pas', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: ['C:nyk', 'C:bos', 'L:nba', 'L:nhl'], spo0: 1 } }); await homeReady(page);
  await page.locator('#nav [data-v="games"]').click(); await expect(page.locator('#v-games .gbx').first()).toBeVisible();
  // cinq matchs de NBA à heures fixes : les Knicks (premier club suivi) à 15 h, les Celtics à 12 h, et trois autres
  await page.evaluate(() => {
    const d = D.days[TODAY()], m = structuredClone(d.games.find(g => g.lk === 'nba')), h = n => +dayOf(0).setHours(n, 0, 0, 0);
    const mk = (id, n, hid, aid) => Object.assign(structuredClone(m), { id, date: h(n), state: 'pre', stName: 'STATUS_SCHEDULED', home: { ...m.home, id: hid, score: '0' }, away: { ...m.away, id: aid, score: '0' } });
    window.T = { C: mk('zC', 18, '5', '6'), A: mk('zA', 12, String(TEAMS.bos.espn), '4'), D: mk('zD', 21, '7', '8'), B: mk('zB', 15, String(TEAMS.nyk.espn), '9'), R: mk('zR', 9, '10', '11') };
    d.games = d.games.filter(g => g.lk !== 'nba').concat(Object.values(T)); window.loadDay = async () => { };
    window.etat = o => { for (const k in o) { T[k].state = { live: 'in', fin: 'post', rep: 'post' }[o[k]]; T[k].stName = { live: 'STATUS_IN_PROGRESS', fin: 'STATUS_FINAL', rep: 'STATUS_POSTPONED' }[o[k]]; } renderGames(); };
    renderGames();
  });
  const ids = sel => page.$$eval(`#v-games ${sel} .mrow`, a => a.map(e => e.dataset.id.slice(1)).join(''));
  const nba = () => ids('section[aria-labelledby="gl-nba"]'), fav = () => ids('section[aria-labelledby="gf"]');
  const boxes = () => page.$$eval('#v-games .gbh', a => a.map(e => e.dataset.k).join());
  await page.addStyleTag({ content: '*{overflow-anchor:none!important}' }); // comme Safari, qui ne compense pas lui-même
  const order = await boxes();
  expect(await nba()).toBe('RABCD'); expect(await fav()).toBe('AB'); // le matin : l'heure seule, même si les Knicks sont le premier club suivi
  await page.evaluate(() => { scrollTo(0, 500); }); await page.waitForTimeout(300); expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  // ce qu'on a sous les yeux : la première ligne sous l'en-tête, à sa place à l'écran après chaque changement
  const at = () => page.evaluate(() => { const top = Math.max(...[...document.querySelectorAll('#v-games .vfix, #v-games .days')].map(e => e.getBoundingClientRect().bottom)); const L = [...document.querySelectorAll('#v-games .mrow, #v-games .gbh')]; const i = window.lu ?? (window.lu = L.findIndex(e => e.getBoundingClientRect().bottom > top + 6)); return Math.round(L[i].getBoundingClientRect().top); });
  const y = await at();
  await page.evaluate(() => etat({ R: 'rep', A: 'live' })); expect(await nba()).toBe('ABCDR'); expect(Math.abs(await at() - y)).toBeLessThanOrEqual(1);
  await page.evaluate(() => etat({ A: 'fin', B: 'live' })); expect(await nba()).toBe('BCDAR'); expect(await fav()).toBe('BA');
  await page.evaluate(() => etat({ B: 'fin', C: 'live' })); expect(await nba()).toBe('CDABR'); expect(Math.abs(await at() - y)).toBeLessThanOrEqual(1); // l'exemple de Yancey
  await page.evaluate(() => etat({ C: 'live', D: 'live' })); expect(await nba()).toBe('CDABR'); // deux directs : le plus tôt d'abord
  await page.evaluate(() => etat({ C: 'fin', D: 'fin' })); expect(await nba()).toBe('ABCDR'); expect(await fav()).toBe('AB');
  // à la même heure, l'ordre des clubs suivis départage
  await page.evaluate(() => { T.A.date = T.B.date; renderGames(); }); expect(await fav()).toBe('BA');
  expect(await boxes()).toBe(order); // les compétitions gardent leur place
  expect(Math.abs(await at() - y)).toBeLessThanOrEqual(1);
});

test('l’accueil suit le même ordre ; quand la place manque, les derniers résultats restent', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: ['L:nba'], spo0: 1 } }); await homeReady(page);
  const r = await page.evaluate(() => { const d = D.days[TODAY()], m = d.games.find(g => g.lk === 'nba');
    const mk = (i, st) => Object.assign(structuredClone(m), { id: 'z' + i, date: +dayOf(0).setHours(8 + i, 0, 0, 0), state: st, stName: st === 'in' ? 'STATUS_IN_PROGRESS' : st === 'post' ? 'STATUS_FINAL' : 'STATUS_SCHEDULED', home: { ...m.home, id: String(50 + i), score: '90' }, away: { ...m.away, id: String(70 + i), score: '80' } });
    d.games = [3, 1, 7, 2, 5, 4, 6, 8, 9].map(i => mk(i, i === 7 ? 'in' : i > 7 ? 'pre' : 'post')); renderHome();
    return [...document.querySelectorAll('#v-home .ptday .mln')].map(e => e.dataset.id.slice(1)).join(''); });
  expect(r).toBe('7893456'); await expect(page.locator('#v-home .ptday .hfmore')).toContainText('2 autres matchs dans tes ligues');
});
