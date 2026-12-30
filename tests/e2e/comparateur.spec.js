import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Demande n° 72, partie 6 (prototype validé le 26 décembre 2026, « Oui et n'oublie pas le côté ludique ») : le comparateur.
// Deux clubs, deux équipes ou deux joueurs face à face (entrée `kind: 'duel'`, fonctions `du…`), le jeu « Devine qui est devant ».
// Réponses ESPN enregistrées le 26 décembre 2026 : Liverpool–Manchester United, Knicks–Celtics, Brunson–Mitchell.
const store = fav => ({ onboarded: true, fav });
const box = (page, id) => page.locator(`#page section[aria-labelledby="${id}"]`);
const duel = async (page, w, la, a, lb, b) => {
  await page.evaluate(([w, la, a, lb, b]) => pgPush({ kind: 'duel', w, la, a, lb, b, tab: 'res', qz: null }), [w, la, a, lb, b]);
  await expect(page.locator('#page .duhd')).toBeVisible({ timeout: 15000 });
};

test('depuis la page du club : la ligne, la feuille (tes clubs, puis la ligue) et la page face à face', async ({ page }) => {
  await boot(page, { store: store(['C:liv', 'C:nyk', 'L:pl', 'L:nba']) }); await homeReady(page);
  await page.evaluate(() => openTeam('pl', '364'));
  const go = page.locator('#page section[aria-labelledby="plb"] [data-act="du-pick"]'); // « Pour aller plus loin »
  await expect(go).toHaveText('Comparer avec un autre club', { timeout: 15000 });
  await go.click();
  const sh = page.locator('#sheet');
  await expect(sh.locator('h2')).toHaveText('Comparer avec…');
  await expect(sh.locator('.eyebrow').first()).toHaveText('Premier League');
  await expect(sh.locator('[data-act="du-go"][data-id="364"]')).toHaveCount(0); // pas lui-même
  await expect(sh.locator('[data-act="du-go"][data-lk="nba"]')).toHaveCount(0); // pas un autre sport
  await sh.locator('[data-act="du-go"][data-id="360"]').click();
  await expect(page.locator('#page .duhd .dunm')).toHaveText(['Liverpool', 'Manchester United'], { timeout: 15000 });
  await expect(page.locator('#page .duhd .eyebrow')).toHaveText('Premier League');
  await expect(page.locator('#page .pgt')).toHaveText('Liverpool – Man United');
});

test('deux clubs de football : la saison, le calcul FanSight par match, la forme et les confrontations', async ({ page }) => {
  await boot(page, { store: store(['C:liv', 'L:pl']) }); await homeReady(page);
  await duel(page, 't', 'pl', '364', 'pl', '360');
  const sa = box(page, 'dusa');
  await expect(sa).toBeVisible({ timeout: 15000 });
  await expect(sa.locator('.dulab')).toContainText(['Classement', 'Points', 'Matchs joués', 'Victoires', 'Nuls', 'Défaites']);
  await expect(sa).toContainText('D’après le classement d’ESPN');
  // la meilleure valeur dans l'accent, de son côté
  expect(await sa.locator('.dur.wa, .dur.wb').count()).toBeGreaterThan(3);
  const fc = box(page, 'dufc');
  await expect(fc.locator('.dulab')).toContainText(['Buts marqués par match', 'Buts encaissés par match']);
  await expect(fc).toContainText('Calcul FanSight');
  await expect(box(page, 'dufo').locator('.duf')).toHaveCount(10, { timeout: 15000 });
  const h2 = box(page, 'duh2');
  await expect(h2.locator('.duhn')).toHaveCount(3, { timeout: 20000 }); // victoires, nuls, victoires
  await expect(h2).toContainText(/\d+ rencontres depuis 20\d\d/);
  await expect(h2).toContainText('matchs amicaux écartés');
  expect(await h2.locator('.dum').count()).toBeGreaterThan(0);
});

test('deux équipes NBA : les statistiques d’ESPN, les confrontations playoffs compris, l’inversion des côtés', async ({ page }) => {
  await boot(page, { store: store(['C:nyk', 'L:nba']) }); await homeReady(page);
  await duel(page, 't', 'nba', '18', 'nba', '2');
  await expect(box(page, 'dusa').locator('.dulab')).toContainText(['Rang dans sa conférence', 'Bilan', 'À domicile', 'À l’extérieur'], { timeout: 15000 });
  await expect(box(page, 'dust')).toBeVisible({ timeout: 15000 });
  const h2 = box(page, 'duh2');
  await expect(h2.locator('.duhn')).toHaveCount(2, { timeout: 20000 }); // pas de nul en NBA
  await expect(h2).toContainText('playoffs compris');
  const a0 = (await page.locator('#page .duhd .dunm').allTextContents()).join('|');
  await page.locator('#page [data-act="du-sw"]').click();
  await expect(page.locator('#page .duhd .dunm')).toHaveText(a0.split('|').reverse());
});

test('le jeu « Devine qui est devant » : les « ? », la coche ou la croix, le compte, la fin et « Arrêter »', async ({ page }) => {
  await boot(page, { store: store(['C:nyk', 'L:nba']) }); await homeReady(page);
  await duel(page, 't', 'nba', '18', 'nba', '2');
  await expect(box(page, 'dusa')).toBeVisible({ timeout: 15000 });
  await page.locator('#page [data-act="du-qz"]').click();
  const pill = page.locator('#page .duqs');
  await expect(pill).toContainText('Bien vu : 0 sur 0');
  const asks = page.locator('#page .dur.ask');
  const n = await asks.count(); expect(n).toBeGreaterThan(4);
  await asks.first().locator('.duq.a').click();
  await expect(page.locator('#page .dumk')).toHaveCount(1);
  await expect(pill).toContainText(/Bien vu : [01] sur 1 · encore \d+/);
  while (await asks.count()) await asks.first().locator('.duq.b').click();
  await expect(pill).toContainText(/Partie finie : \d+ bonnes? réponses? sur \d+/);
  await page.locator('#page [data-act="du-qr"]').click(); // Rejouer : tout redevient « ? »
  await expect(pill).toContainText('Bien vu : 0 sur 0');
  await expect(asks).toHaveCount(n);
  await page.locator('#page [data-act="du-qx"]').click();
  await expect(pill).toHaveCount(0);
  await expect(page.locator('#page .dumk')).toHaveCount(0);
  await expect(page.locator('#page [data-act="du-qz"]')).toBeVisible();
});

test('deux joueurs : un club puis son effectif, la saison avec le rang, la carrière et la fiche', async ({ page }) => {
  await boot(page, { store: store(['C:nyk', 'L:nba']) }); await homeReady(page);
  await page.evaluate(() => openAth('nba', '3934672'));
  const go = box(page, 'plb').locator('[data-act="du-pick"]');
  await expect(go).toHaveText('Le comparerAvec un autre joueur', { timeout: 15000 });
  await go.click();
  const sh = page.locator('#sheet');
  await expect(sh).toContainText('Choisis son club, puis le joueur.');
  await expect(sh.locator('.eyebrow').first()).toHaveText('Son club');
  await sh.locator('[data-act="du-pc"][data-id="5"]').click(); // Cavaliers
  await expect(sh.locator('h2')).toHaveText('Choisis un joueur');
  await sh.locator('[data-act="du-go"][data-id="3908809"]').click({ timeout: 15000 });
  await expect(page.locator('#page .duhd.ath .dunm')).toHaveText(['Jalen Brunson', 'Donovan Mitchell'], { timeout: 15000 });
  await expect(box(page, 'dups')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#page .pgbody')).toContainText('Carrière');
  await expect(box(page, 'dupf')).toContainText('Taille');
});

test('mode sans spoiler : la forme et les confrontations restent cachées jusqu’à « Révéler »', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:liv', 'L:pl'], spoiler: { pl: true } } }); await homeReady(page);
  await duel(page, 't', 'pl', '364', 'pl', '360');
  await expect(box(page, 'dufo')).toContainText('Résultats masqués', { timeout: 15000 });
  await expect(box(page, 'duh2')).toHaveCount(0);
  await page.locator('#page [data-act="du-rev"]').click();
  await expect(box(page, 'duh2')).toBeVisible({ timeout: 20000 });
});
