import { test, expect, boot, homeReady, FAVS, method } from '../support/fixtures.js';

// Demande n° 72, partie 7 (prototype validé le 26 décembre 2026, « Oui, je valide, passe à l'intégration ») : la semaine du club.
// « Sa semaine » dans l'Aperçu du club toute la semaine, « Ta semaine » dans Pour toi le lundi et le mardi (fonctions `wk…`), une ligne par club depuis l'audit du 29 décembre 2026.
// L'horloge des tests est au jeudi 17 décembre 2026 : la semaine racontée va du lundi 7 au dimanche 13 décembre.
// Réponses ESPN enregistrées le 26 décembre 2026 (calendriers de toutes les compétitions, résumés des matchs de la semaine).
const week = page => page.locator('#page section[aria-labelledby="wkb"]');
const club = async (page, lk, id) => { await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]); const b = week(page).locator('button.cgl'); await expect(b).toBeVisible({ timeout: 15000 }); await expect(week(page).locator('.wkh, .bxsub')).toHaveCount(0); await b.click(); await expect(b).toHaveAttribute('aria-expanded', 'true'); };
// depuis le 31 décembre 2026 (« Le fil d'un club ») : une ligne sous la forme, le bilan de la semaine ; tout le détail se déplie d'un toucher (`club` l'ouvre)
const MON30 = Date.parse('2026-11-30T04:00:00Z'), MON7 = Date.parse('2026-12-07T04:00:00Z'); // lundis à 0 h en Guadeloupe

test('Liverpool : Sa semaine sous la forme, la phrase FanSight, toutes les compétitions, le classement et le prochain match', async ({ page }) => {
  await boot(page); await homeReady(page);
  await club(page, 'pl', '364');
  const w = week(page);
  await expect(w.locator('h2')).toHaveText('Sa semaine');
  await expect(w.locator('.bxsub')).toHaveText('Du 7 au 13 décembre');
  // juste après la forme, le bilan sur la ligne
  await expect(w.locator('button.cgl')).toHaveText('Sa semaine, 1 nul et 1 défaite');
  const titles = await page.locator('#page .lbx h2').allTextContents();
  expect(titles[titles.indexOf('Sa semaine') - 1]).toBe('Forme');
  await expect(w.locator('.wkln')).toHaveText('1 nul et 1 défaite, 1 point sur 3 en Premier League. Liverpool est 4e de Premier League.');
  // les résultats, Ligue des champions comprise ; le prochain match et son diffuseur
  const res = w.locator('.wkh', { hasText: 'Les résultats' }).locator('xpath=following-sibling::div[1]');
  await expect(res.locator('[data-act="match"]')).toHaveCount(2);
  await expect(res).toContainText('Ligue des champions');
  await expect(res).toContainText('Leeds');
  // le prochain match et son diffuseur sont déjà en tête de page : la semaine ne les répète pas
  await expect(w.locator('.wkh')).toContainText(['Les résultats', 'Le classement']); await expect(w).not.toContainText('Prochain match');
  await expect(page.locator('#page section[aria-labelledby="tnx"]')).toContainText('Sur Canal+.');
  await expect(w.locator('.lhr.me, .strow.me, .me').first()).toContainText('Liverpool');
  await expect(w.locator('.wknr')).toHaveText('Pas de flèche cette fois : l’app n’a pas vu le classement avant la semaine.');
  await method(w); await expect(w.locator('.bxs')).toContainText('Calcul FanSight');
  // le rang vu est gardé sur l'appareil, avec son heure
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.wkr')));
  expect(st['soccer:364'][0][0]).toBe(4);
  // une ligne ouvre son match
  await res.locator('[data-act="match"]').first().click();
  await expect(page.locator('#match')).toBeVisible();
});

test('la flèche : le rang vu avant le premier match de championnat de la semaine ; une donnée abîmée est écartée', async ({ page }) => {
  const wkr = { 'soccer:364': [[9, MON30 + 3600e3], [6, MON7 + 8 * 3600e3], ['x', 1]], 'pas une clé': [[1, 1]], 'soccer:86': 'abîmé' };
  await boot(page, { ls: { 'sifflet.wkr': wkr } }); await homeReady(page);
  await club(page, 'pl', '364');
  const w = week(page);
  await expect(w.locator('.wkln')).toHaveText('1 nul et 1 défaite, 1 point sur 3 en Premier League. Liverpool passe de la 6e à la 4e place.');
  await expect(w.locator('.wkmv.up')).toHaveText('Gagne 2 places');
  await expect(w.locator('.wknr')).toHaveCount(0);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.wkr')));
  expect(st['pas une clé']).toBeUndefined(); expect(Array.isArray(st['soccer:86'])).toBe(true); // refait d'après le classement lu
  expect(st['soccer:364'].map(x => x[0])).toEqual([9, 6, 4]);
});

test('Knicks : la ville dans la phrase, le classement « aujourd’hui » après de nouveaux matchs, le meilleur marqueur de chaque match', async ({ page }) => {
  await boot(page); await homeReady(page);
  await club(page, 'nba', '18');
  const w = week(page);
  // les Knicks ont rejoué depuis : ni rang ni bilan de la saison dans la phrase, qui ne parlerait plus de cette semaine
  await expect(w.locator('button.cgl')).toHaveText('Sa semaine, 1 victoire et 1 défaite'); await expect(w.locator('.wkln')).toHaveCount(0); // la phrase n'en dirait pas plus que la ligne
  await expect(w.locator('.wkh.sp span')).toHaveText('Le classement aujourd’hui · Conférence Est');
  await expect(w.locator('.wkh')).toContainText(['Meilleur marqueur de chaque match']);
  await expect(w.locator('.wksr')).toHaveCount(2);
  await expect(w.locator('.wksr').first()).toContainText('K. Towns');
  await expect(w.locator('.wksr').first()).toContainText('33 pts, 10 reb, 6 pd');
  await expect(w.locator('.wksr small').first()).toHaveText('contre Charlotte Hornets (E)');
  await expect(page.locator('#page section[aria-labelledby="tnx"]')).toContainText('Sur beIN Sports et NBA League Pass.');
});

test('Real Madrid : les buteurs de la semaine, un joueur sur une seule ligne, ses penaltys dits', async ({ page }) => {
  await boot(page); await homeReady(page);
  await club(page, 'll', '86');
  const w = week(page);
  await expect(w.locator('.wkln')).toContainText('2 victoires, 3 points sur 3 en Liga.');
  await expect(w.locator('.wkh')).toContainText(['Les buteurs']);
  const mb = w.locator('.wksr', { hasText: 'Mbappé' });
  await expect(mb).toHaveCount(1);
  await expect(mb.locator('span')).toHaveText('3 buts, dont 1 sur penalty');
  await expect(w.locator('.wksr b').first()).toHaveText('Kylian Mbappé');
});

test('Pour toi : « Ta semaine » seulement le lundi et le mardi, une ligne par club, le détail d’un geste', async ({ page }) => {
  await boot(page); await homeReady(page);
  // jeudi : pas de boîte ; les bornes de la semaine à l'heure de l'appareil
  await expect(page.locator('#v-home [data-g="sem"]')).toHaveCount(0);
  const b = await page.evaluate(() => [wkBounds(Date.parse('2026-12-21T04:30:00Z')), wkBounds(Date.parse('2026-12-21T03:59:00Z')), wkLab(...wkBounds(Date.parse('2026-12-02T12:00:00Z')))]);
  expect(b[0]).toEqual([Date.parse('2026-12-14T04:00:00Z'), Date.parse('2026-12-21T04:00:00Z')]); // lundi 0 h 30
  expect(b[1]).toEqual([Date.parse('2026-12-07T04:00:00Z'), Date.parse('2026-12-14T04:00:00Z')]); // dimanche 23 h 59
  expect(b[2]).toBe('Du 23 au 29 novembre');
  await page.evaluate(() => { UI.wkForce = true; renderHome(); });
  const box = page.locator('#v-home [data-g="sem"]'), row = k => box.locator('.wkr', { has: page.locator(`[data-k="${k}"][data-act="wk-o"]`) }), hd = k => row(k).locator('.srh');
  await expect(box.locator('.pfl0 b')).toHaveText('Ta semaine');
  await expect(box.locator('.pfl0 small')).toHaveText('Du 7 au 13 décembre');
  await expect(box.locator('.srt b')).toHaveText(['Liverpool', 'New York Knicks', 'Real Madrid']);
  // d'un coup d'œil : les résultats, le rang et le prochain match de chaque club
  await expect(hd('liv').locator('.wkc')).toHaveAttribute('aria-label', '1 nul, 1 défaite', { timeout: 15000 }); await expect(hd('liv')).toContainText('4e'); await expect(hd('liv').locator('small').last()).toContainText('à domicile');
  await expect(hd('nyk').locator('.wkc')).toHaveAttribute('aria-label', '1 victoire, 1 défaite'); await expect(hd('rma').locator('.wkc i')).toHaveText(['V', 'V']);
  // au bas du fil
  expect(await page.$$eval('#v-home .pff .pfg', a => a.at(-1).dataset.g)).toBe('sem');
  // un geste déplie la semaine du club, un seul à la fois, et le bouton touché garde sa place
  await expect(box.locator('.wkin')).toHaveCount(0);
  await hd('nyk').click(); await expect(hd('nyk')).toHaveAttribute('aria-expanded', 'true'); await expect(hd('nyk')).toBeFocused(); await expect(row('nyk').locator('.wkln')).toHaveText('1 victoire et 1 défaite.');
  await hd('rma').click(); await expect(box.locator('.wkin')).toHaveCount(1); await expect(hd('nyk')).toHaveAttribute('aria-expanded', 'false');
  await row('rma').locator('[data-act="wk-club"]').click();
  await expect(page.locator('#page .pgt')).toHaveText('Real Madrid');
});

test('mode sans spoiler : la semaine d’un club masqué reste cachée jusqu’à « Révéler »', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: FAVS, spo0: 1, spoiler: { liv: true } } }); await homeReady(page);
  await club(page, 'nba', '18'); // un club non masqué : rien de caché
  await expect(week(page).locator('.lhempty')).toHaveCount(0);
  await page.evaluate(() => { while (PG.stack.length) pgBack(); });
  await club(page, 'pl', '364');
  const w = week(page); await expect(w.locator('button.cgl')).toHaveText('Sa semaine');
  await expect(w.locator('.lhempty b')).toHaveText('Résultats masqués', { timeout: 15000 });
  await expect(w.locator('.wkln')).toHaveCount(0);
  await expect(w).not.toContainText('Leeds');
  await expect(w.locator('.wkh')).toHaveCount(0);
  await w.locator('[data-act="wk-rev"]').click();
  await expect(w.locator('.wkln')).toContainText('1 nul et 1 défaite');
});
