import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Tailles d'écran (24 décembre 2026, prototype validé, demande n° 57) :
// - un téléphone couché (moins de 500 px de haut) garde la mise en page du téléphone, même au-delà de 768 px de large,
//   et l'en-tête de l'accueil et d'Actus replie sa ligne de titre au défilement ;
// - sur iPad et ordinateur, chaque vue prend toute la largeur à droite de la navigation et les listes passent en colonnes
//   (deux dès 1 000 px de large, trois dès 1 600 px) ; rien ne change sur téléphone.

const STORE = { onboarded: true, fav: FAVS };
const noOverflow = page => page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
const go = async (page, v) => { await page.locator(`#nav [data-act="go"][data-v="${v}"]`).click(); await expect(page.locator(`#v-${v}`)).toHaveClass(/on/); };
// les colonnes d'une liste : le nombre de positions gauches distinctes parmi ses éléments
const cols = (page, sel) => page.evaluate(sel => new Set([...document.querySelectorAll(sel)].filter(e => e.offsetWidth).map(e => Math.round(e.getBoundingClientRect().left))).size, sel);

test.describe('iPhone couché', () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test('mise en page du téléphone, en-tête replié au défilement sans perdre le rail ni les onglets', async ({ page }) => {
    await boot(page, { store: STORE });
    await homeReady(page);
    expect(await page.evaluate(() => WIDE.matches)).toBe(false);
    const nav = await page.locator('#nav').boundingBox();
    expect(nav.width).toBeGreaterThan(nav.height); // la capsule du bas, pas la barre verticale
    expect(nav.y + nav.height).toBeGreaterThan(330);
    await page.evaluate(() => scrollTo(0, 700));
    await expect(page.locator('body')).toHaveClass(/cmp/);
    await expect.poll(() => page.evaluate(() => document.querySelector('#v-home .vfix').getBoundingClientRect().height)).toBeLessThan(110);
    await expect(page.locator('#v-home .vfix .top')).toHaveCSS('opacity', '0');
    await expect(page.locator('#v-home .vfix .rail')).toBeVisible(); // le rail des clubs ne disparaît jamais
    await expect(page.locator('#v-home .vfix .comps')).toBeVisible();
    await page.evaluate(() => scrollTo(0, 0));
    await expect(page.locator('body')).not.toHaveClass(/cmp/);
    await expect(page.locator('#v-home .vfix .top')).toHaveCSS('opacity', '1');
    await go(page, 'news');
    await page.evaluate(() => scrollTo(0, 900));
    await expect.poll(() => page.evaluate(() => document.querySelector('#v-news .vfix').getBoundingClientRect().height)).toBeLessThan(130);
    await expect(page.locator('#v-news .vfix .tabs')).toBeVisible();
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe('iPhone debout', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('rien ne change : une colonne, l\'en-tête garde son titre au défilement', async ({ page }) => {
    await boot(page, { store: STORE });
    await homeReady(page);
    await page.evaluate(() => scrollTo(0, 700));
    await expect(page.locator('body')).toHaveClass(/cmp/);
    await expect(page.locator('#v-home .vfix .top')).toHaveCSS('opacity', '1');
    await go(page, 'games');
    await expect(page.locator('#v-games .gbx').first()).toBeVisible();
    expect(await cols(page, '#v-games .gbx')).toBe(1);
    await page.evaluate(() => openTeam('pl', TEAMS.liv.espn));
    await expect(page.locator('#page section[aria-labelledby="tnx"]')).toBeVisible(); expect(await cols(page, '#page .pfl.cg > .lbx')).toBe(1);
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe('iPad couché', () => {
  test.use({ viewport: { width: 1366, height: 1024 } });
  test('pleine largeur et deux colonnes : Matchs, Le fil, Mon espace, Aperçu du club, effectif, centre de match', async ({ page }) => {
    await boot(page, { store: STORE });
    await homeReady(page);
    const nav = await page.locator('#nav').boundingBox();
    expect(nav.x).toBeLessThan(20); // la navigation reste au bord gauche
    await go(page, 'games');
    await expect(page.locator('#v-games .gbx').nth(1)).toBeVisible();
    const v = await page.locator('#v-games').boundingBox();
    expect(v.width).toBeGreaterThan(1366 - 96 - 30); // toute la largeur à droite de la navigation
    expect(await cols(page, '#v-games .gbx .mrow')).toBe(2);
    await go(page, 'news');
    await page.locator('[data-act="ntab"][data-k="rc"]').click();
    await expect(page.locator('#v-news .tbucket').first()).toBeVisible();
    expect(await cols(page, '#v-news .tbucket+div>.nrow')).toBe(2);
    await go(page, 'me');
    await expect(page.locator('#v-me')).toHaveCSS('column-count', '2');
    // les boîtes des réglages sur deux colonnes (demande n° 65) ; le style vaut déjà avant que la vue soit affichée : attendre la mise en page
    await expect.poll(() => page.locator('#v-me .megp').evaluateAll(b => new Set(b.map(x => Math.round(x.getBoundingClientRect().left))).size)).toBe(2);
    await page.locator('#v-me .mer[data-k="src"]').click();
    await expect(page.locator('#v-me')).toHaveCSS('column-count', 'auto'); // la page d'un réglage sur une colonne
    await page.locator('#v-me .mehd .gb').click();
    await expect(page.locator('#v-me .megp').first()).toBeVisible();
    await page.evaluate(() => openTeam('pl', TEAMS.liv.espn));
    await expect(page.locator('#page .pgc1 .lbx').first()).toBeVisible();
    await expect(page.locator('#page .pgc1 section[aria-labelledby="tcl"] .cgln.me')).toBeVisible(); await expect(page.locator('#page .pgc2 .lbx').first()).toBeVisible(); // le match, la forme et le classement à gauche ; ce qu'il y a à lire et à savoir à droite
    const [c1, c2] = await page.evaluate(() => ['#page .pgc1', '#page .pgc2'].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, d: getComputedStyle(document.querySelector(s)).display }; }));
    expect(c1.d).toBe('block');
    expect(c2.x).toBeGreaterThan(c1.x + c1.width - 1);
    expect(Math.abs(c2.y - c1.y)).toBeLessThan(4);
    await page.evaluate(() => document.querySelector('#page [data-act="pg-tab"][data-k="squad"]').click());
    await expect(page.locator('#page .sqrow').nth(3)).toBeVisible();
    expect(await cols(page, '#page .sqb:first-of-type .sqrow')).toBeGreaterThanOrEqual(3);
    await page.evaluate(() => { while (PG.stack.length) pgBack(); });
    const id = await page.evaluate(() => { for (const k in D.days) for (const g of D.days[k].games) if (g.state === 'post' && g.sport === 'basketball') return g.id; });
    await page.evaluate(id => openMatch(id), id);
    await expect(page.locator('#match .mfc .cgp').first()).toBeVisible();
    // les deux équipes côte à côte, chacune sur sa colonne (largeur lue dans la page : la boîte de Playwright est nulle pendant le glissement de la couche)
    const tw = await page.evaluate(() => [...document.querySelectorAll('#match .mft')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.left), Math.round(r.width)]; })); expect(tw).toHaveLength(2); expect(tw[0][0]).toBe(tw[1][0]); expect(tw[1][1]).toBeGreaterThan(tw[0][1] + tw[0][2]); expect(tw[0][2]).toBeLessThanOrEqual(761);
    expect(await cols(page, '#match .lbx.amb')).toBe(2); // demande n° 59 : les boîtes du centre de match basket côte à côte
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe('iPad debout', () => {
  test.use({ viewport: { width: 1024, height: 1366 } });
  test('deux colonnes dès 1 000 px, sans débordement', async ({ page }) => {
    await boot(page, { store: STORE });
    await homeReady(page);
    await go(page, 'games');
    await expect(page.locator('#v-games .gbx').nth(1)).toBeVisible();
    expect(await cols(page, '#v-games .gbx .mrow')).toBe(2);
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe('ordinateur', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test('trois colonnes dès 1 600 px', async ({ page }) => {
    await boot(page, { store: STORE });
    await homeReady(page);
    await go(page, 'games');
    await expect(page.locator('#v-games .gbx').nth(2)).toBeVisible();
    expect(await cols(page, '#v-games .gbx .mrow')).toBe(3);
    await go(page, 'me');
    await expect(page.locator('#v-me')).toHaveCSS('column-count', '3');
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  });
});
