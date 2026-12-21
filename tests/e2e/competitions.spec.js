import { test, expect, boot, homeReady, STORE } from '../support/fixtures.js';

// Accueil par compétition (validé le 21 décembre 2026, prototype) : un sélecteur dans l'en-tête fixe
// (« Pour toi », puis les ligues suivies), et une page d'accueil propre à chaque compétition.
// Données figées du 17 décembre 2026.
const FAV = ['C:liv', 'L:pl', 'C:nyk', 'L:nba', 'L:l1'];
const store = (x = {}) => ({ onboarded: true, spo0: 1, fav: FAV, ...x });
const chips = page => page.locator('#v-home .vfix .comps .spt[data-act="comp"]');
const pick = async (page, k) => { await page.locator(`#v-home .comps .spt[data-k="${k}"]`).click(); await expect(page.locator('#v-home .lhh h1')).toBeVisible(); };

test('sélecteur : Pour toi puis les ligues suivies, la lentille sous le choix, Pour toi par défaut', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await expect(chips(page)).toHaveText(['Pour toi', 'Premier League', 'NBA', 'Ligue 1']);
  await expect(page.locator('#v-home .comps .spt.on')).toHaveAttribute('data-k', 'all');
  await expect(page.locator('#v-home .comps .spt.add')).toHaveCount(1);
  await expect(page.locator('#v-home .lhh')).toHaveCount(0);
  await expect(page.locator('#v-home .hmain [data-act="match"]').first()).toBeVisible(); // la page de toujours
  await pick(page, 'nba');
  await expect.poll(() => page.evaluate(() => { const on = document.querySelector('#v-home .comps .spt.on'), ln = document.querySelector('#v-home .comps .slens'); return Math.abs(on.offsetLeft - parseFloat(ln.style.left)) + Math.abs(on.offsetWidth - parseFloat(ln.style.width)); })).toBeLessThan(1);
});

test('Premier League : en-tête, matchs de la journée, À la une, classement avec ses zones, ce qui compte', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'pl');
  await expect(page.locator('#v-home .lhh h1')).toHaveText('Premier League');
  await expect(page.locator('#v-home .lhh [data-act="comp-fol"]')).toHaveText(/Suivie/);
  // matchs : une journée, en carrousel, une carte ouvre le centre de match
  await expect(page.locator('#lhm')).toHaveText(/journée/);
  await expect(page.locator('#v-home .lhcar .lhm').first()).toBeVisible({ timeout: 15000 });
  expect(await page.locator('#v-home .lhcar .lhm').count()).toBeGreaterThan(5);
  // classement : 20 clubs ramenés au haut du tableau et aux suivis, zones lues dans les notes d'ESPN
  const tab = page.locator('#v-home .lhtab.soccer');
  await expect(tab).toBeVisible({ timeout: 15000 });
  await expect(tab.locator('.z.q1').first()).toBeVisible();
  const n = await tab.locator('.lhr:not(.hd)').count();
  expect(n).toBeGreaterThanOrEqual(6); expect(n).toBeLessThan(20);
  await expect(page.locator('#v-home .lhsec[aria-labelledby="lht"]')).toContainText('Ligue des champions');
  // À la une : une grande carte, puis des lignes avec vignette
  await expect(page.locator('#v-home .lhhero .tt')).toBeVisible({ timeout: 15000 });
  // ce qui compte : chaque carte cite sa source
  const ic = page.locator('#v-home .lhic');
  if (await ic.count()) for (const s of await ic.locator('small').allTextContents()) expect(s.trim().length).toBeGreaterThan(0);
  await page.locator('#v-home .lhcar .lhm').first().click();
  await expect(page.locator("#match")).toHaveAttribute("aria-hidden", "false");
});

test('NBA : classement par conférence, Est et Ouest', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'nba');
  const seg = page.locator('#v-home .lhseg button');
  await expect(seg).toHaveCount(2, { timeout: 15000 });
  await expect(seg).toHaveText(['Est', 'Ouest']);
  const first = await page.locator('#v-home .lhtab.conf .lhr:not(.hd)').first().textContent();
  await seg.nth(1).click();
  await expect(page.locator('#v-home .lhseg button').nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('#v-home .lhtab.conf .lhr:not(.hd)').first().textContent()).not.toBe(first);
});

test('la compétition vue revient à l\'ouverture avec « Dernière compétition vue »', async ({ page }) => {
  await boot(page, { store: store({ compOpen: 'last' }) }); await homeReady(page);
  await pick(page, 'nba');
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).comp, STORE)).toBe('nba');
  await page.reload(); await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator('#v-home .comps .spt.on')).toHaveAttribute('data-k', 'nba');
  await expect(page.locator('#v-home .lhh h1')).toHaveText('NBA');
});

test('par défaut, l\'app se rouvre sur Pour toi ; le réglage « À l’ouverture » de Mon espace', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'pl');
  await page.reload(); await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator('#v-home .comps .spt.on')).toHaveAttribute('data-k', 'all');
  await page.locator('nav [data-v="me"]').first().click();
  const sel = page.locator('#copen');
  await expect(sel.locator('option')).toHaveText(['Pour toi', 'Dernière compétition vue', 'Premier League', 'NBA', 'Ligue 1']);
  await sel.selectOption('l1');
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).compOpen, STORE)).toBe('l1');
  await page.reload(); await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator('#v-home .lhh h1')).toHaveText('Ligue 1');
});

test('chaque compétition garde sa position de défilement ; toucher la compétition choisie remonte en haut', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'pl');
  await expect(page.locator('#v-home .lhtab')).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => window.scrollTo(0, 700));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(600);
  const y = await page.evaluate(() => window.scrollY);
  await pick(page, 'nba');
  await page.locator('#v-home .comps .spt[data-k="pl"]').click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
  await page.locator('#v-home .comps .spt[data-k="pl"]').click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('feuille des compétitions : recherche, ouvrir une compétition non suivie, puis la suivre', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await page.locator('#v-home .comps .spt.add').click();
  await expect(page.locator('#sheet')).toBeVisible();
  await page.locator('#cpq').fill('italie');
  await expect(page.locator('#sheet .cprow:visible')).toHaveCount(1);
  await expect(page.locator('#sheet .cprow:visible b')).toHaveText('Serie A');
  await page.locator('#cpq').fill('zzzz');
  await expect(page.locator('#sheet .cpnone')).toBeVisible();
  await page.locator('#cpq').fill('nhl');
  await page.locator('#sheet .cprow:visible [data-act="comp-pick"]').click();
  await expect(page.locator('#v-home .lhh h1')).toHaveText('NHL');
  await expect(page.locator('#v-home .comps .spt.on')).toHaveAttribute('data-k', 'nhl'); // chip ajoutée le temps de la visite
  await expect(page.locator('#v-home .lhh [data-act="comp-fol"]')).toHaveText(/Suivre/);
  await page.locator('#v-home .lhh [data-act="comp-fol"]').click();
  await expect(page.locator('#v-home .lhh [data-act="comp-fol"]')).toHaveText(/Suivie/);
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).fav, STORE)).toContain('L:nhl');
});

test('sans classement, le module disparaît : rien n\'est inventé', async ({ page }) => {
  await page.route(/standings/, r => r.abort('failed'));
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'pl');
  await expect(page.locator('#v-home .lhcar .lhm').first()).toBeVisible({ timeout: 15000 });
  await expect.poll(() => page.evaluate(() => !LHD.pl || !LHD.pl.p), { timeout: 15000 }).toBe(true);
  await expect(page.locator('#v-home .lhtab')).toHaveCount(0);
});

for (const w of [320, 390]) {
  test(`page d'une compétition à ${w} px : rien ne déborde, aucun nom coupé`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page, { store: store() }); await homeReady(page);
    for (const k of ['pl', 'nba']) {
      await pick(page, k); // tout de suite (squelettes) puis une fois les données là
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
      await expect(page.locator('#v-home .lhtab')).toBeVisible({ timeout: 15000 });
      await expect(page.locator('#v-home .lhcar .lhm:not(.skel)').first()).toBeVisible({ timeout: 15000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
      const cut = await page.evaluate(() => [...document.querySelectorAll('#v-home .lhm .t .n, #v-home .lhr .n')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
      expect(cut).toEqual([]);
    }
  });
}

test('classement : le format dépend des noms de toute la ligue, pas des suivis ; toutes les colonnes quand elles tiennent', async ({ page }) => {
  const cls = async () => { await expect(page.locator('#v-home .lhtab')).toBeVisible({ timeout: 15000 }); return page.locator('#v-home .lhtab').evaluate(e => e.classList.contains('nx')); };
  await page.setViewportSize({ width: 390, height: 800 });
  await boot(page, { store: store({ fav: ['L:pl', 'L:nba'] }) }); await homeReady(page); // aucun club suivi : « Bournemouth » n'est pas affiché
  await pick(page, 'pl');
  expect(await cls()).toBe(true);
  await expect(page.locator('#v-home .lhtab .lhr.hd .c.x').first()).toBeHidden();
  await pick(page, 'nba');
  const est = await cls(); await page.locator('#v-home .lhseg button').nth(1).click();
  expect(await cls()).toBe(est); // Est et Ouest gardent le même format
  await page.setViewportSize({ width: 440, height: 800 });
  await pick(page, 'pl');
  await expect.poll(cls).toBe(false);
  await expect(page.locator('#v-home .lhtab .lhr.hd .c.x').first()).toBeVisible();
  const cut = await page.evaluate(() => [...document.querySelectorAll('#v-home .lhr .n')].filter(e => e.scrollWidth > e.clientWidth + 1).length);
  expect(cut).toBe(0);
});
