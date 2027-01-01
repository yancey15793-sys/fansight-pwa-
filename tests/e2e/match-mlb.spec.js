import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Centre de match MLB pendant et après le match (demande n° 64, 25 décembre 2026) : onglets Match, Stats, Joueurs,
// Lancer par lancer et Classement. Vrais résumés ESPN (fixtures/match/mlb.json), allégés des champs que l'app ne lit pas :
// Série mondiale 2026, match 5 (Brewers–Rays, 4-1) et match 4 (gagné par Tampa Bay 4-3 en 12 manches).
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const E = JSON.parse(fs.readFileSync(path.join(DIR, 'mlb.json'), 'utf8'));
const FIN = '401908046', XTRA = '401908045', LIVE = 'simmb';

// le match 5 arrêté au haut de la 6e manche, Frelick au bâton (compte 3-2), coureurs aux 2e et 3e buts : sans feuille
function simmb() {
  const s = structuredClone(E.fin.sum); const CUT = 304;
  s.plays = s.plays.slice(0, CUT + 1); const ids = new Set(s.plays.map(p => String(p.id))); const last = s.plays[s.plays.length - 1];
  s.winprobability = s.winprobability.filter(w => ids.has(String(w.playId)));
  delete s.boxscore; const inn = last.period.number;
  const st = { clock: 0, displayClock: '0:00', period: inn, type: { id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false, description: 'In Progress', detail: `Top ${inn}th`, shortDetail: `Top ${inn}th` } };
  const hit = /^(?:Single|Double|Triple|Home Run|Ground Rule Double|Bunt Single)$/; const side = p => p.period.type === 'Top' ? 'away' : 'home';
  const H = { home: 0, away: 0 }, X = { home: 0, away: 0 };
  s.plays.forEach(p => { if (hit.test(p.type.text)) H[side(p)]++; if (p.type.text === 'Play Result' && /error/.test(p.text || '')) X[side(p) === 'home' ? 'away' : 'home']++; });
  const fix = t => { const tot = t.homeAway === 'home' ? last.homeScore : last.awayScore; t.score = String(tot); t.winner = false; t.hits = H[t.homeAway]; t.errors = X[t.homeAway]; delete t.leaders; delete t.statistics;
    if (t.linescores) { const n = t.homeAway === 'home' ? inn - 1 : inn; t.linescores = t.linescores.slice(0, n); const b = t.linescores.slice(0, n - 1).reduce((a, x) => a + (+(x.displayValue || x.value || 0)), 0); t.linescores[n - 1] = { value: tot - b, displayValue: String(tot - b) }; } };
  s.header.competitions[0].status = st; s.header.competitions[0].competitors.forEach(fix);
  const ev = structuredClone(E.fin.ev); ev.id = LIVE; const c = ev.competitions[0]; c.id = LIVE; ev.status = st; c.status = st; c.competitors.forEach(fix);
  return { ev, sum: s };
}

async function open(page, id, { width } = {}) {
  const L = simmb(); const sums = { [FIN]: E.fin.sum, [XTRA]: E.xtra.sum, [LIVE]: L.sum };
  await page.route(/\/teams\/\d+\/schedule/, r => r.fulfill({ json: { events: [] } }));
  await page.route(/\/summary\?event=/, r => { const k = new URL(r.request().url()).searchParams.get('event'); return sums[k] ? r.fulfill({ json: sums[k] }) : r.fulfill({ json: {} }); });
  if (width) await page.setViewportSize({ width, height: 844 });
  await boot(page); await homeReady(page);
  await page.evaluate(evs => { for (const ev of evs) { const g = normGame(ev, 'mlb'); D.extra[g.id] = g; } }, [E.fin.ev, E.xtra.ev, L.ev]);
  await page.evaluate(() => { const f = findGame; window.findGame = k => D.extra[k] || f(k); });
  await page.evaluate(k => openMatch(k), id);
  await expect(page.locator('#match .mtabs')).toBeVisible();
  await page.waitForFunction(k => D.summary[k] && D.summary[k].j, id);
  await page.waitForTimeout(200);
}
const tabs = page => page.locator('#match .mtabs [data-act="mtab"]');
const boxes = page => page.locator('#match .amb .bxh h2').allTextContents();
const tab = async (page, k) => { await page.locator(`#match .mtabs [data-k="${k}"]`).click(); await page.waitForTimeout(150); };
const box = (page, t) => page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: t }) });
const EN = /\b(struck|singled|doubled|tripled|homered|walked|scored|grounded|flied|lined|popped|relieved|pitches to|stole|challenged|Ball|Strike|Foul)\b/;

test('MLB terminé : probabilité de victoire, lecture à règles fixes, chiffres, lanceurs du match et points en miroir', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, FIN);
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Joueurs', 'Lancer par lancer', 'Classement']);
  expect(await boxes(page)).toEqual(['L’histoire du match', 'Les points', 'Les lanceurs du match', 'En chiffres', 'Probabilité de victoire', 'À savoir', 'Avant ce match']);
  await expect(page.locator('#match .amb', { hasText: 'En ce moment' })).toHaveCount(0); // seulement pendant le match
  const w = box(page, 'Probabilité de victoire');
  await expect(w.locator('.bktk span')).toHaveCount(9);
  await expect(w.locator('svg .now')).toHaveCount(0);
  await expect(box(page, 'L’histoire du match').locator('.mxrd')).toHaveText(['Le point de la victoire est venu au haut de la 5e manche : Hamilton frappe un simple au champ droit, Pratt marque, Mitchell avance au deuxième but.']);
  const k = box(page, 'En chiffres');
  await expect(k).toContainText('Coups sûrs');
  await expect(k).toContainText('Coureurs laissés sur les buts');
  await expect(box(page, 'Les lanceurs du match').locator('.cgp>b')).toHaveText(['Jacob Misiorowski', 'Drew Rasmussen']); await expect(box(page, 'Les lanceurs du match').locator('.cgi span').first()).toHaveText('5,2manches');
  await expect(box(page, 'Les lanceurs du match').locator('.crla').first()).toBeHidden(); // deux cartes, toutes visibles : pas de flèches
  await box(page, 'Les lanceurs du match').locator('.ptmr').click();
  const l = box(page, 'Les lanceurs du match');
  await expect(l.locator('.amkt b')).toHaveText(['Jacob Misiorowski', 'Drew Rasmussen']);
  await expect(l.locator('.amkt em')).toHaveText(['Lanceur gagnant', 'Lanceur perdant']);
  await expect(l.locator('.amkp').first().locator('.amks span').first()).toContainText('5,2');
  const t = box(page, 'Les points');
  await expect(t.locator('.mxmk')).toHaveText(['2e manche', '5e manche', '6e manche', '9e manche']);
  await expect(t.locator('.mxtl').first()).toContainText('Pratt');
  await expect(t.locator('.mxtl', { hasText: 'Ballon sacrifice' })).toContainText('4–0');
  // l'équipe qui se déplace à gauche, comme l'en-tête ; le point des Rays à droite
  await expect(t.locator('.mxtl').last().locator('.mxtm span')).toHaveText('4–1');
  await expect(t.locator('.mxtl').last().locator('.mxtc.a')).toContainText('Simpson');
  expect(errs).toEqual([]);
});

test('MLB terminé : carte des frappes, zone et répertoire des lanceurs, Joueurs et lancer par lancer en français', async ({ page }) => {
  await open(page, FIN);
  await tab(page, 'stats');
  expect(await boxes(page)).toEqual(['Carte des frappes', 'Les lancers', 'Au bâton', 'Au monticule', 'En défense']);
  const c = box(page, 'Carte des frappes');
  await expect(c).toContainText('23 balles frappées en jeu, 8 coups sûrs');
  // le marbre en bas du terrain : toutes les balles au-dessus de lui
  expect(await c.locator('svg circle.m, svg circle.x').evaluateAll(cs => cs.every(e => +e.getAttribute('cy') < 208))).toBe(true);
  const z = box(page, 'Les lancers');
  await expect(z.locator('.mbrh b').first()).toHaveText('Jacob Misiorowski');
  await expect(z.locator('.mbrh small').first()).toContainText('Lanceur partant · 86 lancers');
  await expect(z.locator('.mbpt').first()).toContainText('Rapide à quatre coutures');
  await expect(z.locator('.mbpt').first()).toContainText('162 km/h');
  await expect(z.locator('svg.mbzn rect.zb')).toHaveCount(1);
  await c.locator('[data-act="bk-t"]').nth(1).click();
  await expect(box(page, 'Les lancers').locator('.mbrh b').first()).toHaveText('Drew Rasmussen');
  await expect(box(page, 'Carte des frappes').locator('[data-act="bk-t"]').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'players');
  const j = page.locator('#match .amb.mxjt');
  await expect(j).toHaveCount(2);
  await expect(j.first().locator('.bxh h2')).toHaveText('Brewers');
  await expect(j.first().locator('.nfpg h3')).toHaveText(['Frappeurs', 'Lanceurs']);
  await expect(j.first().locator('.nfpg').first().locator('thead')).toContainText('AB');
  await expect(j.first().locator('.nfpg').first().locator('tbody tr').first()).toContainText('J. Chourio');
  await expect(j.first().locator('.nfpg').last().locator('tbody tr').first()).toContainText('5.2');
  await tab(page, 'pbp');
  const h = page.locator('#match .nfdv');
  await expect(h).toHaveCount(18);
  // la plus récente en haut, toutes fermées après le match
  await expect(h.first().locator('.nfdh b')).toHaveText('Bas de la 9e manche');
  await expect(page.locator('#match .nfdv.on')).toHaveCount(0);
  await page.locator('#match [data-act="nf-f"][data-k="p"]').click();
  await expect(h).toHaveCount(4);
  await h.nth(1).locator('.nfdh').click();
  const o = page.locator('#match .nfdv.on');
  await expect(o.locator('.nfdh b')).toHaveText('Haut de la 6e manche');
  await expect(o.locator('.nfpl.sc').first()).toContainText('Contreras frappe un double au champ gauche, Yelich marque.');
  await expect(o.locator('.nfpl', { hasText: 'Wells remplace Cleavinger au monticule.' })).toHaveCount(1);
  await expect(o.locator('.nfpl', { hasText: 'Turang vole le deuxième but.' })).toHaveCount(1);
  await expect(o.locator('.nfpl', { hasText: 'Frelick est retiré sur trois prises' }).locator('.mbps')).toContainText('Rapide coupée, 145 km/h : balle');
  // aucune action ni aucun lancer en anglais
  const txt = (await o.locator('.nfpl p').allTextContents()).join(' ');
  expect(txt).not.toMatch(EN);
});

test('MLB : chaque résultat d’ESPN des deux matchs se dit en français', async ({ page }) => {
  await open(page, FIN);
  const r = await page.evaluate(([a, b]) => { const out = { ok: 0, ko: [] };
    for (const [id, s] of [['401908046', a], ['401908045', b]]) { const g = findGame(id);
      s.plays.filter(p => p.type.text === 'Play Result' && p.text).forEach(p => { const f = mbFr(g, s, p.text); if (f && !/[A-Za-z]+ (?:to|on|by|out|at) (?:first|second|third|home)\b|\b(scored|walked|singled|relieved)\b/.test(f.t)) out.ok++; else out.ko.push(p.text); }); }
    return out; }, [E.fin.sum, E.xtra.sum]);
  expect(r.ko).toEqual([]);
  expect(r.ok).toBeGreaterThan(180);
});

test('MLB en 12 manches : douze colonnes, la lecture en manche supplémentaire et le releveur gagnant', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, XTRA);
  await expect(box(page, 'Probabilité de victoire').locator('.bktk span')).toHaveCount(12);
  await expect(box(page, 'Probabilité de victoire')).toContainText('Au plus bas, Tampa Bay n’avait que 16 % de chances de gagner selon ESPN, au haut de la 12e manche.');
  await expect(box(page, 'L’histoire du match').locator('.mxrd').last()).toContainText('Le point de la victoire est venu au bas de la 12e manche, en manche supplémentaire : Williamson frappe un simple au champ droit, Fortes marque');
  await box(page, 'Les lanceurs du match').locator('.ptmr').click();
  const l = box(page, 'Les lanceurs du match');
  await expect(l.locator('.amkt b').first()).toHaveText('Ian Seymour');
  await expect(l.locator('.amkt small').first()).toContainText('Releveur');
  await expect(box(page, 'Les points').locator('.mxtl', { hasText: 'Coup de circuit' }).first()).toContainText('119 m');
  expect(errs).toEqual([]);
});

test('MLB en direct (simulation) : la demi-manche, les retraits, le compte, les coureurs et le passage au bâton en cours', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, LIVE);
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Lancer par lancer', 'Classement']);
  expect(await boxes(page)).toEqual(['En ce moment', 'L’histoire du match', 'Les points', 'En chiffres', 'Probabilité de victoire', 'Avant ce match']);
  const s = box(page, 'En ce moment');
  await expect(s.locator('.nfsh b')).toHaveText('Haut de la 6e manche');
  await expect(s.locator('.nfsh small')).toHaveText('Milwaukee au bâton · 0 retrait · compte 3-2');
  await expect(s.locator('.mbdm rect.on')).toHaveCount(2);
  await expect(s.locator('.mbdm')).toHaveAttribute('aria-label', 'Coureurs : deuxième but, troisième but');
  await expect(s.locator('.nfsd')).toHaveText('Au bâton : Sal Frelick (Milwaukee) face à Tyler Wells, 5 lancers dans le match.');
  await expect(s.locator('.nfsl')).toContainText('Turang vole le deuxième but.');
  await expect(box(page, 'Probabilité de victoire').locator('svg .now')).toHaveCount(1);
  await expect(box(page, 'Probabilité de victoire')).toContainText('En ce moment : Tampa Bay 7 %, Milwaukee 93 %.');
  await expect(page.locator('#match .amb', { hasText: 'Les lanceurs du match' })).toHaveCount(0);
  await tab(page, 'pbp');
  const o = page.locator('#match .nfdv.on');
  await expect(o).toHaveCount(1);
  await expect(o).toHaveClass(/live/);
  await expect(o.locator('.nfpl.mbab .dn')).toHaveText('Au bâton · 5 lancers · compte 3-2');
  await expect(o.locator('.nfpl.mbab p').first()).toHaveText('Sal Frelick face à Tyler Wells');
  expect(errs).toEqual([]);
});

test('MLB à 320 px : aucun onglet ne déborde, hors des tableaux de joueurs qui défilent de côté', async ({ page }) => {
  await open(page, FIN, { width: 320 });
  for (const k of ['res', 'stats', 'players', 'pbp']) {
    await tab(page, k);
    const out = await page.evaluate(() => [...document.querySelectorAll('#match *')].filter(e => !e.closest('.hx') && !e.closest('.bkpw') && !e.closest('.lhseg.ncs') && e.getBoundingClientRect().right > innerWidth + 1).length);
    expect(out, k).toBe(0);
  }
});

// Carte des actions (demande du 27 décembre 2026, validée le 28) : en tête de l'onglet Action par action, les actions qu'ESPN place sur le terrain
const lv = page => box(page, 'Carte des actions');
const lvPick = (page, id, k) => page.evaluate(([id, k]) => { const g = findGame(id); const J = D.summary[id].j; const A = g.sport === 'basketball' ? bkLvActs(g, J) : g.sport === 'hockey' ? nhLvActs(g, J) : mbLvActs(g, J);
  let ix = -1; A.forEach((a, n) => { if (a.k === k) ix = n; }); UI.lvg = id; UI.lvi = ix; renderMatch(); return ix; }, [id, k]);

test('carte des actions MLB : le passage au bâton, la balle frappée, les coureurs et les lancers dans la zone', async ({ page }) => {
  await open(page, FIN); await tab(page, 'pbp');
  expect((await boxes(page))[0]).toBe('Carte des actions');
  const b = lv(page);
  await expect(b.locator('.mbof')).toHaveCount(1); await expect(b.locator('.mbbs')).toHaveCount(3);
  await expect(b.locator('.lvhd')).toContainText('au bâton');
  for (let k = 0; k < 14; k++) {
    await b.locator('.lvc').nth(k).click();
    const t = await b.locator('.lvac p').textContent(); expect(t).not.toMatch(EN); expect(t).toContain(' face à ');
    // un lancer numéroté par ligne, autant dans la zone que dans la liste
    const n = await b.locator('.lvmb li').count(); expect(n).toBeGreaterThan(0);
    expect(await b.locator('.lvmb text.zn').count()).toBeLessThanOrEqual(n);
  }
  expect(await lvPick(page, FIN, '2b')).toBeGreaterThan(0);
  await expect(b.locator('.lvtg')).toHaveText('Double'); await expect(b.locator('.lvsh')).toHaveCount(1);
  await expect(b.locator('.lvac p')).toContainText('double');
  // les coureurs : autant de bases pleines que l'en-tête en dit
  const on = await b.locator('.mbbs.on').count(); const hd = await b.locator('.lvhd').textContent();
  expect(on ? /base/.test(hd) : !/base/.test(hd)).toBe(true);
  await lvPick(page, FIN, 'k');
  await expect(b.locator('.lvtg')).toHaveText('Retrait sur prises'); await expect(b.locator('.lvsh')).toHaveCount(0);
  await expect(b.locator('.bxs')).toContainText('passages au bâton');
});

test('carte des actions MLB pendant le match (simulation) et à 320 px', async ({ page }) => {
  await open(page, LIVE, { width: 320 }); await tab(page, 'pbp'); const b = lv(page);
  await expect(b.locator('.lvpu')).toHaveCount(1); await expect(b).not.toContainText('direct');
  expect(await page.evaluate(() => document.querySelector('#match').scrollWidth - document.querySelector('#match').clientWidth)).toBe(0);
});
