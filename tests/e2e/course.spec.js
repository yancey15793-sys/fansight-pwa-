import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady, STORE, FAVS, clubTab, method } from '../support/fixtures.js';

// Demande n° 73, partie 4 (prototype validé le 26 décembre 2026, « Oui ») : la course au titre et au maintien (fonctions `cr…`).
// Ce qui est mathématiquement décidé et les places encore possibles, d'après le classement d'ESPN : football (deux fois le nombre
// d'adversaires) et NBA (82 matchs, au nombre de victoires) ; NFL, NHL, MLB et WNBA : les marques d'ESPN seulement.
// Le Brasileirão du 20 novembre 2026 (fixtures/course) est refait match par match depuis ses vrais résultats chez ESPN.
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'course');
const BSA = JSON.parse(fs.readFileSync(path.join(DIR, 'bresil-2026-11-20.json'), 'utf8'));
// les compétitions, rangées (30 décembre 2026) : une ligne sous le classement de l'accueil, la boîte dans l'onglet Classement de la page complète
const line = page => page.locator('#v-home section[aria-labelledby="lht"] [data-act="lh-go"][data-v="crb"]');
const home = page => page.locator('#page .lhdp section[aria-labelledby="crb"]');
const pg = page => page.locator('#page section[aria-labelledby="crb"]');
const comp = async (page, lk, say) => { await page.evaluate(lk => { if (pgTop()) pgBack(); pickComp(lk); }, lk); await expect(line(page)).toBeVisible({ timeout: 20000 }); if (say) await expect(line(page).locator('small')).toHaveText(say); await line(page).click(); await expect(home(page)).toBeVisible({ timeout: 20000 }); };
const club = async (page, lk, id) => { await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]); await clubTab(page, 'table'); await expect(pg(page)).toBeVisible({ timeout: 20000 }); };
const bresil = async page => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: [...FAVS, 'L:bsa'] } }); await homeReady(page);
  await page.evaluate(en => { const o = D.stand.bsa; D.stand.bsa = { at: now() + 1e12, groups: [{ name: '', entries: en }], season: o && o.season, dyear: 0 }; }, BSA);
};

test('Premier League : la boîte discrète tant que rien n’est décidé, toutes les places dépliées', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await boot(page); await homeReady(page); await comp(page, 'pl', 'Rien n’est encore décidé, il reste 23 matchs');
  await expect(home(page).locator('.bxsub')).toHaveText('Premier League · il reste 23 matchs à chaque club');
  await expect(home(page).locator('.cqq')).toHaveText('Rien n’est encore décidé : le titre, les 4 premiers et le maintien restent ouverts à tous les clubs. Chaque club peut encore finir à n’importe quelle place.');
  await expect(home(page).locator('.cql')).toHaveCount(0);
  await method(home(page)); await expect(home(page).locator('.bxs')).toContainText('Une égalité compte comme une menace');
  await expect(home(page).locator('.bxs')).toContainText('Aucune projection.');
  // sous le classement complet, et plus de boîte dans l'accueil
  expect(await page.evaluate(() => !!(document.querySelector('#page .strow').compareDocumentPosition(document.querySelector('#page section[aria-labelledby="crb"]')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await expect(page.locator('#v-home section[aria-labelledby="crb"]')).toHaveCount(0);
  // déplier : une ligne par club, de la 1re à la 20e place
  await home(page).locator('.cqx').click();
  await expect(home(page).locator('.cqx')).toHaveAttribute('aria-expanded', 'true');
  await expect(home(page).locator('.cqr')).toHaveCount(20);
  await expect(home(page).locator('.cqr.me')).toHaveCount(1); // Liverpool, suivi
  await expect(home(page).locator('.lhleg')).toContainText('Ligue des champions');
  await expect(home(page).locator('.lhleg')).toContainText('Relégation');
  await home(page).locator('.cqx').click();
  await expect(home(page).locator('.cqr')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('Liverpool : sa place, les places encore possibles et les deux écarts, sous le classement', async ({ page }) => {
  await boot(page); await homeReady(page); await club(page, 'pl', '364');
  await expect(pg(page).locator('.cqme b')).toHaveText('4e');
  await expect(pg(page).locator('.cqme')).toContainText('26 points · 23 matchs à jouer, 69 points encore à prendre');
  await expect(pg(page).locator('.cqln')).toHaveText('Places encore possibles : de la 1re à la 20e.');
  await expect(pg(page).locator('.cqq')).toHaveText('Rien n’est encore décidé.');
  await expect(pg(page).locator('.cqgp li')).toHaveText(['À 8 points du 1er, Arsenal', '14 points d’avance sur le 18e, Ipswich, premier relégable']);
  const ts = await page.locator('#page .lbx .bxh h2').allTextContents();
  expect(ts[0]).toBe('La course'); // la première boîte sous le tableau, dans l'onglet Classement
  expect(await page.evaluate(() => !!(document.querySelector('#page .strow').compareDocumentPosition(document.querySelector('#page section[aria-labelledby="crb"]')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
});

test('NBA : par conférence, et les Knicks en matchs de retard', async ({ page }) => {
  await boot(page); await homeReady(page); await comp(page, 'nba');
  await expect(home(page).locator('.cqgn')).toHaveText(['Conférence Est', 'Conférence Ouest'], { ignoreCase: true });
  await expect(home(page).locator('.cqq').first()).toContainText('la 1re place, les 6 premiers et les 10 premiers restent ouverts à toutes les équipes');
  await club(page, 'nba', '18');
  await expect(pg(page).locator('.bxsub')).toHaveText('NBA · Conférence Est');
  await expect(pg(page).locator('.cqme')).toContainText('15 victoires · 55 matchs à jouer');
  await expect(pg(page).locator('.cqgp li')).toHaveText(['4 matchs de retard sur le 1er, Celtics', '1 match d’avance sur le 7e, Magic, premier hors des playoffs directs']);
  await expect(pg(page).locator('.lhleg')).toContainText('Play-in');
});

test('NFL : les qualifiées et les éliminées que marque ESPN, sans calcul', async ({ page }) => {
  await boot(page); await homeReady(page); await comp(page, 'nfl', 'Playoffs : 4 qualifiées, 14 en course et 14 éliminées');
  await expect(home(page).locator('.cqgn')).toHaveText(['AFC', 'NFC']);
  await expect(home(page).locator('.cql').first()).toContainText('Qualifiées : Bills et Jaguars. Encore en course : 6 équipes. Éliminées : 8 équipes.');
  await expect(home(page).locator('.bxs')).toContainText('FanSight ne calcule pas qui en est déjà assuré');
  await expect(home(page).locator('.cqx')).toHaveCount(0);
  await club(page, 'nfl', '23');
  await expect(pg(page).locator('.cqme')).toContainText('8-5-1');
  await expect(pg(page)).toContainText('Encore en course pour les playoffs.');
  await expect(pg(page)).toContainText('Dans la conférence : 2 qualifiées, 6 en course, 8 éliminées.');
});

test('Brasileirão au 20 novembre : le titre entre deux clubs, un relégué, les pastilles des clubs', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await bresil(page); await comp(page, 'bsa', 'Titre : Flamengo et Palmeiras. Maintien : 11 clubs menacés');
  await expect(home(page).locator('.bxsub')).toHaveText('Brasileirão · il reste 3 matchs à la plupart des clubs');
  await expect(home(page).locator('.cqlh b')).toHaveText(['Le titre', 'Le maintien']);
  await expect(home(page).locator('.cql').first()).toContainText('Encore possible pour Flamengo et Palmeiras.');
  await expect(home(page).locator('.cql').nth(1)).toContainText('Relégué : Chapecoense. Maintien assuré : 8 clubs. Encore menacés : 11 clubs.');
  // les cases : une par club, dans l'ordre du classement
  await expect(home(page).locator('.cql').first().locator('.cqs i')).toHaveCount(20);
  await expect(home(page).locator('.cql').nth(1).locator('.cqs i.y')).toHaveCount(8);
  await expect(home(page).locator('.cql').nth(1).locator('.cqs i.n')).toHaveCount(1);
  // Chapecoense n'a plus qu'une place possible
  await home(page).locator('.cqx').click();
  await expect(home(page).locator('.cqr')).toHaveCount(20);
  await expect(home(page).locator('.cqr').last()).toHaveAttribute('aria-label', 'Chapecoense : 20e aujourd’hui, place acquise');
  // Flamengo : de la 1re à la 2e, maintien assuré, le titre pas encore
  await club(page, 'bsa', '819');
  await expect(pg(page).locator('.cqln')).toHaveText('Places encore possibles : de la 1re à la 2e.');
  await expect(pg(page).locator('.cqd span')).toHaveText(['Maintien assuré']);
  await expect(pg(page).locator('.cqgp li').first()).toHaveText('6 points d’avance sur le 2e, Palmeiras');
  // Remo : de la 14e à la 19e, le titre hors de portée, le maintien encore en jeu
  await club(page, 'bsa', '4936');
  await expect(pg(page).locator('.cqln')).toHaveText('Places encore possibles : de la 14e à la 19e.');
  await expect(pg(page).locator('.cqd span')).toHaveText(['Titre hors de portée', 'Maintien encore en jeu']);
  await expect(pg(page).locator('.cqgp li').nth(1)).toHaveText('À 8 points du 16e, Corinthians, dernier non relégable');
  // Chapecoense : relégué
  await club(page, 'bsa', '9318');
  await expect(pg(page).locator('.cqd span.n')).toContainText(['Relégué']);
  expect(errs).toEqual([]);
});

test('le calcul : une égalité compte comme une menace, une saison qui ne colle pas ne dit rien', async ({ page }) => {
  await boot(page); await homeReady(page);
  const r = await page.evaluate(() => {
    const rows = [{ pts: 70, gp: 37 }, { pts: 67, gp: 37 }, { pts: 60, gp: 37 }];
    crCalc(rows, 38, 3);
    const s = rows.map(x => [x.best, x.worst]);
    const fake = n => Array.from({ length: n }, (_, i) => ({ team: { id: String(i + 1), displayName: 'C' + i }, stats: [{ name: 'rank', value: i + 1, displayValue: String(i + 1) }, { name: 'points', value: 40 - i, displayValue: String(40 - i) }, { name: 'gamesPlayed', value: 40, displayValue: '40' }] }));
    return { s, over: crGroup('pl', { name: '', entries: fake(20) }) };
  });
  // le 1er à 70 et le 2e à 67 avec un match à jouer : le 2e peut l'égaler, le titre n'est pas assuré
  expect(r.s).toEqual([[1, 2], [1, 2], [3, 3]]);
  expect(r.over).toBeNull(); // 40 matchs joués sur 38 : rien plutôt que faux
});

test('mode sans spoiler, et pas de boîte en MLS ni en coupe', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: FAVS, spoiler: { pl: true } } }); await homeReady(page);
  // un match de moins de deux jours est masqué : le classement attend d'abord son propre « Révéler »
  await page.evaluate(() => pickComp('pl')); await page.locator('#v-home [data-act="rg-std"]').click();
  await comp(page, 'pl', 'Classement masqué, mode sans spoiler');
  await expect(home(page).locator('.lhempty b')).toHaveText('Classement masqué');
  await expect(home(page).locator('.cqq')).toHaveCount(0);
  await home(page).locator('[data-act="cr-rev"]').click();
  await expect(home(page).locator('.cqq')).toBeVisible();
  const none = await page.evaluate(() => [lhRace('mls'), lhRace('ucl')]);
  expect(none).toEqual(['', '']);
});
