import { test, expect, boot, homeReady, STORE, meGo, skipSplash } from '../support/fixtures.js';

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

test('Premier League : en-tête, la journée sur une ligne, À la une, classement avec ses zones, joueurs', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'pl');
  await expect(page.locator('#v-home .lhh h1')).toHaveText('Premier League');
  await expect(page.locator('#v-home .lhh [data-act="comp-fol"]')).toHaveText(/Suivie/);
  // matchs : la journée en titre, le match du moment en grand, les autres en petit dessous, puis toute la journée en dépliant
  await expect(page.locator('#lhm')).toHaveText(/journée/, { timeout: 15000 });
  const one = page.locator('#v-home .lcf > .pfg .pfm');
  await expect(one).toHaveCount(1, { timeout: 15000 });
  await expect(one.locator('.pft')).toHaveCount(2); await expect(one.locator('.pft .lg')).toHaveCount(2);
  await expect(page.locator('#v-home .lcf .lcm')).toHaveCount(9); // dix matchs : le premier en grand, les neuf autres sans rien déplier
  await expect(page.locator('#v-home .lcf .lhar .mdar')).toHaveCount(2);
  // classement : le haut du tableau et les suivis, zones lues dans les notes d'ESPN
  const tab = page.locator('#v-home .lct');
  await expect(tab).toBeVisible({ timeout: 15000 });
  await expect(tab.locator('.z.zc-cl').first()).toBeVisible(); // demande n° 34 : les zones en couleurs (vert pour la Ligue des champions)
  const n = await tab.locator('.lcrw:not(.hd)').count();
  expect(n).toBeGreaterThanOrEqual(6); expect(n).toBeLessThan(20);
  await expect(page.locator('#v-home section[aria-labelledby="lht"]')).toContainText('Ligue des champions');
  // À la une : une photo et son titre en Inter gras (une seule police), puis trois lignes au plus, le reste d'un geste
  const tt = page.locator('#v-home .lcr .pfa b').first();
  await expect(tt).toBeVisible({ timeout: 15000 });
  await expect(tt).toHaveCSS('font-family', /^Inter/); // relu si la page se redessine : un titre retiré n'a plus de style
  const arts = page.locator('#v-home .lcr .pfa'), n1 = await arts.count(); expect(n1).toBeLessThanOrEqual(4);
  await page.locator('#v-home .lcr [data-act="pt-o"]').click(); expect(await arts.count()).toBeGreaterThan(n1);
  // joueurs : le meilleur buteur et le meilleur passeur en grand, les quatre suivants dans une phrase, puis en liste d'un geste
  const pl = page.locator('#v-home section[aria-labelledby="lhj"]');
  await expect(pl.locator('.lcb')).toHaveCount(2, { timeout: 15000 });
  await expect(pl.locator('.lcb small').filter({ hasText: /^(buts|passes décisives)$/ })).toHaveText(['buts', 'passes décisives']); await expect(pl.locator('.lcb .pt').first()).toBeVisible();
  await expect(pl.locator('.lcbc > p').first()).toHaveText(/^Puis .+\s\d+, .+\s\d+, .+\s\d+, .+\s\d+$/);
  await pl.locator('[data-act="pt-o"]').click(); await expect(pl.locator('.cgln')).toHaveCount(8); await expect(pl.locator('.cgln').first().locator('span').first()).toHaveText('2');
  // la ligne du match ouvre le centre de match
  await one.click();
  await expect(page.locator("#match")).toHaveAttribute("aria-hidden", "false");
});

test('NBA : classement par conférence, Est et Ouest', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'nba');
  const seg = page.locator('#v-home section[aria-labelledby="lht"] .lcsg button');
  await expect(seg).toHaveCount(2, { timeout: 15000 });
  await expect(seg).toHaveText(['Est', 'Ouest']);
  const first = await page.locator('#v-home .lct .lcrw:not(.hd)').first().textContent();
  await seg.nth(1).click();
  await expect(page.locator('#v-home section[aria-labelledby="lht"] .lcsg button').nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('#v-home .lct .lcrw:not(.hd)').first().textContent()).not.toBe(first);
});

test('la compétition vue revient à l\'ouverture avec « Dernière compétition vue »', async ({ page }) => {
  await boot(page, { store: store({ compOpen: 'last' }) }); await homeReady(page);
  await pick(page, 'nba');
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).comp, STORE)).toBe('nba');
  await page.reload(); await skipSplash(page);
  await expect(page.locator('#v-home .comps .spt.on')).toHaveAttribute('data-k', 'nba');
  await expect(page.locator('#v-home .lhh h1')).toHaveText('NBA');
});

test('par défaut, l\'app se rouvre sur Pour toi ; le réglage « À l’ouverture » de Mon espace', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'pl');
  await page.reload(); await skipSplash(page);
  await expect(page.locator('#v-home .comps .spt.on')).toHaveAttribute('data-k', 'all');
  await meGo(page, 'pref');
  const sel = page.locator('#copen');
  await expect(sel.locator('option')).toHaveText(['Pour toi', 'Dernière compétition vue', 'Premier League', 'NBA', 'Ligue 1']);
  await sel.selectOption('l1');
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).compOpen, STORE)).toBe('l1');
  await page.reload(); await skipSplash(page);
  await expect(page.locator('#v-home .lhh h1')).toHaveText('Ligue 1');
});

test('chaque compétition garde sa position de défilement ; toucher la compétition choisie remonte en haut', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await pick(page, 'pl');
  await expect(page.locator('#v-home .lct .lcrw').first()).toBeVisible({ timeout: 15000 }); await expect(page.locator('#v-home .lcf .lcm').first()).toBeVisible({ timeout: 15000 }); // les matchs là : la page a sa hauteur
  // 400 px : une photo d'actu qui ne se charge pas (coupée dans les tests) est retirée et raccourcit la page de sa hauteur
  // (environ 180 px) ; à 700 px, le retour pouvait buter sur le bas de la page selon le moment où l'erreur arrive
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(350);
  // demande n° 61 : au retour, la même boîte au même endroit de l'écran (une boîte qui grandit au-dessus décale la position)
  const seen = () => page.evaluate(() => { const b = [...document.querySelectorAll('#v-home .lbx')].find(x => x.getBoundingClientRect().bottom > 200); return b ? [b.querySelector('h2') && b.querySelector('h2').textContent, Math.round(b.getBoundingClientRect().top / 4)] : null; });
  const before = await seen();
  await pick(page, 'nba');
  await page.locator('#v-home .comps .spt[data-k="pl"]').click();
  await expect.poll(seen).toEqual(before);
  await page.locator('#v-home .comps .spt[data-k="pl"]').click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('feuille des compétitions : recherche, ouvrir une compétition non suivie, puis la suivre', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  await page.locator('#v-home .comps .spt.add').click();
  await expect(page.locator('#sheet')).toBeVisible();
  await page.locator('#cpq').fill('italie');
  await expect(page.locator('#sheet .cprow:visible b')).toHaveText(['Serie A', 'Serie B', 'Coupe d’Italie', 'Supercoupe d’Italie']); // les championnats (la Serie B depuis la demande n° 72, partie 3), puis la coupe (section Coupes), puis la supercoupe (section Supercoupes)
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
  await expect(page.locator('#v-home .lcf > .pfg .pfm')).toBeVisible({ timeout: 15000 });
  await expect.poll(() => page.evaluate(() => !LHD.pl || !LHD.pl.p), { timeout: 15000 }).toBe(true);
  await expect(page.locator('#v-home .lct, #v-home .lhtab')).toHaveCount(0); await expect(page.locator('#v-home .lcs')).toHaveCount(0); // ni la phrase de l'en-tête, qui le résume
});

for (const w of [320, 390]) {
  test(`page d'une compétition à ${w} px : rien ne déborde, aucun nom coupé`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page, { store: store() }); await homeReady(page);
    for (const k of ['pl', 'nba']) {
      await pick(page, k); // tout de suite (squelettes) puis une fois les données là
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
      await expect(page.locator('#v-home .lct .lcrw').first()).toBeVisible({ timeout: 15000 });
      await expect(page.locator('#v-home .lcf > .pfg .pfm')).toBeVisible({ timeout: 15000 });
      await expect(page.locator('#v-home .lcb').first()).toBeVisible({ timeout: 15000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
      const cut = await page.evaluate(() => [...document.querySelectorAll('#v-home .lhh h1, #v-home .lbx h2:not(.sr), #v-home .lc .nm, #v-home .lcnm, #v-home .lcrw b, #v-home .lhr .n > span:not(.lg), #v-home .lcs, #v-home .lcr b')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
      expect(cut).toEqual([]);
    }
  });
}

test('classement : trois chiffres, toujours les mêmes ; chaque nom entier finit avant eux, de 320 à 440 px, à l’Est comme à l’Ouest', async ({ page }) => {
  await boot(page, { store: store({ fav: ['L:pl', 'L:nba'] }) }); await homeReady(page);
  const over = () => page.evaluate(() => [...document.querySelectorAll('#v-home .lcrw:not(.hd)')].filter(r => { const b = r.querySelector('b'), c = r.querySelector('.c'), x = document.createRange(); x.selectNodeContents(b); return x.getBoundingClientRect().right > c.getBoundingClientRect().left || b.scrollWidth > b.clientWidth + 1 || [...r.querySelectorAll('.c')].some(e => e.scrollWidth > e.clientWidth + 1 || !e.offsetParent); }).map(r => r.innerText));
  for (const w of [320, 440]) {
    await page.setViewportSize({ width: w, height: 800 });
    await pick(page, 'pl'); await expect(page.locator('#v-home .lcrw.hd .c')).toHaveText(['J', 'Diff.', 'Pts'], { timeout: 15000 }); expect(await over()).toEqual([]);
    await pick(page, 'nba'); await expect(page.locator('#v-home .lcrw.hd .c')).toHaveText(['V', 'D', '%'], { timeout: 15000 });
    for (const i of [0, 1]) { await page.locator('#v-home .lct .lcsg button').nth(i).click(); expect(await over()).toEqual([]); }
  }
});

for (const w of [320, 390]) {
  test(`page club à ${w} px : prochain match en grand avec sa journée, forme en cinq résultats, la suite du calendrier`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page, { store: store() }); await homeReady(page);
    await page.evaluate(() => openTeam('pl', '364'));
    const nx = page.locator('#page section[aria-labelledby="tnx"]');
    await expect(nx.locator('.pfr.big .pfh')).toHaveText(/^\d\d:\d\d$/, { timeout: 15000 });
    await expect(nx.locator('h2')).toHaveText(/Prochain match|En direct/);
    await expect(nx.locator('.pfp')).toContainText(/\d+e journée\./);
    await expect(nx.locator('.pfg.sm')).toHaveCount(2); // les deux matchs suivants, puis tout le calendrier
    const fc = page.locator('#page .cgfs .cgf');
    await expect(fc).toHaveCount(5);
    for (const c of await fc.evaluateAll(l => l.map(e => e.className))) expect(c).toMatch(/\b(V|N|D|H)\b/);
    await expect(fc.first()).toHaveAttribute('aria-label', /, à (domicile|l’extérieur) contre .+, (victoire|défaite|match nul) \d+-\d+$/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
    const cut = await page.evaluate(() => [...document.querySelectorAll('#page .pft .nm, #page .cgf b, #page .cgf span, #page .cgln b')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
    expect(cut).toEqual([]);
    await nx.getByRole('button', { name: 'Tout son calendrier' }).click(); await expect(page.locator('#page nav.tabs [data-k="matchs"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#page nav.tabs [data-k="res"]').click();
    await fc.first().click();
    await expect(page.locator('#match')).toHaveAttribute('aria-hidden', 'false');
  });
}

// demande du 27 décembre 2026 : le bouton Accueil de la barre ramène toujours sur « Pour toi »
test('le bouton Accueil ramène sur Pour toi, en haut, depuis une compétition ou un autre onglet', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page);
  const home = page.locator('#nav [data-act="go"][data-v="home"]');
  const on = () => page.locator('#v-home .comps .spt.on');
  // sur l'accueil, une compétition ouverte et la page descendue : Accueil revient sur Pour toi, en haut
  await pick(page, 'pl');
  await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(200);
  await home.click();
  await expect(on()).toHaveAttribute('data-k', 'all'); await expect(page.locator('#v-home .lhh')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  // une compétition ouverte, puis un autre onglet : Accueil revient sur Pour toi, en haut
  await pick(page, 'nba');
  await page.evaluate(() => window.scrollTo(0, 700)); await page.waitForTimeout(200);
  await page.locator('#nav [data-act="go"][data-v="games"]').click();
  await home.click();
  await expect(on()).toHaveAttribute('data-k', 'all');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  // la NBA retrouve sa position quand on la rouvre
  await pick(page, 'nba');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
  // déjà sur Pour toi : un autre onglet puis Accueil, la page reprend là où elle était (demande n° 34)
  await page.locator('#v-home .comps .spt[data-k="all"]').click();
  await page.evaluate(() => window.scrollTo(0, 600)); await page.waitForTimeout(200);
  await page.locator('#nav [data-act="go"][data-v="games"]').click();
  await home.click();
  await expect(on()).toHaveAttribute('data-k', 'all');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
  // « Pour toi » est retenu : avec « Dernière compétition vue », l'app se rouvrirait dessus
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).comp, STORE)).toBe('all');
});
