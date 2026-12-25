import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Palmarès de la Formule 1 (demande n° 71) : les champions et vice-champions du monde d'après le classement final de chaque
// saison chez ESPN (table de l'app, 1950 à 2026), les titres des constructeurs d'après la liste officielle de la FIA jusqu'en 2007
// puis ESPN. Données F1 enregistrées le 23 décembre 2026 (saison 2026 terminée).
const f1Ready = page => page.waitForFunction(() => F1.ok && F1.dr.length && F1.ct.length && !F1.p, null, { timeout: 15000 });
const tabs = page => page.locator('#page nav.tabs button');
const boot1 = async page => { await boot(page, { store: { onboarded: true, spo0: 1, fav: ['L:f1'] } }); await homeReady(page); await page.evaluate(() => f1Load(true)); await f1Ready(page); };
const openDr = (page, n) => page.evaluate(n => openTeam('f1', F1.dr.find(d => d.name === n).id), n);
const openCt = (page, n) => page.evaluate(n => openTeam('f1', 't' + F1.ct.find(t => t.name === n).id), n);
const palm = page => page.locator('#page section[aria-labelledby="f1pm"]');

test('un pilote : champion et vice-champion du monde, les années en pastilles, la source', async ({ page }) => {
  await boot1(page); await openDr(page, 'Lewis Hamilton');
  await expect(tabs(page)).toHaveText(['Aperçu', 'Résultats', 'Actus', 'Palmarès']);
  await tabs(page).last().click();
  const b = palm(page);
  await expect(b.locator('h2')).toHaveText('Palmarès');
  await expect(b.locator('.xifm')).toHaveText('7 titres');
  await expect(b.locator('.pmr b')).toHaveText(['Champion du monde', 'Vice-champion du monde']);
  await expect(b.locator('.pmn')).toHaveText(['7', '3']);
  await expect(b.locator('.pmr').first().locator('.pmy span')).toHaveText(['2020', '2019', '2018', '2017', '2015', '2014']);
  await b.locator('.pmmo').click();
  await expect(palm(page).locator('.pmr').first().locator('.pmy span')).toHaveText(['2020', '2019', '2018', '2017', '2015', '2014', '2008']);
  await expect(palm(page).locator('.pmr').nth(1).locator('.pmy span')).toHaveText(['2021', '2016', '2007']);
  await expect(palm(page).locator('.pmlg img').first()).toHaveAttribute('src', /leagues\/500\/f1\.png/);
  await expect(palm(page)).toContainText('D’après le classement final de chaque saison chez ESPN, depuis 1950.');
  // un pilote sans titre ni deuxième place : pas d'onglet
  await openDr(page, 'Alexander Albon');
  await expect(tabs(page)).toHaveText(['Aperçu', 'Résultats', 'Actus']);
});

test('une écurie : les titres des constructeurs, liste de la FIA puis ESPN, l’ancien nom dit', async ({ page }) => {
  await boot1(page); await openCt(page, 'Ferrari');
  await expect(tabs(page)).toHaveText(['Aperçu', 'Actus', 'Palmarès']);
  await tabs(page).last().click();
  await expect(palm(page).locator('.xifm')).toHaveText('16 titres');
  await expect(palm(page).locator('.pmr b')).toHaveText(['Champion du monde des constructeurs']);
  await palm(page).locator('.pmmo').click();
  await expect(palm(page).locator('.pmy span')).toHaveText(['2008', '2007', '2004', '2003', '2002', '2001', '2000', '1999', '1983', '1982', '1979', '1977', '1976', '1975', '1964', '1961']);
  await expect(palm(page)).toContainText('la liste officielle de la FIA');
  await openCt(page, 'McLaren'); await tabs(page).last().click();
  await expect(palm(page).locator('.xifm')).toHaveText('10 titres');
  await openCt(page, 'Alpine'); await tabs(page).last().click();
  await expect(palm(page).locator('.pmy span')).toHaveText(['2006', '2005']);
  await expect(palm(page)).toContainText('En 2005 et 2006 sous le nom Renault.');
  // une écurie sans titre : pas d'onglet
  await openCt(page, 'Haas');
  await expect(tabs(page)).toHaveText(['Aperçu', 'Actus']);
});

test('une saison terminée après la table s’ajoute d’après le classement chargé, pas avant la dernière course', async ({ page }) => {
  await boot1(page);
  const r = await page.evaluate(() => {
    const sy = F1.sy, gp = F1.gp; const d0 = F1.dr[0].id, d1 = F1.dr[1].id, c0 = F1.ct[0].id; const out = {};
    F1.sy = 2027; const last = { year: 2027, cx: false, race: { done: false, cx: false } }; F1.gp = [{ year: 2027, cx: false, race: { done: true, cx: false } }, last];
    out.before = f1Champs().d.slice(-1)[0][0];
    last.race.done = true; const c = f1Champs();
    out.after = c.d.slice(-1)[0]; out.vice = c.v.slice(-1)[0]; out.ct = c.c.slice(-1)[0]; out.ids = [d0, d1, c0];
    F1.sy = sy; F1.gp = gp; return out; });
  expect(r.before).toBe(2026);
  expect(r.after).toEqual([2027, r.ids[0]]);
  expect(r.vice).toEqual([2027, r.ids[1]]);
  expect(r.ct).toEqual([2027, r.ids[2]]);
});
