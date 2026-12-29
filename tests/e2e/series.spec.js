import { test, expect, boot, homeReady, FAVS, clubTab, method } from '../support/fixtures.js';

// Demande n° 73, partie 3 (prototype validé le 26 décembre 2026, « Je valide ») : les séries et les caps (fonctions `sr…` et `ca…`).
// Les séries en cours d'un club (onglet Matchs, avant-match), d'après ses matchs terminés de la saison chez ESPN ; les caps de carrière
// proches (onglet Effectif du club, page d'un joueur), d'après les totaux en carrière d'ESPN en saison régulière, sports américains seulement.
// L'horloge des tests est au jeudi 17 décembre 2026 ; les réponses ESPN ont été enregistrées le 26 décembre 2026.
const sr = page => page.locator('#page section[aria-labelledby="srb"]');
const ca = page => page.locator('#page section[aria-labelledby="cab"]');
const club = async (page, lk, id) => {
  await page.evaluate(([lk, id]) => openTeam(lk, id), [lk, id]);
  await expect(page.locator('#page .knbx [data-v="ryb"]')).toBeVisible({ timeout: 20000 }); // les matchs du club sont lus
  await clubTab(page, 'matchs');
};

test('Knicks : la série en cours dans Matchs, dépliée sur ses matchs ; les caps en vue dans Effectif', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await boot(page); await homeReady(page); await club(page, 'nba', '18');
  // trois défaites de suite à domicile (sur tous les matchs, la série est plus courte que trois)
  await expect(sr(page).locator('.srr')).toHaveCount(1, { timeout: 20000 });
  await expect(sr(page).locator('.srn')).toHaveText('3');
  await expect(sr(page).locator('.srt b')).toHaveText('défaites de suite');
  await expect(sr(page).locator('.srt small')).toHaveText('Depuis le 27 novembre · à domicile');
  await expect(sr(page).locator('.srt em')).toHaveText('Sa plus longue de la saison');
  await expect(sr(page).locator('.srr')).toHaveClass(/\bbad\b/);
  await method(sr(page)); await expect(sr(page).locator('.bxs')).toContainText('Calcul FanSight d’après les résultats d’ESPN, playoffs compris');
  // toucher la série : ses trois matchs, du plus ancien au plus récent, chacun ouvre son match
  await sr(page).locator('.srh').click();
  await expect(sr(page).locator('.srh')).toHaveAttribute('aria-expanded', 'true');
  await expect(sr(page).locator('.srfg .fc')).toHaveCount(3);
  await expect(sr(page).locator('.srfg .fc .rs.D')).toHaveCount(3);
  await expect(sr(page).locator('.srfg .fc .ab')).toHaveText([/\(D\)$/, /\(D\)$/, /\(D\)$/]);
  // l'ordre : sous les matchs du mois, Le calendrier qui l'attend puis Les séries en cours
  const ts = await page.locator('#page .lbx .bxh h2').allTextContents();
  expect(ts).toEqual(['Le calendrier qui l’attend', 'Les séries en cours']);
  await clubTab(page, 'squad');
  // les caps : un par joueur, cinq au plus, les plus proches d'abord (l'écart rapporté à sa moyenne en carrière)
  await expect(ca(page).locator('.car')).toHaveCount(5, { timeout: 20000 });
  await expect(ca(page).locator('.cat small')).toHaveText(['Karl-Anthony Towns', 'Josh Hart', 'Miles McBride', 'Jose Alvarado', 'Mikal Bridges']);
  await expect(ca(page).locator('.cat b').first()).toHaveText('17 000 points');
  await expect(ca(page).locator('.cag').first()).toHaveText('Encore 3 points · 16 997 aujourd’hui');
  await expect(ca(page).locator('.cat b').nth(2)).toHaveText('300 matchs en saison régulière');
  await expect(ca(page).locator('.cag').nth(2)).toHaveText('Encore 2 matchs · 298 aujourd’hui');
  await expect(ca(page).locator('.bxs')).toContainText('Aucune projection.');
  const t2 = await page.locator('#page .lbx .bxh h2').allTextContents();
  expect(t2.slice(0, 2)).toEqual(['Dernier cinq majeur', 'Caps en vue']); // avant l'effectif
  // toucher un joueur ouvre sa page
  await ca(page).locator('.car').first().click();
  await expect.poll(() => page.evaluate(() => { const p = pgTop(); return p && p.kind + ':' + p.lk; })).toBe('ath:nba');
  expect(errs).toEqual([]);
});

test('l’avant-match : les séries des deux équipes, dans l’ordre de l’en-tête, à domicile pour celle qui reçoit', async ({ page }) => {
  await boot(page); await homeReady(page);
  const am = id => page.evaluate(async id => { const g = findGame(id);
    for (let i = 0; i < 100 && [g.home, g.away].some(t => srGames(g.lk, t.id).wait); i++) await new Promise(r => setTimeout(r, 100));
    const d = document.createElement('div'); d.innerHTML = amStreaks(g); const q = s => [...d.querySelectorAll(s)].map(e => e.textContent);
    return { h2: q('.bxh h2'), tm: q('.srtm b'), n: q('.srn'), t: q('.srt b'), sub: q('.srt small'), no: q('.srno'), bxs: q('.bxs')[0] || '' }; }, id);
  // Wizards – Knicks : les Knicks (extérieur) d'abord ; les Wizards, qui reçoivent, sur trois défaites de suite
  const n = await am('401910135');
  expect(n.h2).toEqual(['Les séries']);
  expect(n.tm).toEqual(['Knicks', 'Wizards']);
  // demande n° 77 : plus de « Aucune série de trois matchs » ; l'équipe sans série dit où elle en est
  expect(n.no).toEqual(['Reste sur 2 victoires de suite.']);
  expect([n.n, n.t, n.sub]).toEqual([['3'], ['défaites de suite'], ['Depuis le 12 décembre']]);
  expect(n.bxs).toContain('avant ce match');
  // Bayern – Brême : le club qui reçoit d'abord ; Brême sur trois matchs sans victoire, toutes compétitions
  const f = await am('401884700');
  // demande n° 77 : Bayern n'a aucun match joué dans les données figées, rien à dire de lui : son nom disparaît (avant : « Aucune série… »)
  expect(f.tm).toEqual(['Bremen']);
  expect([f.n, f.t, f.sub]).toEqual([['3'], ['matchs sans victoire'], ['Depuis le 27 novembre · toutes compétitions']]);
});

test('la page d’un joueur : ses trois prochains caps, les plus proches d’abord', async ({ page }) => {
  await boot(page); await homeReady(page);
  await page.evaluate(() => openAth('nba', '3934672'));
  const b = page.locator('#page section[aria-labelledby="pacb"]');
  await expect(b.locator('.car')).toHaveCount(3, { timeout: 20000 });
  await expect(b.locator('.cat b')).toHaveText(['600 matchs en saison régulière', '12 000 points', '2 000 rebonds']);
  await expect(b.locator('.cag')).toHaveText(['Encore 9 matchs · 591 aujourd’hui', 'Encore 481 points · 11 519 aujourd’hui', 'Encore 115 rebonds · 1 885 aujourd’hui']);
  await expect(b.locator('.bxsub')).toHaveText('En carrière, saison régulière');
  // la barre part du cap précédent : 11 519 entre 11 000 et 12 000 (par 1 000 dès 10 000)
  expect(await b.locator('.cabr').nth(1).evaluate(e => e.style.getPropertyValue('--p'))).toBe('52%');
});

test('football : ni caps (ESPN ne donne pas la carrière), ni série sans trois matchs', async ({ page }) => {
  await boot(page); await homeReady(page); await club(page, 'pl', '364');
  await page.waitForTimeout(1500);
  await expect(page.locator('#page section[aria-labelledby="avb"]')).toBeVisible();
  await expect(sr(page)).toHaveCount(0);
  await clubTab(page, 'squad'); await expect(page.locator('#page .sqrow').first()).toBeVisible({ timeout: 15000 });
  await expect(ca(page)).toHaveCount(0);
  expect(await page.evaluate(() => caOk('pl'))).toBe(false);
});

test('le calcul : sans défaite plus long que les victoires, sans encaisser, à domicile seulement si plus long ; les reports écartés', async ({ page }) => {
  await boot(page); await homeReady(page);
  const r = await page.evaluate(() => {
    const t = now(), g = (i, d, h, hs, as, st = 'STATUS_FULL_TIME') => ({ id: 'z' + i, sport: 'soccer', lk: 'pl', state: 'post', stName: st, date: t - d * DAY,
      home: h ? { id: '999', score: String(hs) } : { id: '1', score: String(as) }, away: h ? { id: '1', score: String(as) } : { id: '999', score: String(hs) } });
    // du plus ancien au plus récent : 1-1 (D), 2-0 (D), 0-0 (E), 1-0 (D), 3-0 (E), puis un match reporté sur 0-0 (E)
    WK.s['soccer:999'] = { at: t, gs: [g(1, 20, 1, 1, 1), g(2, 16, 1, 2, 0), g(3, 12, 0, 0, 0), g(4, 8, 1, 1, 0), g(5, 4, 0, 3, 0), g(6, 1, 0, 0, 0, 'STATUS_POSTPONED')] };
    const s = srGames('pl', '999');
    return { n: s.gs.length, l: srList('pl', '999', s.gs).map(x => [x.n, x.many, x.w, x.top]) };
  });
  expect(r.n).toBe(5);
  // 5 sans défaite (pas « 2 victoires de suite »), 4 sans encaisser ; à domicile, 3 sans défaite ne dépasse pas 5 : pas dit
  expect(r.l).toEqual([[5, 'matchs sans défaite', '', false], [4, 'matchs sans encaisser de but', '', true]]);
});

test('mode sans spoiler : séries et caps cachés jusqu’à « Révéler »', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: FAVS, spo0: 1, spoiler: { nyk: true } } }); await homeReady(page);
  await page.evaluate(() => openTeam('nba', '18')); await clubTab(page, 'matchs');
  await expect(sr(page).locator('.lhempty b')).toHaveText('Résultats masqués', { timeout: 20000 });
  await expect(sr(page).locator('.srr')).toHaveCount(0);
  await sr(page).locator('[data-act="sr-rev"]').click();
  await expect(sr(page).locator('.srr')).toHaveCount(1);
  await clubTab(page, 'squad');
  await expect(ca(page).locator('.lhempty b')).toHaveText('Chiffres masqués', { timeout: 20000 });
  await expect(ca(page).locator('.car')).toHaveCount(0);
  await ca(page).locator('[data-act="sr-rev"]').click();
  await expect(ca(page).locator('.car')).toHaveCount(5);
});
