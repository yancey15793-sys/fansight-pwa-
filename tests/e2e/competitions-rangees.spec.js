import { test, expect, boot, homeReady, method } from '../support/fixtures.js';

// Les compétitions, rangées (30 décembre 2026, audit du 29, prototype validé par Yancey : « Oui, intègre-les à FanSight avec la correction ») :
// un seul ordre pour toutes les compétitions, un tableau en cours juste après le match du jour, « La course » et « Si ça s'arrêtait ce soir »
// en deux lignes sous le classement (les boîtes vivent dans l'onglet Classement de la page complète), un carrousel qu'on peut toujours
// lire en liste, et la fin de page dans « Pour aller plus loin ». Rien n'a quitté l'app : chaque test fait le geste, puis lit.
const store = (fav, x = {}) => ({ onboarded: true, spo0: 1, fav, ...x });
const open = async (page, lk, fav = ['L:' + lk], x = {}) => { await boot(page, { store: store(fav, x) }); await homeReady(page); await page.evaluate(k => pickComp(k), lk); await expect(page.locator('#v-home .lhh h1')).toBeVisible(); };
const heads = page => page.locator('#v-home .lbx .bxh h2').allTextContents();
const line = (page, b) => page.locator(`#v-home section[aria-labelledby="lht"] [data-act="lh-go"][data-v="${b}"]`);
const NBA = ['Aujourd’hui', 'Les stars de la nuit', 'À la une', 'Classement', 'Les affiches de la semaine', 'Temps forts', 'Joueurs', 'Autour des matchs', 'Clubs', 'Pour aller plus loin'];

test('un seul ordre : NBA, Premier League, NFL et Formule 1', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, 'nba', ['L:nba', 'L:pl', 'L:nfl', 'L:f1', 'C:nyk']); const at = async (lk, l) => { await page.evaluate(k => pickComp(k), lk); await expect.poll(() => heads(page), { timeout: 20000 }).toEqual(l); };
  await at('nba', NBA);
  await at('pl', ['15e journée', 'À la une', 'Classement', 'Temps forts', 'Joueurs', 'Autour des matchs', 'Clubs']);
  await at('nfl', ['Aujourd’hui', 'À la une', 'Classement', 'Les affiches de la semaine', 'Clubs', 'Pour aller plus loin']);
  await at('f1', ['Prochain Grand Prix', 'Dernier Grand Prix', 'Classement', 'Prochains Grands Prix', 'Pour aller plus loin']);
  expect(errs).toEqual([]);
});

test('un tableau en cours vient juste après le match du jour ; terminé, il devient une ligne', async ({ page }) => {
  await open(page, 'nba'); await expect.poll(() => heads(page), { timeout: 20000 }).toEqual(NBA);
  await expect(page.locator('#v-home [data-act="ko-all"].srh b')).toHaveText('La saison passée');
  await page.evaluate(() => { KO.nba.v.past = false; renderComp(); });
  await expect.poll(() => heads(page)).toEqual(['Aujourd’hui', 'Tableau', ...NBA.slice(1)]);
  await expect(page.locator('#v-home section[aria-labelledby="lhko"] .more')).toHaveText('Le tableau complet'); await expect(page.locator('#v-home [data-act="ko-all"].srh')).toHaveCount(0);
});

test('les deux lignes sous le classement ouvrent la bonne boîte, et le retour rend la place exacte', async ({ page }) => {
  await open(page, 'nba', ['L:nba', 'C:nyk']); await expect.poll(() => heads(page), { timeout: 20000 }).toEqual(NBA);
  await expect(line(page, 'crb').locator('small')).toHaveText('Rien n’est encore décidé, il reste 54 à 58 matchs'); await expect(line(page, 'csb').locator('b')).toHaveText('Si ça s’arrêtait ce soir');
  for (const b of ['csb', 'crb']) {
    await line(page, b).scrollIntoViewIfNeeded(); const y = await page.evaluate(() => scrollY); await line(page, b).click();
    // la page complète, sur l'onglet Classement, la boîte en haut de l'écran et sous le lecteur d'écran
    await expect(page.locator('#page nav.tabs [aria-pressed="true"]')).toHaveText('Classement'); const box = page.locator(`#page section[aria-labelledby="${b}"]`);
    await expect(box).toBeVisible(); await expect.poll(() => page.evaluate(b => document.activeElement === document.querySelector(`#page section[aria-labelledby="${b}"]`) || !!document.querySelector(`#page section[aria-labelledby="${b}"]`).contains(document.activeElement), b)).toBe(true);
    await expect.poll(() => box.evaluate(e => { const t = e.getBoundingClientRect().top; return t >= 0 && t < innerHeight * .75; })).toBe(true);
    await expect(box.locator('.bxs')).toBeHidden(); await method(box);
    await page.locator('#page [data-act="pg-back"]').click(); await expect.poll(() => page.evaluate(() => PG.stack.length)).toBe(0); await expect.poll(() => page.evaluate(y => Math.abs(scrollY - y), y)).toBeLessThan(2);
  }
});

test('le carrousel : compteur, flèches, clavier, position gardée, et la liste entière d’un geste', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page, 'nba'); const b = page.locator('#v-home .stn'), t = b.locator('.crlt'), n = b.locator('.crln'), prev = b.getByRole('button', { name: 'Carte précédente' }), next = b.getByRole('button', { name: 'Carte suivante' });
  await expect(n).toHaveText('1 sur 6', { timeout: 20000 }); await expect(prev).toBeDisabled(); await expect(next).toBeEnabled();
  await next.click(); await expect(n).toHaveText('2 sur 6'); await expect(prev).toBeEnabled(); await prev.click(); await expect(n).toHaveText('1 sur 6');
  await t.focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await expect(n).toHaveText('3 sur 6');
  // une mise à jour de la page ne ramène pas au début, et rien ne bouge tout seul
  await page.evaluate(() => renderHome()); await expect(n).toHaveText('3 sur 6'); const x = await t.evaluate(e => e.scrollLeft); await page.waitForTimeout(1500); expect(await t.evaluate(e => e.scrollLeft)).toBe(x);
  for (let i = 0; i < 3; i++) await next.click(); await expect(n).toHaveText('6 sur 6'); await expect(next).toBeDisabled();
  // la liste : tout d'un coup, le bouton garde le focus, puis « Réduire »
  const m = b.locator('.crlb .ptmr'); await m.click(); await expect(m).toBeFocused(); await expect(b.locator('.crlt, .crln')).toHaveCount(0); await expect(b.locator('.stn1, .plr')).toHaveCount(5); await expect(b.locator('.stnm > div')).toHaveCount(3);
  await m.click(); await expect(b.locator('.stcd')).toHaveCount(6); await expect(m).toHaveText('Voir la liste');
});

test('Temps forts : huit cartes au plus, « Voir les 10 » pour tout ; une seule vidéo, ni liste ni compteur', async ({ page }) => {
  await open(page, 'nba', ['L:nba', 'L:pl']); const b = page.locator('#v-home section[aria-labelledby="lhv"]');
  await expect(b.locator('.bxn')).toHaveText('10 vidéos', { timeout: 20000 }); await expect(b.locator('.lhvc')).toHaveCount(8); await expect(b.locator('.crln')).toHaveText('1 sur 8');
  const m = b.locator('.crlb .ptmr'); await expect(m).toHaveText('Voir les 10'); await m.click(); await expect(b.locator('.vdl .dzr')).toHaveCount(10); await expect(m).toHaveText('Réduire');
  await page.evaluate(() => pickComp('pl')); await expect(b.locator('.lhvc')).toHaveCount(1, { timeout: 20000 }); await expect(b.locator('.crlb')).toHaveCount(0);
});

test('« Pour aller plus loin » : la saison passée et le lexique', async ({ page }) => {
  await open(page, 'nfl'); const b = page.locator('#v-home section[aria-labelledby="lhpl"]'), l = b.locator('[data-act="gl-page"]');
  await expect(l.locator('b')).toHaveText('Comprendre la NFL', { timeout: 20000 }); await expect(l.locator('small')).toHaveText(/ et \d+ autres mots$/);
  await l.click(); await expect(page.locator('#page .glhd h1')).toBeVisible(); expect(await page.locator('#page .gli').count()).toBeGreaterThan(10);
});

for (const [w, h] of [[820, 1180], [1180, 820]]) test(`iPad ${w} px : deux colonnes, dans l'ordre, qui finissent ensemble`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await open(page, 'nba'); await expect.poll(async () => (await heads(page)).slice().sort(), { timeout: 20000 }).toEqual(NBA.slice().sort());
  await expect.poll(() => page.evaluate(() => { const f = s => { const l = [...document.querySelectorAll(`#v-home ${s} > .lbx`)]; return l[l.length - 1].getBoundingClientRect().bottom; }; return Math.abs(f('.lhmain') - f('.lhside')); }), { timeout: 10000 }).toBeLessThan(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

// trouvé par la CI le 1er janvier 2027 : la photo d'À la une ne répond pas, et chaque dessin la remettait ; les colonnes se répartissaient sur sa hauteur, puis elle disparaissait
test('iPad : une grande photo sans réponse ne revient pas au dessin suivant, même quand les matchs arrivent après ; les colonnes finissent ensemble', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 }); await page.route(/summary/, async r => { await new Promise(k => setTimeout(k, 2500)); await r.fallback(); });
  await open(page, 'nba'); await expect.poll(async () => (await heads(page)).length, { timeout: 30000 }).toBe(NBA.length); await page.waitForTimeout(4000);
  expect(await page.evaluate(() => /<img[^>]*data-nid/.test(lhNews('nba').split('</button>')[0]))).toBe(false); // le dessin lui-même, pas ce qu'une erreur retire ensuite
  await expect.poll(() => page.evaluate(() => { const f = s => { const l = [...document.querySelectorAll(`#v-home ${s} > .lbx`)]; return l[l.length - 1].getBoundingClientRect().bottom; }; return Math.abs(f('.lhmain') - f('.lhside')); })).toBeLessThan(240);
});

for (const lk of ['nba', 'pl']) test(`zones de toucher de 44 px au moins et noms entiers : ${lk}`, async ({ page }) => {
  await open(page, lk, ['L:nba', 'L:pl', 'C:nyk', 'C:liv']); await expect.poll(async () => (await heads(page)).includes('Clubs'), { timeout: 20000 }).toBe(true); await page.waitForTimeout(500);
  // la zone compte le ::after posé autour d'un petit bouton
  const small = await page.evaluate(() => [...document.querySelectorAll('#v-home .crla, #v-home .crlb button, #v-home .lhln button, #v-home .bxp, #v-home .lhseg button')].map(e => { const a = getComputedStyle(e, '::after'), r = e.getBoundingClientRect(), p = a.content !== 'none' && a.position === 'absolute' ? parseFloat(a.height) : 0; return [e.innerText || e.getAttribute('aria-label'), Math.round(Math.max(r.height, p || 0))]; }).filter(x => x[1] < 44));
  expect(small).toEqual([]);
  const cut = await page.evaluate(() => [...document.querySelectorAll('#v-home .lhln b, #v-home .lhln small, #v-home .stcd .nm b, #v-home .stcd .nm small')].filter(e => e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).textOverflow === 'ellipsis').map(e => e.innerText)); expect(cut).toEqual([]);
});
