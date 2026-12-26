import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Demande n° 72, partie 4 (prototype validé le 26 décembre 2026) : partager le score d'un match en image.
// Une carte de 1080 × 1350 dessinée dans un canvas d'après ESPN, l'icône de partage dans l'en-tête du centre de match,
// la feuille de partage du système dans le toucher, sinon un aperçu. Vrais résumés ESPN de fixtures/match :
// Brighton–Ipswich (4-0), Jazz–Knicks, un match NHL, la NFL et la Série mondiale.
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const J = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const E = J('espn.json'), BK = J('basket.json'), NH = J('nhl.json'), NF = J('nfl.json'), MB = J('mlb.json');
const BHA = '401878739', NY = '401910178', NHF = '401892988', NFL = '401873139', MLB = '401908046', LIVE = '990878739', PRE = '990878740'; // numéros comme ceux d'ESPN : la cloche ne vient qu'avec eux

function variants() {
  const live = structuredClone(E.ev[BHA]); live.id = LIVE; live.competitions[0].id = LIVE;
  const st = { clock: 4020, displayClock: "67'", period: 2, type: { id: '2', name: 'STATUS_SECOND_HALF', state: 'in', completed: false, description: 'Second Half', detail: "67'", shortDetail: "67'" } };
  live.status = st; live.competitions[0].status = st; live.competitions[0].competitors.forEach(t => { t.winner = false; });
  const pre = structuredClone(E.ev[BHA]); pre.id = PRE; pre.competitions[0].id = PRE; pre.date = '2026-12-20T14:00Z';
  const ps = { clock: 0, displayClock: '0\'', period: 0, type: { id: '1', name: 'STATUS_SCHEDULED', state: 'pre', completed: false, description: 'Scheduled', detail: '', shortDetail: '' } };
  pre.status = ps; pre.competitions[0].status = ps; pre.competitions[0].competitors.forEach(t => { t.score = ''; t.winner = false; });
  return { live, pre };
}

// share : remplace la feuille de partage du système (absente de Chromium) par un relevé des appels
async function open(page, id, { share = false } = {}) {
  const V = variants();
  const sums = { [BHA]: E.sum[BHA], [LIVE]: E.sum[BHA], [NY]: BK.sum[NY], [NHF]: NH.fin.sum, [NFL]: NF.sum, [MLB]: MB.fin.sum };
  await page.route(/\/summary\?event=/, r => { const k = new URL(r.request().url()).searchParams.get('event'); return sums[k] ? r.fulfill({ json: sums[k] }) : r.fulfill({ json: {} }); });
  await page.addInitScript(on => {
    if (!on) { try { delete Navigator.prototype.share; delete Navigator.prototype.canShare; } catch (e) { } return; }
    window.__shared = [];
    navigator.canShare = d => !!(d && d.files && d.files.length && d.files.every(f => f instanceof File));
    navigator.share = async d => { window.__shared.push({ n: d.files.map(f => f.name), t: d.files.map(f => f.type), sz: d.files.map(f => f.size), text: d.text }); };
  }, share);
  await boot(page); await homeReady(page);
  await page.evaluate(evs => { for (const [lk, ev] of evs) { const g = normGame(ev, lk); D.extra[g.id] = g; } },
    [['pl', E.ev[BHA]], ['pl', V.live], ['pl', V.pre], ['nba', BK.ev[NY]], ['nhl', NH.fin.ev], ['nfl', NF.ev], ['mlb', MB.fin.ev]]);
  await page.evaluate(id => openMatch(id), id);
  if (id !== PRE) await page.waitForFunction(k => D.summary[k] && D.summary[k].j, id);
}
const head = page => page.locator('#match-in .mhead');
// la carte telle que l'app la prépare : taille de l'image décodée
const card = (page, id) => page.evaluate(async id => { const g = findGame(id); const ok = await shReady(g); if (!ok) return null; const b = await createImageBitmap(SH.blob); return { w: b.width, h: b.height, type: SH.blob.type, name: SH.file && SH.file.name }; }, id);

test('l’icône de partage : à la place vide après le match, à gauche de la cloche pendant le direct, jamais avant le match', async ({ page }) => {
  await open(page, BHA);
  await expect(head(page).locator('.shb')).toHaveAttribute('aria-label', 'Partager le score en image');
  await expect(head(page).locator('.albell')).toHaveCount(0);
  await expect(head(page)).not.toHaveClass(/\btwo\b/);
  await page.evaluate(() => closeMatch());
  await page.evaluate(id => openMatch(id), LIVE); await page.waitForFunction(k => D.summary[k] && D.summary[k].j, LIVE);
  await expect(head(page).locator('.mhr > *')).toHaveCount(2);
  await expect(head(page).locator('.mhr > .shb + .albell')).toHaveCount(1); // le partage à gauche de la cloche
  await expect(head(page)).toHaveClass(/\btwo\b/);
  // le titre reste centré entre les boutons
  // mesuré dans l'en-tête lui-même : le centre de match peut encore glisser à l'écran
  const c = await page.evaluate(() => { const h = document.querySelector('#match-in .mhead').getBoundingClientRect(), r = document.querySelector('#match-in .mhead .ct').getBoundingClientRect(); return Math.round(r.left + r.width / 2 - (h.left + h.width / 2)); });
  expect(Math.abs(c)).toBeLessThanOrEqual(2);
  await page.evaluate(() => closeMatch());
  await page.evaluate(id => openMatch(id), PRE); await page.waitForTimeout(300);
  await expect(head(page).locator('.shb')).toHaveCount(0);
});

test('mode sans spoiler : pas d’icône tant que le score est masqué, elle revient après « Révéler le score »', async ({ page }) => {
  await open(page, BHA);
  await page.evaluate(() => { S.spoiler.pl = true; renderMatch(); });
  await expect(head(page).locator('.shb')).toHaveCount(0);
  await page.locator('#match-in .score [data-act="reveal"]').click();
  await expect(head(page).locator('.shb')).toHaveCount(1);
});

test('football : la carte (1080 × 1350, PNG), les buteurs regroupés par joueur, l’état et la phrase partagée', async ({ page }) => {
  await open(page, BHA);
  const r = await page.evaluate(id => { const g = findGame(id); const j = D.summary[id].j; const G = shGoals(g, j);
    const fmt = x => x.who + ' ' + x.m.join(', ');
    return { h: G.h.map(fmt), a: G.a.map(fmt), st: shState(g), ph: shPhase(g, j), text: shText(g), date: shDate(g), name: shName(g) }; }, BHA);
  expect(r.h).toEqual(['Diego Gómez 36\', 59\'', 'Pascal Gross 68\'', 'Yankuba Minteh 82\'']); // les cartons jaunes n'y sont pas
  expect(r.a).toEqual([]);
  expect(r.st).toEqual({ live: false, t: 'Terminé' });
  expect(r.text).toBe('Brighton & Hove Albion 4 – 0 Ipswich Town · Premier League');
  expect(r.date).toBe('Dimanche 20 décembre 2026 · American Express Stadium');
  expect(r.name).toBe('FanSight-BHA-IPS.png');
  const c = await card(page, BHA);
  expect(c).toEqual({ w: 1080, h: 1350, type: 'image/png', name: 'FanSight-BHA-IPS.png' });
});

test('football en direct : « En direct » avec la minute et la mi-temps, la carte refaite quand le match change', async ({ page }) => {
  await open(page, LIVE);
  const st = await page.evaluate(id => shState(findGame(id)), LIVE);
  expect(st).toEqual({ live: true, t: 'En direct · 67\' · 2e mi-temps' });
  expect(await page.evaluate(id => shText(findGame(id)), LIVE)).toMatch(/· en direct$/);
  await page.waitForFunction(id => SH.id === id && !!SH.blob && SH.sig === shSig(findGame(id)), LIVE); // préparée d'avance
  const sig = await page.evaluate(() => SH.sig);
  await page.evaluate(id => { const g = findGame(id); g.clock = "71'"; renderMatch(); }, LIVE);
  await page.waitForFunction(([id, s]) => SH.id === id && SH.sig !== s && SH.sig === shSig(findGame(id)) && !SH.busy, [LIVE, sig]);
});

test('le toucher ouvre la feuille de partage du système avec l’image et la phrase, sans aperçu', async ({ page }) => {
  await open(page, BHA, { share: true });
  await page.waitForFunction(id => SH.id === id && !!SH.file && SH.sig === shSig(findGame(id)), BHA);
  await head(page).locator('.shb').click();
  await page.waitForFunction(() => window.__shared.length === 1);
  const s = await page.evaluate(() => window.__shared[0]);
  expect(s.n).toEqual(['FanSight-BHA-IPS.png']); expect(s.t).toEqual(['image/png']); expect(s.sz[0]).toBeGreaterThan(10000);
  expect(s.text).toBe('Brighton & Hove Albion 4 – 0 Ipswich Town · Premier League');
  await expect(page.locator('#sheet')).not.toHaveClass(/\bon\b/);
});

test('sans partage de fichier : l’aperçu de l’image, « Enregistrer l’image » et l’appui long', async ({ page }) => {
  await open(page, BHA);
  await head(page).locator('.shb').click();
  await expect(page.locator('#sheet-in h2')).toHaveText('Partager le score');
  const img = page.locator('#sheet-in .shpv img');
  await expect(img).toHaveAttribute('alt', 'Brighton & Hove Albion 4 – 0 Ipswich Town · Premier League');
  await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth)).toBe(1080);
  await expect(page.locator('#sheet-in [data-act="sh-go"]')).toHaveCount(0);
  await expect(page.locator('#sheet-in a[download="FanSight-BHA-IPS.png"]')).toHaveText('Enregistrer l’image');
  await expect(page.locator('#sheet-in .shnt')).toContainText('touche l’image longuement');
});

test('NBA : tableau par quart-temps et meilleur marqueur de chaque équipe, l’équipe de l’extérieur d’abord', async ({ page }) => {
  await open(page, NY);
  const r = await page.evaluate(id => { const g = findGame(id); const j = D.summary[id].j; const T = shTable(g);
    return { sides: shSides(g).map(t => t.abbr), head: T.head, rows: T.rows.map(x => [x.t.abbr, x.v.length, x.tot]), stars: shStars(g, j).map(p => [p.t.abbr, p.n, p.s]) }; }, NY);
  expect(r.head).toEqual(['1', '2', '3', '4']);
  expect(r.rows.map(x => x[0])).toEqual(r.sides);
  expect(r.stars.map(x => x[0])).toEqual(r.sides);
  for (const [, n, s] of r.stars) { expect(n.length).toBeGreaterThan(2); expect(s).toMatch(/^\d+ pts, \d+ reb, \d+ pd$/); }
  expect(await card(page, NY)).toMatchObject({ w: 1080, h: 1350 });
});

test('NFL, NHL et MLB : le passeur en français, les trois étoiles, les lanceurs du match', async ({ page }) => {
  await open(page, NFL);
  const nf = await page.evaluate(id => shStars(findGame(id), D.summary[id].j).map(p => [p.l, p.s]), NFL);
  expect(nf.length).toBe(2);
  for (const [l, s] of nf) { expect(l).toBe('Passe'); expect(s).toMatch(/^\d+ sur \d+, -?\d+ yards/); expect(s).not.toMatch(/YDS|INT\b/); }
  expect(await card(page, NFL)).toMatchObject({ w: 1080, h: 1350 });
  await page.evaluate(() => closeMatch());
  await page.evaluate(id => openMatch(id), NHF); await page.waitForFunction(k => D.summary[k] && D.summary[k].j, NHF);
  const nh = await page.evaluate(id => ({ s: shStars(findGame(id), D.summary[id].j).map(p => [p.l, p.s]), h: shTable(findGame(id)).head }), NHF);
  expect(nh.s.map(x => x[0])).toEqual(['1re étoile', '2e étoile', '3e étoile']);
  for (const [, s] of nh.s) expect(s).toMatch(/^(\d+ (but|buts|passe|passes|arrêt|arrêts)(, )?)+$/);
  expect(nh.h.slice(0, 3)).toEqual(['1', '2', '3']);
  expect(await card(page, NHF)).toMatchObject({ w: 1080, h: 1350 });
  await page.evaluate(() => closeMatch());
  await page.evaluate(id => openMatch(id), MLB); await page.waitForFunction(k => D.summary[k] && D.summary[k].j, MLB);
  const mb = await page.evaluate(id => shStars(findGame(id), D.summary[id].j).map(p => [p.l, p.s]), MLB);
  expect(mb.map(x => x[0]).slice(0, 2)).toEqual(['Lanceur gagnant', 'Lanceur perdant']);
  for (const [, s] of mb) expect(s).toMatch(/manches?, \d+ points? mérités?, \d+ retraits? sur prises/);
  expect(await card(page, MLB)).toMatchObject({ w: 1080, h: 1350 });
});
