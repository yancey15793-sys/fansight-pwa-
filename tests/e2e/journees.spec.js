/* Onglet Matchs d'une page de ligue : une journée à la fois (validé le 21 décembre 2026, prototype).
   Football : la journée, rangée par jour. NBA : un jour, avec la semaine. Score au centre, clubs en miroir. */
import { test, expect, boot } from '../support/fixtures.js';

const title = page => page.locator('#page .mdt b');
const sub = page => page.locator('#page .mdt small');
async function openLg(page, lk) {
  await boot(page);
  await page.evaluate(lk => openLeague(lk), lk);
  await expect(page.locator('#page .mdrow').first()).toBeVisible({ timeout: 20000 });
}
// aucune ligne ne déborde et aucun nom n'est coupé au milieu d'un mot
async function noOverflow(page) {
  const bad = await page.evaluate(() => {
    const r = [];
    document.querySelectorAll('#page .mdrow').forEach(x => {
      if (x.scrollWidth > x.clientWidth + 1) r.push('ligne : ' + x.getAttribute('aria-label'));
      x.querySelectorAll('.nm').forEach(n => { if (n.scrollWidth > n.clientWidth + 1) r.push('nom : ' + n.textContent); });
    });
    if (document.documentElement.scrollWidth > innerWidth + 1) r.push('page plus large que l’écran');
    return r;
  });
  expect(bad).toEqual([]);
}

test('football : la page s’ouvre sur la journée en cours, une carte par jour', async ({ page }) => {
  await openLg(page, 'pl');
  await expect(title(page)).toHaveText(/^\d+e journée$/);
  await expect(sub(page)).toHaveText('sam. 19 – lun. 21 déc.');
  await expect(page.locator('#page .mdt .tag')).toHaveText('En cours');
  await expect(page.locator('#page .mdday .mdh b')).toHaveText(['Samedi 19 décembre', 'Dimanche 20 décembre', 'Lundi 21 décembre']);
  await expect(page.locator('#page .mdnow')).toHaveCount(0);
  // le domicile à gauche en football, le score au centre, le perdant en gris, les cartons rouges sous le nom
  const row = page.locator('#page .mdrow').first();
  await expect(row.locator('.sd.a .nm')).toHaveText('Brentford');
  await expect(row.locator('.sd.b .nm')).toHaveText('Newcastle');
  await expect(row.locator('.bx')).toHaveText('1-4');
  await expect(row).toHaveClass(/lose-a/);
  await expect(row.locator('.bx b.l')).toHaveText('1');
  await expect(row.locator('.sd.a .rcs i')).toHaveCount(1);
  await expect(row.locator('.st')).toHaveText('Fin');
  // le match à venir montre l'heure dans la case
  await expect(page.locator('#page .mdday').nth(2).locator('.bx.t')).toHaveText(/^\d\d:\d\d$/);
});

test('football : les flèches passent d’une journée à l’autre, un bouton ramène à la journée en cours', async ({ page }) => {
  await openLg(page, 'pl');
  const n = +(await title(page).textContent()).match(/\d+/)[0];
  await page.locator('#page .mdar[data-dir="l"]').click();
  await expect(title(page)).toHaveText(`${n - 1}e journée`);
  await expect(sub(page)).toHaveText('sam. 12 – lun. 14 déc.');
  await expect(page.locator('#page .mdt .tag')).toHaveCount(0);
  await expect(page.locator('#page .mdday')).toHaveCount(3);
  await expect(page.locator('#page .mdnow button')).toHaveText('Journée en cours');
  await page.locator('#page .mdnow button').click();
  await expect(title(page)).toHaveText(`${n}e journée`);
  await expect(page.locator('#page .mdnow')).toHaveCount(0);
  await page.locator('#page .mdar[data-dir="r"]').click();
  await expect(title(page)).toHaveText(`${n + 1}e journée`, { timeout: 15000 });
  await expect(sub(page)).toHaveText('sam. 26 – dim. 27 déc.');
  await expect(page.locator('#page .mdday .mdh b').first()).toHaveText('Samedi 26 décembre');
});

test('NBA : un jour à la fois, avec la semaine et le bilan sous le nom', async ({ page }) => {
  await openLg(page, 'nba');
  await expect(title(page)).toHaveText('Aujourd’hui');
  await expect(sub(page)).toHaveText('17 décembre · 3 matchs');
  await expect(page.locator('#page .mdt .tag')).toHaveText('Prochaine');
  const days = page.locator('#page .mdwk button');
  await expect(days).toHaveCount(7);
  await expect(page.locator('#page .mdwk button.on')).toHaveText('AUJ.17');
  // l'équipe à l'extérieur à gauche dans les sports US, et son bilan sous le nom
  const row = page.locator('#page .mdrow').first();
  const g = await page.evaluate(id => { const x = findGame(id); return { a: x.away.short, h: x.home.short, ar: x.away.rec }; }, await row.getAttribute('data-id'));
  await expect(row.locator('.sd.a .nm')).toHaveText(g.a);
  await expect(row.locator('.sd.b .nm')).toHaveText(g.h);
  await expect(row.locator('.sd.a .rec')).toHaveText(g.ar);
  // la veille depuis la semaine, puis le jour d'avant avec la flèche
  await days.nth(2).click();
  await expect(title(page)).toHaveText('Hier');
  await expect(sub(page)).toHaveText('16 décembre · 13 matchs');
  await expect(page.locator('#page .mdrow')).toHaveCount(13);
  await expect(page.locator('#page .mdrow.lose-a, #page .mdrow.lose-b')).toHaveCount(13);
  await expect(page.locator('#page .mdnow button')).toHaveText('Aujourd’hui');
  await page.locator('#page .mdar[data-dir="l"]').click();
  await expect(title(page)).toHaveText('Mardi 15 décembre');
  await page.locator('#page .mdnow button').click();
  await expect(title(page)).toHaveText('Aujourd’hui');
  await page.locator('#page .mdar[data-dir="r"]').click();
  await expect(title(page)).toHaveText('Demain');
  await expect(sub(page)).toHaveText('18 décembre · 12 matchs');
});

for (const w of [320, 390]) test(`aucun débordement ni nom coupé à ${w} px, en football et en NBA`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 800 });
  await openLg(page, 'pl');
  await noOverflow(page);
  // à 320 px, les noms passent sous les logos (format de l'en-tête du centre de match)
  expect(await page.locator('#page .mdday.stk').count()).toBe(w === 320 ? 3 : 0);
  await page.evaluate(() => { while (PG.stack.length) pgBack(); openLeague('nba'); });
  await expect(page.locator('#page .mdrow').first()).toBeVisible({ timeout: 20000 });
  await page.locator('#page .mdar[data-dir="l"]').click();
  await expect(page.locator('#page .mdrow')).toHaveCount(13);
  await noOverflow(page);
});

test('le pire cas (Timberwolves, scores à trois chiffres) passe au format empilé sans rien couper', async ({ page }) => {
  await openLg(page, 'nba');
  await page.locator('#page .mdwk button').nth(1).click(); // mardi 15 : deux matchs, noms courts
  await expect(page.locator('#page .mdrow')).toHaveCount(2);
  await expect(page.locator('#page .mdday.stk')).toHaveCount(0);
  await page.evaluate(() => { const s = D.sea.nba; const g = s.got[pgTop().mdk][0]; g.away.short = 'Diamondbacks'; g.home.short = 'Timberwolves'; g.away.score = '208'; g.home.score = '209'; renderPage(); });
  await expect(page.locator('#page .mdday.stk')).toHaveCount(1);
  await noOverflow(page);
});
