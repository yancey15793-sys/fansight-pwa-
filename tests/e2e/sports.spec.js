import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Filtre des sports de l'accueil (validé le 21 décembre 2026, prototype) : une rangée dans l'en-tête fixe,
// qui filtre toute la page. Données figées du 17 décembre 2026 : NBA 3 matchs, NFL 1, NHL 8 ; le 18 : football, NBA et NHL.
const OTHERS = { onboarded: true, spo0: 1, fav: ['C:liv', 'C:nyk', 'L:pl', 'C:rma', 'L:ll', 'C:psg'] }; // aucune ligue US suivie
const pills = page => page.locator('#v-home .vfix .sports .spt');
const rowsSports = page => page.evaluate(() => [...document.querySelectorAll('#v-home .hmain [data-act="match"]')].map(b => findGame(b.dataset.id).sport));

test('rangée des sports : dans l\'en-tête fixe, avec le nombre de matchs du jour', async ({ page }) => {
  await boot(page); await homeReady(page);
  await expect(pills(page)).toHaveText([/^Tous\s*12$/, /^Basket\s*3$/, /^Foot US\s*1$/, /^Hockey\s*8$/]);
  await expect(page.locator('#v-home .spt.on')).toHaveAttribute('data-k', 'all');
  await expect(page.locator('#v-home .hmain [data-act="sport"]')).toHaveCount(0); // plus de pilules au milieu de la page
  // la lentille est sous la pilule choisie
  const l = await page.evaluate(() => { const on = document.querySelector('#v-home .spt.on'), ln = document.querySelector('#v-home .slens'); return [on.offsetLeft, on.offsetWidth, parseFloat(ln.style.left), parseFloat(ln.style.width)]; });
  expect([l[2], l[3]]).toEqual([l[0], l[1]]);
});

test('un sport choisi filtre toute la page : tes matchs, le reste, sans briefing ni affiche', async ({ page }) => {
  await boot(page); await homeReady(page);
  expect(new Set(await rowsSports(page)).size).toBeGreaterThan(1);
  await page.locator('#v-home .spt[data-k="hockey"]').click();
  await expect(page.locator('#v-home .spt.on')).toHaveAttribute('data-k', 'hockey');
  await expect(page.locator('#v-home .spt.on')).toHaveAttribute('aria-pressed', 'true');
  const sp = await rowsSports(page);
  expect(sp.length).toBe(8);
  expect(new Set(sp)).toEqual(new Set(['hockey']));
  await expect(page.locator('#v-home .brief')).toHaveCount(0);
  await expect(page.locator('#v-home .hmain .eyebrow', { hasText: 'À la une' })).toHaveCount(0);
  await expect(page.locator('#tm')).toBeVisible();
  // la lentille a suivi
  const l = await page.evaluate(() => { const on = document.querySelector('#v-home .spt.on'), ln = document.querySelector('#v-home .slens'); return [on.offsetLeft, parseFloat(ln.style.left)]; });
  expect(l[1]).toBe(l[0]);
  // retour à « Tous »
  await page.locator('#v-home .spt[data-k="all"]').click();
  expect((await rowsSports(page)).length).toBe(12);
});

test('« Tous » : « Tous les matchs » rangé par sport, avec un séparateur et le compte de chaque sport', async ({ page }) => {
  await boot(page, { store: OTHERS }); await homeReady(page);
  await expect(page.locator('#v-home .spsep')).toHaveText([/^Basket\s*3 matchs$/, /^Foot US\s*1 match$/, /^Hockey\s*8 matchs$/]);
});

test('un sport choisi : trois compétitions au plus ouvertes d\'office, et une compétition repliée le reste', async ({ page }) => {
  await boot(page, { store: OTHERS }); await homeReady(page);
  await expect(page.locator('#v-home .acc.open')).toHaveCount(0); // « Tous » : toutes repliées, comme avant
  await page.locator('#v-home .spt[data-k="basketball"]').click();
  // aucun suivi en basket ce jour-là : pas de trait d'ouverture, le sur-titre donne le jour
  await expect(page.locator('#v-home .acc')).toHaveCount(1);
  await expect(page.locator('#v-home .acc.open')).toHaveCount(1);
  await expect(page.locator('#ta')).toHaveText('Tous les matchs');
  const head = page.locator('#v-home .sechead', { has: page.locator('#ta') });
  await expect(head.locator('.eyebrow')).toHaveText('Aujourd’hui');
  expect(await head.evaluate(e => getComputedStyle(e).borderTopWidth)).toBe('0px');
  await page.locator('#v-home .acc [data-act="acc"]').click();
  await expect(page.locator('#v-home .acc.open')).toHaveCount(0);
  await page.evaluate(() => renderHome());
  await expect(page.locator('#v-home .acc.open')).toHaveCount(0);
});

test('le sport choisi reste d\'un jour à l\'autre ; sans match ce jour-là, un message et « Voir tous les sports »', async ({ page }) => {
  await boot(page); await homeReady(page);
  await page.locator('#v-home .spt[data-k="football"]').click();
  // points de la barre des jours : les jours (chargés) où ce sport joue
  await expect(page.locator('#v-home .days .has')).toHaveCount(1);
  await page.locator('#v-home [data-act="day"][data-o="1"]').click();
  await page.waitForFunction(() => D.days[ymd(dayOf(1))] && !D.loading[ymd(dayOf(1))]);
  await expect(page.locator('#v-home .spt.on')).toHaveAttribute('data-k', 'football');
  await expect(page.locator('#v-home .empty b')).toHaveText('Pas de match de foot US ce jour-là');
  await page.locator('#v-home .empty [data-act="sport"]').click();
  await expect(page.locator('#v-home .spt.on')).toHaveAttribute('data-k', 'all');
  await expect(page.locator('#v-home .spt[data-k="soccer"]')).toBeVisible(); // le 18, le football joue
});

test('toucher le sport déjà choisi ramène en haut ; la rangée se compacte avec l\'en-tête', async ({ page }) => {
  await boot(page); await homeReady(page);
  await page.locator('#v-home .spt[data-k="hockey"]').click();
  const h0 = await page.locator('#v-home .spt.on').evaluate(e => e.offsetHeight);
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(page.locator('body')).toHaveClass(/cmp/);
  await expect.poll(() => page.locator('#v-home .spt.on').evaluate(e => e.offsetHeight)).toBeLessThan(h0);
  await page.locator('#v-home .spt.on').click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

for (const w of [320, 390]) {
  test(`rangée des sports à ${w} px : la page ne déborde pas, le bord s'estompe quand la rangée continue`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page); await homeReady(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
    const r = await page.locator('#v-home .sports').evaluate(e => ({ over: e.scrollWidth > e.clientWidth + 4, fr: e.classList.contains('fr') }));
    expect(r.fr).toBe(r.over);
  });
}
