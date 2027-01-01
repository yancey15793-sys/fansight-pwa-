import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Tournois de 2027 et sélections des Antilles (n° 12 et 11 de la liste du 28 décembre 2026) : cinq compétitions de sélections,
// la page d'une sélection rangée par année civile et limitée à sa confédération, les quatre sélections des Antilles et de Guyane
// proposées dans les premiers pas. Données enregistrées le 29 décembre 2026 (horloge des tests : 17 décembre).
const CMP = ['L:pl', 'L:can', 'L:asc', 'L:gold', 'L:cnl', 'L:wwc'];
const store = (fav = CMP) => ({ onboarded: true, spo0: 1, fav });
const open = async (page, k) => { await page.evaluate(k => pickComp(k), k); await expect(page.locator('#v-home .lhh h1')).toBeVisible(); };
const table = page => page.locator('section[aria-labelledby="lht"]');
const aff = page => page.locator('#v-home .lcf');
const team = async (page, lk, id) => { await page.evaluate(([l, i]) => openTeam(l, i), [lk, id]); await expect(page.locator('#page .pgid h1')).toBeVisible(); };
const notCut = (page, sel) => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()), sel);

test('Ligue des nations de la Concacaf : trois ligues, la Guadeloupe deuxième de la Ligue B, groupe B', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'cnl');
  await expect(page.locator('#v-home .lhh')).toContainText(/édition 2026.27/, { timeout: 15000 });
  await expect(page.locator('#lhm')).toHaveText('Demi-finales', { timeout: 15000 });
  await expect(aff(page).locator('> .pfg .pfm')).toContainText('Canada');
  const tb = table(page);
  await expect(tb.locator('.lhseg').first().locator('button')).toHaveText(['Ligue A', 'Ligue B', 'Ligue C'], { timeout: 15000 });
  await tb.locator('.lhseg button', { hasText: 'Ligue B' }).click();
  await tb.locator('.lhseg').nth(1).locator('button', { hasText: /^B$/ }).click();
  await expect(tb.locator('.lcrw:not(.hd)')).toHaveCount(4);
  await expect(tb.locator('.lcrw:not(.hd)').nth(1)).toContainText('Guadeloupe');
  await expect(tb.locator('.cgz').filter({ hasText: 'Relégation en Ligue C' })).toHaveCount(1);
});

test('Coupe du monde féminine : 2027, huit groupes, noms en français ; l’accent du titre ne touche pas la ligne du dessus', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'wwc');
  await expect(page.locator('#v-home .lhh')).toContainText('édition 2027', { timeout: 15000 });
  await expect(page.locator('#lhm')).toHaveText('Phase de groupes', { timeout: 15000 });
  await expect(table(page).locator('.lcsg button')).toHaveText(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], { timeout: 15000 });
  await expect(page.locator('section[aria-labelledby="lhc"]')).toContainText('Allemagne');
  // trouver et mesurer le titre d'un seul coup : si la page se redessine entre les deux, un titre retiré n'a plus de style (NaN)
  const r = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('#v-home .lhh h1')); return parseFloat(c.lineHeight) / parseFloat(c.fontSize); });
  expect(r).toBeGreaterThan(1.1);
});

test('Coupe d’Afrique et Gold Cup : l’édition 2025, une finale a un vainqueur', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'can');
  await expect(page.locator('#v-home .lhh')).toContainText('édition 2025', { timeout: 15000 });
  await expect(page.locator('#lhm')).toHaveText('Finale', { timeout: 15000 });
  await expect(aff(page)).toContainText('Sénégal vainqueur après prolongation');
  await expect(table(page).locator('.lcsg button')).toHaveText(['A', 'B', 'C', 'D', 'E', 'F'], { timeout: 15000 });
  await open(page, 'gold');
  await expect(page.locator('#lhm')).toHaveText('Finale', { timeout: 15000 });
  await expect(aff(page).locator('> .pfg .pfm')).toContainText('Mexique');
});

test('Coupe d’Asie : tout le tour est reporté, l’app le dit ; aucune sélection « À déterminer »', async ({ page }) => {
  await boot(page, { store: store() }); await homeReady(page); await open(page, 'asc');
  await expect(page.locator('#lhm')).toHaveText('Phase de groupes', { timeout: 15000 });
  await expect(aff(page).locator('.lcj p')).toContainText('Reporté, prévu');
  await expect(aff(page)).toContainText('Tour reporté');
  await expect(aff(page)).toContainText('ESPN n’a pas encore les nouvelles dates.');
  const cl = page.locator('section[aria-labelledby="lhc"]');
  await expect(cl).toContainText('Japon', { timeout: 15000 });
  await expect(cl).not.toContainText(/déterminer|TBD/);
});

test('Guadeloupe : rang du groupe, matchs par année civile, seulement les compétitions de la Concacaf', async ({ page }) => {
  const urls = []; page.on('request', r => urls.push(decodeURIComponent(r.url())));
  await boot(page, { store: store(['L:pl']) }); await homeReady(page); await team(page, 'cnl', '7657');
  await expect(page.locator('#page .pgstats')).toContainText(/2e\s*du groupe/, { timeout: 15000 });
  await page.locator('#page .tabs button', { hasText: 'Matchs' }).click();
  await expect(page.locator('#page .tssum')).toContainText('6 matchs joués · 3 victoires, 1 nul, 2 défaites', { timeout: 15000 });
  await expect(page.locator('#page .tsb[data-g="ts"]')).toHaveText('2026');
  await page.locator('#page .tsb[data-g="ts"]').click();
  await expect(page.locator('#cmenu')).toHaveAttribute('aria-label', 'Année');
  await expect(page.locator('#cmenu [aria-checked="true"]')).toContainText('Cette année');
  await page.locator('#cmenu [data-k="2025"]').click();
  await expect(page.locator('#page .tssum')).toContainText('5 matchs joués', { timeout: 15000 }); // Gold Cup et ses éliminatoires, pas les 25 derniers matchs
  await expect(page.locator('#page')).toContainText('Juin 2025');
  await page.locator('#page .tsb[data-g="tsf"]').click();
  await expect(page.locator('#cmenu')).toContainText('Éliminatoires de la Gold Cup');
  await page.keyboard.press('Escape');
  const own = urls.filter(u => /teams\/7657/.test(u)); expect(own.length).toBeGreaterThan(0);
  expect(own.filter(u => /soccer\/(uefa|caf|afc|conmebol\.worldq|fifa\.wwc)/.test(u))).toEqual([]);
});

test('France féminine : page à part, sans bilan 0-0-0, ses compétitions en français', async ({ page }) => {
  await boot(page, { store: store(['L:pl']) }); await homeReady(page); await team(page, 'wwc', '2755');
  await expect(page.locator('#page .ntl').first()).toContainText('Ligue des nations féminine 2027', { timeout: 15000 }); // la compétition en cours d'abord (29 décembre 2026)
  await expect(page.locator('#page')).toContainText('Autriche');
  await expect(page.locator('#page .pgid').locator('..')).not.toContainText('0-0-0');
  await page.locator('#page .tabs button', { hasText: 'Matchs' }).click();
  await expect(page.locator('#page .tsb[data-g="ts"]')).toHaveText('2026 et 2027', { timeout: 15000 });
  await page.locator('#page .tsb[data-g="tsf"]').click();
  await expect(page.locator('#cmenu')).toContainText('Tournois et Ligues des nations');
  await expect(page.locator('#cmenu')).toContainText('Éliminatoires du Mondial féminin, Europe');
  expect(await page.evaluate(() => teamEntry('wwc', { id: '2755', displayName: 'France', abbreviation: 'FRA' }).e.name)).toBe('France (F)');
});

test('premiers pas aux Antilles : quatre sélections proposées, la Guadeloupe arrive dans le rail', async ({ page }) => {
  await boot(page, { store: store(['C:psg', 'L:pl']) }); await homeReady(page);
  await page.evaluate(() => obOpen(true));
  await expect(page.locator('#onb .ob-sec', { hasText: 'Les sélections des Antilles et de Guyane' })).toHaveCount(1);
  for (const n of ['Guadeloupe', 'Martinique', 'Guyane', 'Saint-Martin']) await expect(page.locator('#onb .ob-row b', { hasText: new RegExp('^' + n + '$') })).toHaveCount(1);
  await page.locator('#onb .ob-row', { hasText: 'Guadeloupe' }).click();
  await page.locator('#onb button', { hasText: 'Continuer' }).click();
  await page.evaluate(() => { if (document.getElementById('onb').classList.contains('on')) obFinish(true); });
  await expect(page.locator('#v-home .rail')).toContainText('Guadeloupe');
  await expect(page.locator('#v-home .rail')).toContainText('Paris SG');
});

test.describe('ailleurs', () => {
  test.use({ timezoneId: 'Europe/Paris' });
  test('premiers pas à l’heure de Paris : pas de section, mais la recherche trouve la Martinique', async ({ page }) => {
    await boot(page, { store: store(['L:pl']) }); await homeReady(page);
    await page.evaluate(() => obOpen(true));
    await expect(page.locator('#onb')).toContainText('Clubs populaires');
    await expect(page.locator('#onb')).not.toContainText('Antilles');
    await page.locator('#obq').fill('martin');
    await expect(page.locator('#onb .ob-row b', { hasText: 'Martinique' })).toHaveCount(1);
  });
});

for (const w of [320, 390]) test(`tournois à ${w} px : aucun nom coupé, rien ne déborde`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 760 });
  await boot(page, { store: store() }); await homeReady(page);
  for (const k of ['cnl', 'wwc', 'asc', 'can', 'gold']) {
    await open(page, k); await expect(table(page).locator('.lcrw:not(.hd)').first()).toBeVisible({ timeout: 15000 });
    expect(await notCut(page, '#v-home .lhh h1, #v-home .lbx h2:not(.sr), #v-home .lc .nm, #v-home .lcnm, #v-home .lcrw b, #v-home .lhr .n > span:not(.lg)'), k).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), k).toBeLessThanOrEqual(w);
  }
});
