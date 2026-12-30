import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';
import { method, allEvents, periods, openPeriods, period } from '../support/match.js';

// Centre de match football pendant et après le match (demande n° 58, 24 décembre 2026) : onglets Match, Stats,
// Minute par minute et Joueurs. Vrais résumés ESPN (fixtures/match/espn.json) : Brighton–Ipswich (minute par minute
// détaillé) et Olympiakos–AEK (buts, cartons et changements seulement) ; xG et notes d'API-Football tels que le Worker
// les rend (fixtures/match/afm-olympiakos.json, d'après les réponses du 23 décembre 2026).
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const E = JSON.parse(fs.readFileSync(path.join(DIR, 'espn.json'), 'utf8'));
const AFM = JSON.parse(fs.readFileSync(path.join(DIR, 'afm-olympiakos.json'), 'utf8'));
const BHA = '401878739', OLY = '401896717', LIVE = 'live67';

// le même match arrêté à la 67e minute : minute par minute et temps forts coupés, match en cours
function live67() {
  const s = structuredClone(E.sum[BHA]), CUT = 67 * 60;
  s.commentary = s.commentary.filter(c => (c.time || {}).value <= CUT && !/^(Second Half ends|Match ends)/.test(c.text || ''));
  s.keyEvents = s.keyEvents.filter(e => (e.clock || {}).value <= CUT && (e.type || {}).text !== 'End Regular Time');
  const ev = structuredClone(E.ev[BHA]); ev.id = LIVE; const c = ev.competitions[0]; c.id = LIVE;
  const st = { clock: CUT, displayClock: "67'", period: 2, type: { id: '2', name: 'STATUS_SECOND_HALF', state: 'in', completed: false, description: 'Second Half', detail: "67'", shortDetail: "67'" } };
  ev.status = st; c.status = st; c.competitors.forEach(t => { t.score = t.homeAway === 'home' ? '2' : '0'; t.winner = false; });
  return { ev, sum: s };
}

async function open(page, id, { af = null, width } = {}) {
  const calls = [];
  const L = live67();
  const sums = { [BHA]: E.sum[BHA], [OLY]: E.sum[OLY], [LIVE]: L.sum };
  await page.route(/\/summary\?event=/, r => { const id = new URL(r.request().url()).searchParams.get('event'); return sums[id] ? r.fulfill({ json: sums[id] }) : r.fulfill({ json: {} }); });
  await page.route(/workers\.dev\/\?afm=1/, r => { calls.push(r.request().url()); return r.fulfill({ json: af || { ok: false, why: 'hors de la fenêtre' }, headers: { 'access-control-allow-origin': '*' } }); });
  if (width) await page.setViewportSize({ width, height: 844 });
  await boot(page); await homeReady(page);
  await page.evaluate(([evs]) => {
    LEAGUES.gre = { name: 'Super League grecque', col: '#ffffff', abbr: 'SLG', sport: 'soccer', lg: 'gre.1', sub: 'Football · Grèce', kw: [], logo: '', cup: 'nat' };
    for (const [id, lk, ev] of evs) { const g = normGame(ev, lk); D.extra[g.id] = g; }
  }, [[[BHA, 'pl', E.ev[BHA]], [OLY, 'gre', E.ev[OLY]], [LIVE, 'pl', L.ev]]]);
  await page.evaluate(id => openMatch(id), id);
  await expect(page.locator('#match .mtabs')).toBeVisible();
  await expect(page.locator('#match .skel')).toHaveCount(0);
  return calls;
}
const tabs = page => page.locator('#match .mtabs [data-act="mtab"]');
const boxes = page => page.locator('#match .amb .bxh h2').allTextContents();
const tab = async (page, k) => { await page.locator(`#match .mtabs [data-k="${k}"]`).click(); await page.waitForTimeout(150); };
const box = (page, t) => page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: t }) });

test('match terminé : onglets, pression, lecture à règles fixes, chiffres et temps forts en miroir', async ({ page }) => {
  const calls = await open(page, BHA);
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Minute par minute', 'Compos', 'Classement']);
  expect(await boxes(page)).toEqual(['L’histoire du match', 'Buts et tournants', 'En chiffres', 'Pression', 'À savoir', 'Avant ce match']);
  // les buteurs sous le score, chacun de son côté
  await expect(page.locator('#match .score .mgl .a li')).toHaveText([/^Diego Gómez 36', 59'$/, /^Pascal Gross 68'$/, /^Yankuba Minteh 82'$/]); await expect(page.locator('#match .score .mgl .b li')).toHaveCount(0);
  await expect(await method(box(page, 'Pression'))).toContainText('Calcul FanSight');
  await expect(box(page, 'Pression').locator('svg .pzb')).not.toHaveCount(0);
  await expect(box(page, 'L’histoire du match').locator('.mxrd').first()).toHaveText('Brighton a pris le dessus entre la 5e et la 20e minute : 7 tirs contre 0.');
  // pas d'xG : API-Football n'a pas ce match ; la ligne disparaît
  await expect(box(page, 'En chiffres')).not.toContainText('xG');
  // d'abord les buts et les tournants, dans l'ordre du match ; le reste des temps forts au toucher
  const tl = box(page, 'Buts et tournants');
  await expect(tl.locator('.mxtc.h')).toHaveText([/Diego Gómez/, /Diego Gómez/, /Pascal Gross/, /Yankuba Minteh/]);
  await expect(tl.locator('.ptmr')).toHaveText('Les 17 temps forts'); await allEvents(tl);
  // temps forts : le club qui reçoit à gauche, celui qui se déplace à droite, repères en français
  await expect(tl.locator('.mxth')).toContainText('Brighton');
  await expect(tl.locator('.mxtc.h', { hasText: 'Diego Gómez' })).toHaveCount(3); // deux buts, puis son remplacement
  await expect(tl.locator('.mxtc.a', { hasText: 'Jacob Greaves' })).toHaveCount(1);
  await expect(tl.locator('.mxtc.h', { hasText: 'Jacob Greaves' })).toHaveCount(0);
  await expect(tl.locator('.mxmk', { hasText: 'Mi-temps : Brighton 1, Ipswich 0' })).toHaveCount(1);
  await expect(tl).not.toContainText(/Delay|Half|Kickoff|Match ends/);
  const ip = await tl.locator('.mxtc.a').first().boundingBox(), hp = await tl.locator('.mxtc.h').first().boundingBox();
  expect(hp.x).toBeLessThan(ip.x);
  expect(calls.length, 'une seule demande à API-Football').toBe(1);
  await tab(page, 'stats'); await tab(page, 'res');
  expect(calls.length, 'pas redemandée à chaque rendu').toBe(1);
});

test('Stats : groupes, carte des tirs aux positions d’ESPN, territoire signé comme estimation', async ({ page }) => {
  await open(page, BHA); await tab(page, 'stats');
  expect(await boxes(page)).toEqual(['Attaque', 'Carte des tirs', 'Ballon', 'Territoire', 'Défense', 'Discipline']);
  await expect(box(page, 'Attaque')).not.toContainText('Penaltys'); // aucun penalty tiré : ligne masquée
  await expect(box(page, 'Carte des tirs').locator('.mxpth')).toContainText('26 tirs situés, 4 buts');
  await expect(box(page, 'Carte des tirs').locator('circle.mxs.gr')).toHaveCount(4);
  const tr = box(page, 'Territoire');
  await expect(tr.locator('.bxs').last()).toContainText('Estimation FanSight');
  await expect(tr.locator('.bxs').last()).toContainText('Ce n’est pas le Field Tilt');
  const before = await tr.locator('.bxs').first().textContent();
  await tr.locator('[data-act="mx-t"][data-k="a"]').click();
  await expect(box(page, 'Territoire').locator('[data-act="mx-t"][data-k="a"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await box(page, 'Territoire').locator('.bxs').first().textContent()).not.toBe(before);
});

test('Minute par minute : réécrit en français, une faute comptée une fois, filtre des temps forts', async ({ page }) => {
  await open(page, BHA); await tab(page, 'mpm');
  // la seconde période ouverte, la première repliée avec son score
  expect(await periods(page)).toEqual(['2e mi-temps', '1re mi-temps']); await expect(page.locator('#match .nfdv.on')).toHaveCount(1); await expect(period(page, 2)).toHaveClass(/\bon\b/);
  await expect(page.locator('#match .nfdh .s')).toHaveText(['4-0', '1-0']); await openPeriods(page);
  const all = page.locator('#match .mxm');
  const n = await all.count(); expect(n).toBeGreaterThan(60);
  const txt = (await page.locator('#match .mxm, #match .mxmk').allTextContents()).join('\n');
  expect(txt).not.toMatch(/Attempt|Foul by|wins a free kick|Conceded|replaces|Lineups/);
  await expect(page.locator('#match .mxm', { hasText: 'Tête de Pascal Struijk (Brighton) depuis le côté droit des six mètres, qui passe juste à côté.' })).toHaveCount(1);
  await expect(page.locator('#match .mxm', { hasText: 'Tir du droit d’Anis Mehmeti (Ipswich)' })).toHaveCount(1);
  await expect(page.locator('#match .mxm', { hasText: 'Faute de Jacob Greaves (Ipswich)' })).toHaveCount(1);
  await expect(page.locator('#match .mxm.k-goal')).toHaveCount(4);
  await page.locator('#match [data-act="mx-f"][data-k="k"]').click();
  const k = await page.locator('#match .mxm').count(); expect(k).toBeLessThan(n); expect(k).toBeGreaterThanOrEqual(4);
  await expect(page.locator('#match .mxm.k-dot')).toHaveCount(0);
});

test('en direct à la 67e : pression jusqu’à la minute en cours, lecture des 15 dernières minutes', async ({ page }) => {
  await open(page, LIVE);
  await expect(page.locator('#match .stl')).toContainText('EN DIRECT');
  await expect(box(page, 'Pression').locator('.pill.live')).toHaveText('En direct');
  await expect(box(page, 'Pression').locator('.mxnow')).toHaveCount(1);
  await expect(box(page, 'L’histoire du match').locator('.mxrd').first()).toHaveText('Brighton a tiré 3 fois ces 15 dernières minutes, Ipswich pas une fois.');
  // la dernière action sous le score ; elle mène à la minute par minute
  const la = page.locator('#match .score .mdla'); await expect(la).toHaveText('67\'Hors-jeu de Charalampos Kostoulas (Brighton).');
  // pendant le match, le plus récent d'abord ; rien de ce qui n'est pas encore arrivé
  const tl = box(page, 'Buts et tournants'); await expect(tl.locator('.mxtm b')).toHaveText(['2–0', '1–0']); await allEvents(tl);
  await expect(tl).not.toContainText('Yankuba Minteh');
  await la.click(); await expect(page.locator('#match .mtabs [data-k="mpm"]')).toHaveClass(/\bon\b/);
});

test('xG et notes d’API-Football : chiffres, mieux notés, onglet Joueurs ; sans tirs détaillés, pas de courbe', async ({ page }) => {
  await open(page, OLY, { af: AFM });
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Minute par minute', 'Joueurs', 'Compos']);
  expect(await boxes(page)).toEqual(['L’histoire du match', 'Buts et tournants', 'En chiffres', 'Les mieux notés', 'À savoir', 'Avant ce match']);
  const xg = box(page, 'En chiffres').locator('.stat', { hasText: 'Buts attendus (xG)' });
  await expect(xg).toContainText('0,86'); await expect(xg).toContainText('0,97');
  await expect(box(page, 'En chiffres').locator('.bxs')).toHaveText('xG : API-Football. Le reste : ESPN.');
  await expect(box(page, 'Les mieux notés').locator('.mxpl').first()).toContainText('Joel Roca');
  await expect(box(page, 'Les mieux notés').locator('.mxnt').first()).toHaveText('7,8');
  await tab(page, 'pl');
  const ratings = await page.locator('#match .mxjt .mxnt').allTextContents();
  expect(ratings.length).toBe(AFM.pl.h.length + AFM.pl.a.length);
  expect(ratings.every(r => r !== '0' && r !== '0,0')).toBe(true);
  await expect(page.locator('#match .mxjt').first().locator('.bxh')).toContainText('Olympiacos');
  await tab(page, 'stats');
  await expect(box(page, 'Attaque').locator('.stat', { hasText: 'Tirs dans la surface' })).toContainText('9');
  await expect(box(page, 'Carte des tirs')).toHaveCount(0);
  await expect(box(page, 'Territoire')).toHaveCount(0);
});

test('mode sans spoiler : rien du match, aucune demande à API-Football', async ({ page }) => {
  const calls = [];
  await page.route(/workers\.dev\/\?afm=1/, r => { calls.push(1); return r.fulfill({ json: AFM }); });
  await page.route(/\/summary\?event=/, r => r.fulfill({ json: E.sum[BHA] }));
  await boot(page, { store: { onboarded: true, fav: ['L:pl'], spoiler: { pl: true }, spo0: true } }); await homeReady(page);
  await page.evaluate(ev => { const g = normGame(ev, 'pl'); D.extra[g.id] = g; openMatch(g.id); }, E.ev[BHA]);
  await expect(page.locator('#match .empty')).toContainText('Score masqué');
  await expect(page.locator('#match .mxch, #match .mxm, #match .mxtl')).toHaveCount(0);
  await page.waitForTimeout(500); expect(calls.length).toBe(0);
});

for (const w of [320, 390]) {
  test(`aucun débordement à ${w} px, sur chaque onglet`, async ({ page }) => {
    await open(page, BHA, { width: w });
    for (const k of ['res', 'stats', 'mpm']) {
      await tab(page, k);
      const over = await page.evaluate(() => [...document.querySelectorAll('#match *')].filter(e => !e.closest('.hx') && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className).slice(0, 3));
      expect(over, 'onglet ' + k).toEqual([]);
    }
  });
}

// demande n° 78 (prototype validé le 27 décembre 2026) : la Pression refaite — ballons à la minute du but, score sous l'axe,
// tranche au toucher, part de la pression, temps forts, 15 dernières minutes en direct
test('Pression : ballons, score après chaque but, tranche au toucher, part de la pression et temps forts', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, BHA);
  const P = box(page, 'Pression');
  await expect(P.locator('svg.pzch .pzb')).toHaveCount(4);
  await expect(P.locator('svg.pzch .pzb.og')).toHaveCount(0);
  await expect(P.locator('svg.pzch .pzs')).toHaveText(['1–0', '2–0', '3–0', '4–0']);
  await expect(P.locator('.mxlg')).toContainText('But');
  await expect(P.locator('.mxlg')).not.toContainText('Contre son camp');
  await expect(P.locator('.pzo button')).toHaveCount(18);
  await expect(P.locator('.pzd')).toContainText('Touche une tranche');
  await expect(P.locator('.pzp .pzpl')).toHaveText(['1re mi-temps', '2e mi-temps']);
  await expect(P.locator('.pzp').first()).toContainText('89 %');
  await expect(P.locator('.pzt').first()).toHaveText('Brighton de 50′ à 75′ : 6 tirs dont 4 cadrés, 2 corners, 2 buts.');
  // toucher une tranche : son détail, la tranche éclairée ; la retoucher referme
  await P.locator('.pzo button').nth(1).click();
  await expect(P.locator('.pzd .pzdh b')).toHaveText('De 5′ à 10′');
  await expect(P.locator('.pzd')).toContainText('100 % · 0 % de la pression');
  await expect(P.locator('svg .pzc.on')).toHaveCount(1);
  await expect(P.locator('.pzo button').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await P.locator('.pzo button').nth(1).click();
  await expect(P.locator('.pzd')).toContainText('Touche une tranche');
  await expect(P.locator('svg .pzc.on')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('Pression en direct : tranches à venir fermées, les 15 dernières minutes ; but contre son camp en ballon rouge', async ({ page }) => {
  await open(page, LIVE);
  const P = box(page, 'Pression');
  await expect(P.locator('.pzo button:disabled')).toHaveCount(4);
  await expect(P.locator('.pzh')).toContainText(['Les 15 dernières minutes']);
  await expect(P.locator('.pzt').last()).toHaveText('Brighton pousse : 100 % de la pression.');
  // les règles du ballon rouge, du carton rouge et du but contre le cours du jeu, sur des actions construites
  const r = await page.evaluate(() => { const g = findGame('live67');
    const pl = (k, ty, sd, min, who) => ({ k, ty, sd, min, per: min < 45 ? 1 : 2, lab: `${min}'`, who: [who], t: '' });
    const ps = [pl('on', 'Shot On Target', 'h', 2, 'A'), pl('off', 'Shot Off Target', 'h', 4, 'A'), pl('on', 'Shot On Target', 'h', 6, 'A'), pl('blk', 'Shot Blocked', 'h', 8, 'A'),
      pl('og', 'Own Goal', 'h', 9, 'Défenseur'), pl('cor', 'Corner Awarded', 'h', 30, 'A'), pl('', 'Red Card', 'a', 50, 'Milieu'), pl('on', 'Shot On Target', 'a', 70, 'B')];
    const d = document.createElement('div'); d.innerHTML = mxPressure(Object.assign({}, g, { state: 'post' }), {}, ps);
    return { og: d.querySelectorAll('svg.pzch .pzb.og').length, red: d.querySelectorAll('svg.pzch .pzr').length, lg: d.querySelector('.mxlg').textContent, sc: [...d.querySelectorAll('.pzs')].map(e => e.textContent), cc: [...d.querySelectorAll('.pzsum .pzev li')].map(e => e.textContent) }; });
  expect(r.og).toBe(1); expect(r.red).toBe(1); expect(r.sc).toEqual(['0–1']);
  expect(r.lg).toContain('Contre son camp'); expect(r.lg).toContain('Carton rouge');
  expect(r.cc).toEqual(['But contre son camp de Défenseur, 9′ pour IpswichL’adversaire avait 100 % de la pression des 10 minutes d’avant.']);
});
