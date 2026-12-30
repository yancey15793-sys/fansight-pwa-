import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Depuis le 21 décembre 2026 (demande n° 25) : l'onglet Matchs remplace Découvrir. « Tes favoris » (les matchs
// des clubs suivis), puis « Tes compétitions » (une boîte par ligue suivie, dans l'ordre des favoris),
// puis les autres, en une ligne chacune depuis le 30 décembre 2026 (C97, `matchs-range.spec.js`), ouvertes ici d'un toucher.
// Les matchs des favoris restent aussi dans la boîte de leur ligue.
test('onglet Matchs : favoris, puis une boîte par compétition, les favoris aussi dans leur ligue', async ({ page }) => {
  const fav = ['C:nyk', 'L:nba', 'L:pl', 'L:ll'];
  await boot(page, { store: { onboarded: true, fav, spo0: 1 } });
  await homeReady(page);
  await page.locator('#nav [data-v="games"]').click();
  await expect(page.locator('#v-games')).toBeVisible();
  const r = await page.evaluate(async () => {
    UI.day = -1; await loadDay(ymd(dayOf(-1))); renderGames();
    document.querySelectorAll('#v-games [data-act="gm-o"][aria-expanded="false"]').forEach(b => b.click());
    const games = D.days[ymd(dayOf(-1))].games;
    const ids = sel => [...document.querySelectorAll(sel)].map(e => e.dataset.id);
    const boxes = [...document.querySelectorAll('#v-games .gbx:not(.gmrs), #v-games .gmr')].map(b => ({ k: b.querySelector('.gbh').dataset.k, ids: [...b.querySelectorAll('[data-act="match"]')].map(e => e.dataset.id) }));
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
  expect(r.secs).toEqual(['Tes compétitions', 'Les autres compétitions']);
  // le titre d'une boîte ouvre la ligue
  await page.locator('#v-games section[aria-labelledby="gl-nba"] .gbh').click();
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page')).toContainText('NBA');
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
