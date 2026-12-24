import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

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
  expect(await boxes(page)).toEqual(['Pression', 'Lecture FanSight', 'En chiffres', 'Temps forts', 'Le stade']); // le lieu en bas depuis la demande n° 60
  await expect(box(page, 'Pression').locator('.bxs')).toContainText('Calcul FanSight');
  await expect(box(page, 'Pression').locator('.mxgl')).not.toHaveCount(0);
  await expect(box(page, 'Lecture FanSight').locator('.mxrd').first()).toHaveText('Brighton a pris le dessus entre la 5e et la 20e minute : 7 tirs contre 0.');
  // pas d'xG : API-Football n'a pas ce match ; la ligne disparaît
  await expect(box(page, 'En chiffres')).not.toContainText('xG');
  // temps forts : le club qui reçoit à gauche, celui qui se déplace à droite, repères en français
  const tl = box(page, 'Temps forts');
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
  await expect(box(page, 'Lecture FanSight').locator('.mxrd').first()).toHaveText('Brighton a tiré 3 fois ces 15 dernières minutes, Ipswich pas une fois.');
  await expect(box(page, 'Temps forts').locator('.mxtc')).not.toContainText(['Yankuba Minteh']);
});

test('xG et notes d’API-Football : chiffres, mieux notés, onglet Joueurs ; sans tirs détaillés, pas de courbe', async ({ page }) => {
  await open(page, OLY, { af: AFM });
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Minute par minute', 'Joueurs', 'Compos']);
  expect(await boxes(page)).toEqual(['En chiffres', 'Les mieux notés', 'Temps forts', 'Le stade']);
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
