import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Demande n° 73, partie 1 (prototype validé le 26 décembre 2026, « Oui ») : Ton année FanSight (fonctions `yr…`).
// L'année civile des clubs suivis en cartes plein écran, la ligne « Ton année » de « Tes rendez-vous » dans Pour toi du 26 décembre au 10 janvier (une boîte en tête jusqu'à l'audit du 29 décembre 2026), « Son année » dans l'Aperçu du club.
// L'horloge des tests est au jeudi 17 décembre 2026, hors de la période : `UI.yrForce` la force. L'année est comptée jusqu'au 17 décembre.
// Réponses ESPN enregistrées le 26 décembre 2026 (calendriers des deux saisons qui touchent 2026, classement final de la saison 2025-26 ; Hull City, hors du catalogue ; les Yankees et leurs matchs reportés).
const force = page => page.evaluate(() => { UI.yrForce = 2026; renderHome(); });
const line = page => page.locator('#v-home section[aria-labelledby="ptrdv"] [data-act="yr-open"]');
const ready = page => expect(line(page).locator('small')).toHaveText('204 matchs, 127 victoires, 1 titre', { timeout: 20000 });
const card = page => page.locator('#yr .yrc');
const next = page => page.locator('#yr .yrtap.n').click();
const num = (page, lab) => card(page).locator('.yrn', { hasText: lab }).locator('b').getAttribute('data-n');

test('la période : du 26 décembre au 10 janvier, l’année qui finit ; rien hors de la période', async ({ page }) => {
  await boot(page); await homeReady(page);
  await expect(line(page)).toHaveCount(0);
  const ys = await page.evaluate(() => ['2026-12-25T12:00', '2026-12-26T00:30', '2026-12-31T23:00', '2027-01-10T22:00', '2027-01-11T08:00'].map(t => yrYear(Date.parse(t))));
  expect(ys).toEqual([0, 2026, 2026, 2026, 0]);
});

test('Pour toi : une ligne de Tes rendez-vous, en bas de la page, puis les cartes de Liverpool, des Knicks et du Real Madrid', async ({ page }) => {
  await boot(page); await homeReady(page); await force(page); await ready(page);
  await expect(line(page)).toContainText('2026Ton année204 matchs');
  expect((await line(page).boundingBox()).height).toBeGreaterThanOrEqual(44);
  // la dernière boîte de Pour toi, plus rien au-dessus d'Aujourd'hui
  const T = await page.locator('#v-home .lbx h2').allTextContents(); expect([T[0], T[T.length - 1]]).toEqual(['Aujourd’hui', 'Tes rendez-vous']);
  await line(page).click();
  await expect(page.locator('#yr')).toBeVisible();
  await expect(page.locator('#yr .yrbars i')).toHaveCount(11);
  await expect(card(page)).toContainText('204 matchs de tes clubs, 127 victoires, 1 titre.');
  await expect(page.locator('#yr .yrtap.p')).toBeDisabled();
  // Liverpool : l'année en chiffres et la frise
  await next(page);
  await expect(card(page).locator('h2')).toHaveText('Liverpool');
  await expect(card(page)).toContainText('54 matchs joués en 2026, toutes compétitions');
  expect([await num(page, 'victoires'), await num(page, 'nuls'), await num(page, 'défaites')]).toEqual(['26', '13', '15']);
  await expect(card(page)).toContainText('103 buts marqués, 69 encaissés · 48 % de victoires.');
  await expect(card(page).locator('.yrfr i')).toHaveCount(54);
  await expect(card(page).locator('.yrfr i.V')).toHaveCount(26);
  await expect(card(page).locator('.yrfm span')).toHaveText(['janv.', 'avr.', 'oct.']); // pas de match officiel en juillet
  // les moments
  await next(page);
  await expect(card(page).locator('.yrmo b')).toHaveText(['6–0 contre FK Qarabag', '0–4 contre Manchester City', '4 victoires de suite', '8 matchs sans défaite', 'Septembre']);
  await expect(card(page).locator('.yrmo span').nth(1)).toHaveText('4 avril · FA Cup'); // la plus large défaite (demande n° 76)
  await expect(card(page).locator('.yrmo span').nth(4)).toHaveText('13 points sur 15');
  // le parcours : classement final et coupes, finies ou en cours
  await next(page);
  await expect(card(page).locator('.yrhd p')).toHaveText('Le parcours');
  await expect(card(page).locator('.yrcu')).toHaveText([
    'Premier League 2025-265e du classement final', 'FA Cup 2025-26éliminé en quarts de finale', 'Ligue des champions 2025-26éliminé en quarts de finale',
    'Ligue des champions 2026-27en course, dernier tour joué : phase de ligue', 'Coupe de la Ligue anglaise 2026-27en course, dernier tour joué : quarts de finale']);
  // les Knicks : champions NBA, le meilleur marqueur
  await next(page); await expect(card(page)).toContainText('95 matchs joués en 2026');
  await expect(card(page).locator('.yrn')).toHaveCount(2); // pas de nul hors du football
  await next(page); await expect(card(page)).toContainText('13 victoires de suite');
  await next(page);
  await expect(card(page).locator('.yrhd p')).toHaveText('L’année des titres');
  await expect(card(page).locator('.yrti.w b')).toHaveText('Champion NBA');
  await expect(card(page)).toContainText('meilleur marqueur de 53 matchs sur 95');
  await expect(card(page)).toContainText('Jalen Brunson, 45 points');
  // le Real Madrid : finaliste de la Supercoupe, 2e de Liga
  await next(page); await next(page); await next(page);
  await expect(card(page).locator('.yrhd p')).toHaveText('Les finales');
  await expect(card(page).locator('.yrti:not(.w) b')).toHaveText('Finaliste de la Supercoupe d’Espagne');
  await expect(card(page)).toContainText('2e du classement final');
  // le bilan et la méthode
  await next(page);
  await expect(card(page).locator('.yrsr div span')).toHaveText(['26 V · 13 N · 15 D', '61 V · 34 D · Champion NBA', '40 V · 3 N · 12 D']);
  await expect(card(page).locator('.bxs')).toContainText('Calcul FanSight d’après les résultats d’ESPN, du 1er janvier au 17 décembre 2026');
  await expect(page.locator('#yr .yrtap.n')).toBeDisabled();
  // le retour arrière ferme
  await page.goBack();
  await expect(page.locator('#yr')).toBeHidden();
});

test('les gestes : flèches du clavier, Échap ; un moment ouvre son match', async ({ page }) => {
  await boot(page); await homeReady(page); await force(page); await ready(page);
  await line(page).click();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await expect(card(page).locator('.yrhd p')).toHaveText('Les moments de l’année');
  await page.keyboard.press('ArrowLeft');
  await expect(card(page)).toContainText('54 matchs joués');
  await page.keyboard.press('Escape');
  await expect(page.locator('#yr')).toBeHidden();
  await line(page).click(); await next(page); await next(page);
  await card(page).locator('button.yrmo').first().click();
  await expect(page.locator('#yr')).toBeHidden();
  await expect(page.locator('#match')).toBeVisible();
  await expect(page.locator('#match')).toContainText('Qarabag');
});

test('l’Aperçu du club : Son année dans Pour aller plus loin, ses seules cartes', async ({ page }) => {
  await boot(page); await homeReady(page); await force(page); await ready(page);
  await page.evaluate(() => openTeam('nba', '18'));
  const b = page.locator('#page section[aria-labelledby="plb"] [data-act="yr-open"]');
  await expect(b).toHaveText('Son année 202695 matchs · 61 V · 34 D · Champion NBA', { timeout: 15000 });
  // la dernière boîte de l'Aperçu (la page d'un club rangée, 29 décembre 2026)
  expect((await page.locator('#page .lbx h2').allTextContents()).pop()).toBe('Pour aller plus loin');
  await b.click();
  await expect(page.locator('#yr .yrbars i')).toHaveCount(4); // trois cartes et le bilan, sans ouverture
  await expect(card(page).locator('h2')).toHaveText('New York Knicks');
});

test('un club hors du catalogue : son année dans son Aperçu, même après que les cartes se sont redessinées', async ({ page }) => {
  await boot(page); await homeReady(page); await force(page); await ready(page);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.evaluate(() => openTeam('pl', '306')); // Hull City
  const b = page.locator('#page section[aria-labelledby="plb"] [data-act="yr-open"]');
  await expect(b).toHaveText('Son année 202644 matchs · 17 V · 14 N · 13 D', { timeout: 15000 });
  await b.click();
  await expect(card(page).locator('h2')).toHaveText('Hull City');
  expect(errs).toEqual([]);
});

test('un match reporté ne compte pas : les Yankees, quatre reports en 2026 que l’ESPN marque terminés sur 0–0', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: ['C:nyy', 'L:mlb'] } }); await homeReady(page); await force(page);
  const box = line(page).locator('small');
  await expect(box).toHaveText('166 matchs, 95 victoires', { timeout: 20000 }); // saison régulière et playoffs
  expect(await page.evaluate(() => { const r = yrClub('nyy', 2026); return [r.n, r.V, r.N, r.D]; })).toEqual([166, 95, 0, 71]);
});

test('mode sans spoiler : le club masqué n’a que « Révéler », et sort du total', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: FAVS, spo0: 1, spoiler: { rma: true } } }); await homeReady(page); await force(page);
  await expect(line(page).locator('small')).toHaveText('149 matchs, 87 victoires, 1 titre', { timeout: 20000 });
  await line(page).click();
  await expect(page.locator('#yr .yrbars i')).toHaveCount(9);
  for (let i = 0; i < 7; i++) await next(page);
  await expect(card(page)).toContainText('Résultats masqués');
  await expect(card(page).locator('.yrns')).toHaveCount(0);
  await card(page).locator('[data-act="yr-rev"]').click();
  await expect(card(page)).toContainText('55 matchs joués en 2026');
  await expect(page.locator('#yr .yrbars i')).toHaveCount(11);
});

test('l’image à partager : 1080 × 1350, et l’aperçu quand le système ne partage pas', async ({ page }) => {
  await boot(page); await homeReady(page); await force(page); await ready(page);
  const sz = await page.evaluate(async () => { const y = yrYear(); const bl = await yrDraw(yrItems().map(k => yrOne(k, y)), y, false); const im = await createImageBitmap(bl); return [bl.type, im.width, im.height]; });
  expect(sz).toEqual(['image/png', 1080, 1350]);
  await line(page).click();
  for (let i = 0; i < 10; i++) await next(page);
  await card(page).locator('[data-act="yr-share"]').click();
  await expect(page.locator('#sheet')).toBeVisible();
  await expect(page.locator('#sheet-in h2')).toHaveText('Partager ton année');
  await expect(page.locator('#sheet-in a[download]')).toHaveAttribute('download', 'FanSight-2026.png');
  await expect(page.locator('#yr')).toBeHidden();
});
