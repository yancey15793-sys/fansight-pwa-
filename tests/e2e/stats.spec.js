import { test, expect, boot, method } from '../support/fixtures.js';

/* Onglet Stats d'un club (demande n° 74, partie 4) : la saison en chiffres (le rang dans le championnat,
   la saison d'avant, la meilleure depuis 2005-06), puis l'évolution saison par saison (une barre ouvre la saison).
   Données : le classement de chaque saison ; en NBA, statistics/byteam (toute la ligue) et teams/{id}/statistics?season= ;
   en football, le calendrier du club et le tableau des scores de chaque mois du championnat. */

async function openStats(page, lk, id, opt) {
  await boot(page, opt);
  await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]);
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="stats"]').click();
  await expect(page.locator('#page svg.stevo, #page .lhempty').first()).toBeVisible({ timeout: 30000 });
}
// toutes les saisons lues : plus de bloc d'attente
async function settled(page) {
  await expect(page.locator('#page .skel')).toHaveCount(0, { timeout: 30000 });
  await method(page.locator('#page section[aria-labelledby="stb"]'));
  await expect(page.locator('#page section[aria-labelledby="stb"] .bxs')).not.toContainText('lecture des saisons passées', { timeout: 30000 });
}
const box = page => page.locator('#page section[aria-labelledby="stb"]');
const evo = page => page.locator('#page section[aria-labelledby="ste"]');
const lab = page => box(page).locator('.strl span');
const str = (page, t) => box(page).locator('.str').filter({ has: page.locator('.strl span', { hasText: new RegExp('^' + t + '$') }) });

test('football : la saison en chiffres, chaque chiffre avec son rang, la saison d’avant et la meilleure', async ({ page }) => {
  await openStats(page, 'pl', '364');
  await settled(page);
  await expect(box(page).locator('h2')).toContainText('La saison en chiffres');
  await expect(lab(page)).toHaveText(['Points par match', 'Buts marqués par match', 'Buts encaissés par match', 'Matchs sans encaisser de but',
    'À domicile', 'À l’extérieur', 'Possession moyenne', 'Tirs par match', 'Tirs cadrés par match', 'Corners par match', 'Fautes par match']);
  await expect(box(page)).toContainText('Calcul FanSight d’après ESPN');
  await expect(box(page).locator('.bxsub')).toHaveText('Premier League · 16 matchs joués · saison en cours');
  await expect(str(page, 'Points par match').locator('.strv')).toHaveText('1,81');
  await expect(str(page, 'Points par match').locator('small')).toHaveText('4e sur 20 · 2025-26 : 1,58 · Meilleure saison depuis 2005-06 : 2,61 (2019-20)');
  await expect(str(page, 'Buts encaissés par match').locator('small')).toHaveText('4e ex aequo sur 20 · 2025-26 : 1,39 · Meilleure saison depuis 2005-06 : 0,58 (2018-19)');
  // d'après les scores des matchs : sans encaisser, domicile et extérieur (V-N-D, points par match)
  await expect(str(page, 'Matchs sans encaisser de but')).toHaveText('Matchs sans encaisser de buten 16 matchs · 2025-26 : 10 en 38 · Meilleure saison depuis 2005-06 : 22 en 38 (2005-06)6');
  await expect(str(page, 'À domicile')).toHaveText('À domicile1,67 point par match · 2025-26 : 10-6-3 · Meilleure saison depuis 2005-06 : 18-1-0 (2019-20)4-3-2');
  await expect(str(page, 'À l’extérieur').locator('.strv')).toHaveText('4-2-1');
  // d'après le tableau des scores de chaque mois : la moyenne des matchs du championnat, le rang seulement
  await expect(str(page, 'Possession moyenne')).toHaveText('Possession moyenne5e sur 2055,3 %');
  await expect(str(page, 'Tirs par match').locator('small')).toHaveText('2e ex aequo sur 20');
  await expect(str(page, 'Fautes par match')).toHaveText('Fautes par match18e sur 2013,4');
});

test('football : l’évolution, la meilleure saison en blanc, une barre ouvre la saison', async ({ page }) => {
  await openStats(page, 'pl', '364');
  await settled(page);
  await expect(evo(page).locator('rect')).toHaveCount(22);
  await expect(evo(page).locator('.stcap')).toHaveText(['La meilleure saison depuis 2005-06 : 2019-20, 99 pts (1er)']);
  await expect(evo(page).locator('rect[data-k="2019"]')).toHaveClass(/stbb/);
  await expect(evo(page).locator('rect[data-k="2026"]')).toHaveClass(/stbc/);
  await method(evo(page)); await expect(evo(page)).toContainText('Calcul FanSight d’après les classements d’ESPN');
  await expect(evo(page).locator('rect.stbb')).toHaveCount(1);
  await expect(evo(page).locator('rect.stbc')).toHaveCount(1);
  await evo(page).locator('rect[data-k="2019"]').click();
  await expect(page.locator('#page .ssh .eyebrow')).toHaveText('Saison 2019-20');
});

test('NBA : le pourcentage de victoires, les chiffres de jeu rangés parmi les 30 clubs', async ({ page }) => {
  await openStats(page, 'nba', '18');
  await settled(page);
  await expect(box(page).locator('.bxsub')).toHaveText('NBA · Conférence Est · 31 matchs joués · saison en cours');
  await expect(lab(page)).toHaveText(['% de victoires', 'Points marqués par match', 'Points encaissés par match', 'À domicile', 'À l’extérieur',
    '% aux tirs', '% à 3 points', 'Paniers à 3 points par match', 'Rebonds par match', 'Passes décisives par match', 'Interceptions par match', 'Balles perdues par match']);
  await expect(str(page, '% de victoires')).toHaveText('% de victoires17e ex aequo sur 30 · 2025-26 : .646 · Meilleure saison depuis 2005-06 : .659 (2012-13).484');
  await expect(str(page, '% aux tirs')).toHaveText('% aux tirs25e sur 30 · 2025-26 : 47,8 % · Meilleure saison depuis 2005-06 : 48,6 % (2024-25)44,8 %');
  // mieux que toutes les saisons finies : dit autrement, jamais « record »
  await expect(str(page, 'Paniers à 3 points par match').locator('small')).toHaveText('8e ex aequo sur 30 · 2025-26 : 14,2 · Mieux que toutes les saisons depuis 2005-06 (la meilleure : 14,2 en 2025-26)');
  // le moins est le mieux
  await expect(str(page, 'Balles perdues par match').locator('small')).toHaveText('5e sur 30 · 2025-26 : 12,8 · Meilleure saison depuis 2005-06 : 11,6 (2012-13)');
  await expect(box(page).locator('.bxs')).toContainText('Les chiffres de jeu : la saison régulière.');
  await expect(evo(page).locator('.stcap')).toHaveText(['La meilleure saison depuis 2005-06 : 2012-13, .659 (2e)']);
});

test('un club monté depuis : les saisons dans une autre division en barres claires', async ({ page }) => {
  await openStats(page, 'pl', '357');
  await expect(evo(page).locator('rect.stbo')).toHaveCount(13);
  await expect(evo(page).locator('.stcap')).toHaveText(['La meilleure saison depuis 2005-06 : 2024-25, 100 pts (1er en Championship)', 'Barres claires : une saison dans une autre division.']);
  await expect(evo(page).locator('rect[data-k="2019"] title')).toHaveText('2019-20 : 93 pts, 1er en Championship');
});

test('mode sans spoiler : les chiffres de la saison en cours masqués, l’évolution sans elle', async ({ page }) => {
  await openStats(page, 'pl', '364', { store: { onboarded: true, spo0: 1, spoiler: { pl: true } } });
  await expect(box(page).locator('.lhempty b')).toHaveText('Statistiques masquées');
  await expect(box(page).locator('.str')).toHaveCount(0);
  await expect(evo(page).locator('rect.stbc')).toHaveCount(0);
  await expect(evo(page).locator('rect[data-k="2026"]')).toHaveCount(0);
});

for (const w of [320, 390]) {
  test(`stats à ${w} px : rien ne déborde, aucun chiffre coupé`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 760 });
    await openStats(page, 'pl', '364');
    await settled(page);
    const r = await page.evaluate(() => ({ over: $('#page').scrollWidth - $('#page').clientWidth,
      cut: $$('#page .strl span, #page .strl small, #page .strv, #page .stcap').filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) }));
    expect(r.over).toBeLessThanOrEqual(0);
    expect(r.cut).toEqual([]);
  });
}
