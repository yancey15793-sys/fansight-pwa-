import { test, expect, boot, homeReady } from '../support/fixtures.js';
import { method } from '../support/match.js';

// Les faits du match (demande n° 6 de la liste, prototype validé le 27 décembre 2026, « Oui ») : après le match, une boîte en tête
// de l'onglet Match donne trois faits au plus (deux par équipe), calculés par FanSight d'après le calendrier ESPN de chaque club
// (fonctions `fx…`). Les calendriers et les saisons passées sont posés dans la page (WK.s, D.tsea, D.team) : rien ne vient du réseau.
// L'horloge des tests est au jeudi 17 décembre 2026.

// un match terminé de toutes pièces, au format d'ESPN, lu par normGame
function mk(page, o) {
  return page.evaluate(o => {
    const T = { 331: ['Brighton & Hove Albion', 'Brighton', 'BHA'], 373: ['Ipswich Town', 'Ipswich', 'IPS'], 360: ['Manchester United', 'Man United', 'MAN'], 364: ['Liverpool', 'Liverpool', 'LIV'],
      19: ['Orlando Magic', 'Magic', 'ORL'], 28: ['Toronto Raptors', 'Raptors', 'TOR'], 8: ['Montreal Canadiens', 'Canadiens', 'MTL'], 21: ['Toronto Maple Leafs', 'Maple Leafs', 'TOR'] };
    const st = { period: o.per || 2, displayClock: "90'", type: { id: '28', name: 'STATUS_FULL_TIME', state: 'post', completed: true, description: 'Full Time', detail: 'FT', shortDetail: o.short || 'FT' } };
    const side = (id, ha, sc, ls) => ({ id: String(id), homeAway: ha, score: String(sc), winner: false, linescores: (ls || []).map(v => ({ value: v, displayValue: String(v) })),
      team: { id: String(id), displayName: T[id][0], shortDisplayName: T[id][1], abbreviation: T[id][2], logo: '' } });
    const c = { id: o.id, date: o.date, status: st, competitors: [side(o.h, 'home', o.hs, o.hl), side(o.a, 'away', o.as, o.al)] };
    if (o.hs !== o.as) c.competitors[o.hs > o.as ? 0 : 1].winner = true;
    const g = normGame({ id: o.id, date: o.date, name: 'x', shortName: 'x', status: st, competitions: [c] }, o.lk || 'pl');
    D.extra[g.id] = g; return g.id;
  }, o);
}
// le calendrier de la saison d'un club, posé comme s'il venait d'être lu (les matchs du plus ancien au plus récent)
const sched = (page, lk, id, ids) => page.evaluate(([lk, id, ids]) => {
  WK.s[famOf(lk) + ':' + id] = { at: now(), gs: ids.map(findGame).sort((a, b) => a.date - b.date), fail: false };
}, [lk, id, ids]);
// une saison passée d'un club, posée comme lue (fail : illisible)
const season = (page, lk, id, y, ids, fail) => page.evaluate(([lk, id, y, ids, fail]) => {
  D.tsea[tsK({ lk, id }, y)] = { at: now(), games: ids.map(findGame), fail: !!fail, p: null };
}, [lk, id, y, ids, fail]);
// depuis la page rangée (30 décembre 2026), les faits sont les premières lignes de « À savoir », sa méthode se lit au toucher
const fx = page => page.locator('#match .mdkn');
async function openRes(page, id) {
  await page.evaluate(id => openMatch(id), id);
  await page.evaluate(() => { const x = document.querySelector('#match .mtabs [data-k="res"]'); if (x) x.click(); });
}
// un calendrier de football : Brighton (331) et Ipswich (373), cinq matchs chacun avant le match du 13 décembre 2026
async function soccer(page, { clubs, lose = 373 } = {}) {
  await boot(page, clubs ? { store: { onboarded: true, fav: clubs } } : undefined); await homeReady(page);
  const B = [], I = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(Date.UTC(2026, 10, 1 + i * 6, 15)).toISOString();
    B.push(await mk(page, { id: 'b' + i, date: d, h: 331, a: 360, hs: 1, as: 0 }));             // cinq victoires 1-0 de Brighton
    I.push(await mk(page, { id: 'i' + i, date: d, h: lose, a: 360, hs: 0, as: 1 }));             // cinq défaites 0-1 d'Ipswich
  }
  const id = await mk(page, { id: 'fx1', date: '2026-12-13T15:00Z', h: 331, a: lose, hs: 4, as: 0 });
  await sched(page, 'pl', '331', B.concat([id])); await sched(page, 'pl', String(lose), I.concat([id]));
  // les saisons passées de Brighton : la dernière victoire contre Ipswich le 10 novembre 2024, puis une défaite et un nul en 2025-26
  await page.evaluate(() => { D.team['pl:331'] = { sy: 2026, games: [{ lk: 'pl', date: Date.UTC(2026, 7, 15) }, { lk: 'pl', date: Date.UTC(2027, 4, 20) }] }; });
  const p1 = await mk(page, { id: 'p1', date: '2025-09-20T14:00Z', h: 373, a: 331, hs: 2, as: 1 });
  const p2 = await mk(page, { id: 'p2', date: '2026-02-14T15:00Z', h: 331, a: 373, hs: 1, as: 1 });
  const p3 = await mk(page, { id: 'p3', date: '2024-11-10T15:00Z', h: 373, a: 331, hs: 0, as: 2 });
  await season(page, 'pl', '331', 2025, [p1, p2]); await season(page, 'pl', '331', 2024, [p3]);
  return id;
}

test('football : trois faits en tête de l’onglet Match, le vainqueur d’abord, la méthode signée, et un fait qui se déplie', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const id = await soccer(page);
  await openRes(page, id);
  await expect(fx(page)).toBeVisible({ timeout: 15000 }); await method(fx(page));
  await expect(fx(page).locator('.bxs')).not.toContainText('Recherche en cours', { timeout: 15000 });
  await expect(fx(page).locator('.bxh h2')).toHaveText('À savoir');
  await expect(fx(page).locator('.fxr .srt b')).toHaveText(['Première victoire contre Ipswich depuis le 10 novembre 2024', '6e victoire de suite', '6e défaite de suite']);
  await expect(fx(page).locator('.fxr .srt small').first()).toHaveText('Brighton · 2 matchs sans victoire contre Ipswich entre-temps');
  await expect(fx(page).locator('.fxr .srt small').nth(1)).toHaveText('Brighton · depuis le 1er novembre · toutes compétitions');
  await expect(fx(page).locator('.fxr .srn .lg')).toHaveCount(3);
  await expect(fx(page).locator('.bxs')).toContainText('Calcul FanSight d’après ESPN : les matchs de la saison (toutes compétitions), les saisons passées depuis 2005-06 pour une dernière fois');
  await expect(fx(page).locator('.bxs')).toContainText('Aucune projection.');
  await expect(fx(page).locator('.srr').first()).toHaveClass(/fxr/); // les faits en tête de la boîte
  // déplier la dernière fois : de la victoire de 2024 à ce match
  await fx(page).locator('.fxr .srh').first().click();
  await expect(fx(page).locator('.fxr .srh').first()).toHaveAttribute('aria-expanded', 'true');
  await expect(fx(page).locator('.srfg .fc')).toHaveCount(4);
  await expect(fx(page).locator('.srfg .fc .rs')).toHaveText(['0-2', '2-1', '1-1', '4-0'].map(s => new RegExp(s)));
  expect(await page.evaluate(() => $('#match').scrollWidth - $('#match').clientWidth)).toBeLessThanOrEqual(0);
  expect(errs).toEqual([]);
});

test('le club suivi passe en premier (sa série avant la dernière fois du vainqueur) ; une saison passée illisible n’invente pas de dernière fois', async ({ page }) => {
  const id = await soccer(page, { clubs: ['C:liv', 'L:pl'], lose: 364 }); // Liverpool, le club suivi, perd le match
  await season(page, 'pl', '331', 2024, [], true); // la saison 2024-25 n'a pas pu être lue
  await openRes(page, id); await expect(fx(page)).toBeVisible({ timeout: 15000 }); await method(fx(page));
  await expect(fx(page).locator('.bxs')).not.toContainText('Recherche en cours', { timeout: 15000 });
  const t = await fx(page).locator('.fxr .srt b').allTextContents();
  expect(t[0]).toBe('6e défaite de suite');
  expect(t.join(' ')).not.toMatch(/Première victoire contre/);
  await expect(fx(page).locator('.fxr .srt small').first()).toHaveText(/^Liverpool · /);
  await expect(fx(page).locator('.bxs')).not.toContainText('saisons passées');
});

test('mode sans spoiler, match en cours : pas de boîte', async ({ page }) => {
  const id = await soccer(page);
  await page.evaluate(() => { S.spoiler.pl = true; });
  await openRes(page, id);
  await expect(page.locator('#match .mtabs')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(800);
  await expect(fx(page)).toHaveCount(0);
  await page.evaluate(() => { S.spoiler.pl = false; const g = findGame('fx1'); g.state = 'in'; renderMatch(); });
  await page.waitForTimeout(500);
  await expect(fx(page)).toHaveCount(0);
});

test('le scénario en football : une remontée et le but de la victoire à la 88e, contre son camp compris ; un résumé qui ne redonne pas le score ne dit rien', async ({ page }) => {
  await boot(page); await homeReady(page);
  const id = await mk(page, { id: 'cb1', date: '2026-12-13T15:00Z', h: 331, a: 373, hs: 3, as: 2 });
  await sched(page, 'pl', '331', [id]); await sched(page, 'pl', '373', [id]);
  const r = await page.evaluate(id => {
    const g = findGame(id); const ev = (m, t, og) => ({ scoringPlay: true, period: { number: m > 45 ? 2 : 1 }, clock: { displayValue: m + "'" }, team: { id: t },
      type: { text: og ? 'Own Goal' : 'Goal', type: og ? 'own-goal' : 'goal' }, participants: [{ athlete: { shortName: 'J. Test' } }] });
    // 0-1, 0-2, puis 1-2 sur un but contre son camp d'Ipswich, 2-2, 3-2 à la 88e
    const j = { keyEvents: [ev(10, '373'), ev(30, '373'), ev(50, '373', true), ev(70, '331'), ev(88, '331')] };
    const a = fxFacts(g, j).list.map(f => f.b + ' | ' + f.sm);
    const b = fxFacts(g, { keyEvents: j.keyEvents.slice(0, 4) }).list.map(f => f.b);
    return { a, b };
  }, id);
  expect(r.a).toContain('Mené 0-2, Brighton gagne 3-2 | Une remontée face à Ipswich');
  expect(r.a).toContain('But de la victoire à la 88e | Brighton · J. Test');
  expect(r.b.join(' ')).not.toMatch(/Mené|But de la victoire/);
});

test('NBA et NHL : une remontée d’après les scores par période, une victoire en prolongation et aux tirs au but', async ({ page }) => {
  await boot(page); await homeReady(page);
  const n = await mk(page, { lk: 'nba', id: 'nb1', date: '2026-12-13T00:00Z', h: 19, a: 28, hs: 94, as: 84, hl: [20, 23, 26, 25], al: [28, 25, 15, 16], per: 4, short: 'Final' });
  const o = await mk(page, { lk: 'nhl', id: 'nh1', date: '2026-12-13T00:00Z', h: 8, a: 21, hs: 3, as: 2, hl: [1, 0, 1, 1], al: [0, 2, 0, 0], per: 4, short: 'Final/OT' });
  const s = await mk(page, { lk: 'nhl', id: 'nh2', date: '2026-12-15T00:00Z', h: 8, a: 21, hs: 2, as: 1, per: 5, short: 'Final/SO' });
  await sched(page, 'nba', '19', [n]); await sched(page, 'nba', '28', [n]); await sched(page, 'nhl', '8', [o, s]); await sched(page, 'nhl', '21', [o, s]);
  const r = await page.evaluate(([n, o, s]) => [n, o, s].map(id => fxFacts(findGame(id), null).list.map(f => f.b + ' | ' + f.sm)), [n, o, s]);
  expect(r[0]).toContain('Mené 43-53 à la mi-temps, Magic gagne 94-84 | Une remontée de 10 points face à Raptors');
  expect(r[1]).toContain('Victoire en prolongation | Canadiens · sa première de la saison');
  expect(r[2]).toContain('Victoire aux tirs au but | Canadiens · sa première de la saison');
});
