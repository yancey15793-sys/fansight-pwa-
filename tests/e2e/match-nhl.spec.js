import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';
import { allEvents, periods, openPeriods, period } from '../support/match.js';

// Centre de match NHL pendant et après le match (demande n° 63, 25 décembre 2026) : onglets Match, Stats, Joueurs,
// Action par action et Classement. Vrais résumés ESPN (fixtures/match/nhl.json), allégés des champs que l'app ne lit pas :
// Maple Leafs–Red Wings du 22 décembre 2026 (3-6, deux buts dans la cage vide) et Blues–Lightning (gagné par St. Louis aux tirs au but).
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const E = JSON.parse(fs.readFileSync(path.join(DIR, 'nhl.json'), 'utf8'));
const FIN = '401892988', SO = '401892983', LIVE = 'simnh';

// le premier match arrêté en 2e période à 14:50 de jeu, pendant la pénalité de Marchenko (Detroit en supériorité numérique) : sans feuille
function simnh() {
  const s = structuredClone(E.fin.sum); const T = 1200 + 14 * 60 + 50;
  const sec = p => { const [m, x] = p.clock.displayValue.split(':'); return (p.period.number - 1) * 1200 + (+m) * 60 + (+x); };
  s.plays = s.plays.filter(p => p.period.number < 2 || (p.period.number === 2 && sec(p) <= T)); const last = s.plays[s.plays.length - 1];
  delete s.boxscore; delete s.leaders;
  const st = { clock: 310, displayClock: '5:10', period: 2, type: { id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false, description: 'In Progress', detail: '5:10 - 2nd Period', shortDetail: '5:10 - 2nd' } };
  const fix = t => { const tot = t.homeAway === 'home' ? last.homeScore : last.awayScore; t.score = String(tot); t.winner = false; delete t.leaders; delete t.statistics;
    if (t.linescores) { t.linescores = t.linescores.slice(0, 2); const b = +(t.linescores[0].displayValue || t.linescores[0].value || 0); t.linescores[1] = { value: tot - b, displayValue: String(tot - b) }; } };
  s.header.competitions[0].status = st; s.header.competitions[0].competitors.forEach(fix);
  const ev = structuredClone(E.fin.ev); ev.id = LIVE; const c = ev.competitions[0]; c.id = LIVE; ev.status = st; c.status = st; c.competitors.forEach(fix);
  return { ev, sum: s };
}

async function open(page, id, { width } = {}) {
  const L = simnh(); const sums = { [FIN]: E.fin.sum, [SO]: E.so.sum, [LIVE]: L.sum };
  // calendriers des équipes (forme de la demande n° 60) : vides ici, la forme est vérifiée dans match-contexte.spec.js
  await page.route(/\/teams\/\d+\/schedule/, r => r.fulfill({ json: { events: [] } }));
  await page.route(/\/summary\?event=/, r => { const k = new URL(r.request().url()).searchParams.get('event'); return sums[k] ? r.fulfill({ json: sums[k] }) : r.fulfill({ json: {} }); });
  if (width) await page.setViewportSize({ width, height: 844 });
  await boot(page); await homeReady(page);
  await page.evaluate(evs => { for (const ev of evs) { const g = normGame(ev, 'nhl'); D.extra[g.id] = g; } }, [E.fin.ev, E.so.ev, L.ev]);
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

test('NHL terminé : pression, lecture à règles fixes, chiffres, trois étoiles, gardiens et temps forts en miroir', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, FIN);
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Joueurs', 'Action par action', 'Classement']);
  expect(await boxes(page)).toEqual(['L’histoire du match', 'Buts et tournants', 'Les trois étoiles', 'Les gardiens', 'En chiffres', 'Pression', 'À savoir', 'Avant ce match']);
  await expect(page.locator('#match .amb', { hasText: 'En ce moment' })).toHaveCount(0); // seulement pendant le match
  await expect(box(page, 'Pression').locator('svg .mxnow')).toHaveCount(0);
  await expect(box(page, 'L’histoire du match').locator('.mxrd')).toHaveText(['Le but de la victoire est celui d’Andrew Copp, en 3e période à 11:00 : le 4e but de Detroit.']);
  const k = box(page, 'En chiffres');
  await expect(k.locator('.stat small')).toHaveText(['Tirs cadrés', 'Tentatives de tir', 'Engagements gagnés', 'Supériorité numérique', 'Mises en échec', 'Minutes de pénalité']);
  await expect(k.locator('.stat').nth(1)).toContainText('57');
  await expect(k.locator('.stat').nth(1)).toContainText('59');
  await expect(k.locator('.stat').nth(3)).toContainText('1/2 · 50 %');
  // l'équipe qui se déplace à gauche, comme l'en-tête
  await expect(k.locator('.amch')).toContainText('TOR');
  await expect(box(page, 'Les trois étoiles').locator('.cgp>b')).toHaveText(['Kirby Dach', 'Auston Matthews', 'Andrew Copp']); await expect(box(page, 'Les trois étoiles').locator('.cgp>small:last-child')).toHaveText(['1re étoile', '2e étoile', '3e étoile']);
  await box(page, 'Les trois étoiles').locator('.ptmr').click(); const s = box(page, 'Les trois étoiles');
  await expect(s.locator('.amkt b')).toHaveText(['Kirby Dach', 'Auston Matthews', 'Andrew Copp']);
  await expect(s.locator('.amkt em')).toHaveText(['1re étoile', '2e étoile', '3e étoile']);
  const gk = box(page, 'Les gardiens');
  await expect(gk.locator('.amkt b')).toHaveText(['Sergei Bobrovsky', 'Michal Postava']);
  await expect(gk.locator('.amkt em')).toHaveText(['Gardien battu', 'Gardien vainqueur']);
  await expect(gk.locator('.amkp').last().locator('.amks')).toContainText('87,5');
  // les buts d'abord, les pénalités au toucher
  const t = box(page, 'Buts et tournants');
  await expect(t.locator('.mxtl')).toHaveCount(9); await expect(t).not.toContainText('Bagarre'); await allEvents(t); await expect(t.locator('.mxtl')).toHaveCount(15);
  await expect(t.locator('.mxmk')).toHaveText(['1re période', '2e période', '3e période']);
  await expect(t.locator('.mxtl').first()).toContainText('Jack Roslovic');
  await expect(t.locator('.mxtl').first()).toContainText('Passes d’Auston Matthews et de Jake McCabe · tir sec');
  await expect(t.locator('.mxtl', { hasText: 'Marco Kasper' }).last()).toContainText('supériorité numérique');
  await expect(t.locator('.mxtl', { hasText: 'Easton Cowan' }).first()).toContainText('Bagarre · 5 min');
  await expect(t.locator('.mxtl').last()).toContainText('Sans passe · tir sec · cage vide');
  await expect(t.locator('.mxtl').last().locator('.mxtm b')).toHaveText('3–6');
  expect(errs).toEqual([]);
});

test('NHL terminé : carte des tirs ramenée vers une cage, zones, Stats, Joueurs par rôle et action par action en français', async ({ page }) => {
  await open(page, FIN);
  await tab(page, 'stats');
  expect(await boxes(page)).toEqual(['Carte des tirs', 'Situations spéciales', 'Tirs', 'Engagements et palet', 'Discipline', 'Par période']);
  const m = box(page, 'Carte des tirs');
  await expect(m).toContainText('3 buts, 21 arrêtés, 17 non cadrés');
  await expect(m.locator('svg circle.g')).toHaveCount(3);
  // tous les tirs d'une équipe vers la même cage (x de 0 à 100, ligne bleue à 25, cage à 89) malgré le changement de côté à chaque période
  const xs = await m.locator('svg circle.m, svg circle.g, svg circle.x').evaluateAll(c => c.map(e => +e.getAttribute('cx')));
  expect(xs.filter(x => x >= 25).length).toBeGreaterThan(xs.length * 0.85);
  expect(await m.locator('svg circle.g').evaluateAll(c => c.every(e => +e.getAttribute('cx') > 60))).toBe(true);
  await expect(m).toContainText('1 but sur 27');
  await m.locator('[data-act="bk-t"]').nth(1).click();
  await expect(box(page, 'Carte des tirs')).toContainText('6 buts');
  await expect(box(page, 'Situations spéciales')).toContainText('Buts dans la cage vide');
  await tab(page, 'players');
  const j = page.locator('#match .amb.mxjt');
  await expect(j).toHaveCount(2);
  await expect(j.first().locator('.bxh h2')).toHaveText('Maple Leafs');
  await expect(j.first().locator('.nfpg h3')).toHaveText(['Attaquants', 'Défenseurs', 'Gardiens']);
  await expect(j.first().locator('.nfpg').first().locator('tbody tr').first()).toContainText('A. Matthews');
  await expect(j.first().locator('.nfpg').first().locator('tbody tr').first()).toContainText('7/19');
  await tab(page, 'pbp');
  // la dernière période ouverte, les autres repliées avec leur score de fin
  expect(await periods(page)).toEqual(['3e période', '2e période', '1re période']); await expect(page.locator('#match .nfdv.on')).toHaveCount(1); await expect(period(page, 3)).toHaveClass(/\bon\b/);
  await expect(page.locator('#match .nfdh .s')).toHaveText(['3-6', '1-3', '1-2']); // ceux qu'ESPN donne période par période
  await openPeriods(page);
  const all = await page.locator('#match .bkp').count(); expect(all).toBeGreaterThan(150);
  // la plus récente en haut
  await expect(page.locator('#match .mxmk').first()).toContainText('Fin du match');
  await expect(page.locator('#match .bkp.sc').first()).toContainText('But de Lucas Raymond (Red Wings) sur un tir sec dans la cage vide, son 14e de la saison. Sans passe.');
  await page.locator('#match [data-act="bk-f"][data-k="p"]').click();
  await expect(page.locator('#match .bkp')).toHaveCount(15); // 9 buts et 6 pénalités
  await expect(period(page, 1).locator('.bkp')).toHaveCount(4);
  await expect(page.locator('#match .bkp', { hasText: 'Pénalité contre Marco Kasper' })).toContainText('retenue');
  await page.locator('#match [data-act="bk-f"][data-k="a"]').click();
  // aucune action en anglais
  const txt = (await page.locator('#match .bkp p').allTextContents()).join(' ');
  expect(txt).not.toMatch(/\b(saved by|blocked by|Wrist Shot|Snap Shot|Faceoff won|Hit by|Giveaway|Takeaway|against)\b/);
});

test('NHL aux tirs au but : la lecture, chaque tir au but dans les temps forts et l’onglet TAB', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, SO);
  await expect(box(page, 'L’histoire du match').locator('.mxrd').first()).toHaveText('St. Louis l’emporte aux tirs au but : 1 sur 3, contre 0 sur 3 pour Tampa Bay.');
  const t = box(page, 'Buts et tournants');
  await expect(t.locator('.mxmk').last()).toHaveText('Tirs au but');
  await expect(t.locator('.mxtl', { hasText: 'Tir au but' })).toHaveCount(6);
  await expect(t.locator('.mxtl', { hasText: 'Connor McMichael' })).toContainText('Tir au but réussi');
  await expect(t.locator('.mxtl').last().locator('.mxtm')).toContainText('1–0');
  await tab(page, 'players');
  await expect(page.locator('#match .amb.mxjt').first().locator('.nfpg').last().locator('thead')).toContainText('TAB');
  await tab(page, 'pbp');
  expect(await periods(page)).toEqual(['Tirs au but', 'Prolongation', '3e période', '2e période', '1re période']); await openPeriods(page);
  await expect(page.locator('#match .bkp').first()).toContainText('Tir au but réussi par Connor McMichael (tir sec).');
  await expect(page.locator('#match .bkp', { hasText: 'Anthony Cirelli' }).first()).toContainText('Tir au but d’Anthony Cirelli, arrêté par Joel Hofer.');
  expect(errs).toEqual([]);
});

test('NHL en direct (simulation) : la situation déduite des pénalités, le trait du moment, sans onglet Joueurs ni feuille', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, LIVE);
  await expect(tabs(page)).toHaveText(['Match', 'Stats', 'Action par action', 'Classement']);
  expect((await boxes(page))[0]).toBe('En ce moment');
  const s = box(page, 'En ce moment');
  await expect(s.locator('.nfsh b')).toHaveText('Supériorité numérique pour Detroit, 5 contre 4');
  await expect(s.locator('.nfsh small')).toHaveText('2e période · dernière action à 13:52 · 1:52 de pénalité à jouer');
  await expect(s.locator('.nfsd')).toHaveText('Tirs cadrés dans cette période : Maple Leafs 4, Red Wings 10.');
  await expect(s.locator('.nfsl')).toContainText('Tir sec de Teddy Blueger (Maple Leafs), arrêté par Michal Postava.');
  await expect(box(page, 'Pression').locator('svg .mxnow')).toHaveCount(1);
  await expect(page.locator('#match .amb', { hasText: 'Les trois étoiles' })).toHaveCount(0);
  await expect(page.locator('#match .amb', { hasText: 'Les gardiens' })).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('NHL à 320 px : aucun onglet ne déborde, hors des tableaux de joueurs qui défilent de côté', async ({ page }) => {
  await open(page, FIN, { width: 320 });
  for (const k of ['res', 'stats', 'players', 'pbp']) {
    await tab(page, k);
    const out = await page.evaluate(() => [...document.querySelectorAll('#match *')].filter(e => !e.closest('.hx') && !e.closest('.bkpw') && !e.closest('.lhseg.ncs') && e.getBoundingClientRect().right > innerWidth + 1).length);
    expect(out, k).toBe(0);
  }
});

// demande n° 78 : la Pression du hockey, avec un palet par but et le détail d'une tranche en temps de période
test('Pression NHL : palets, score après chaque but, tranche en temps de période, pas de « contre le cours du jeu » dans la cage vide', async ({ page }) => {
  await open(page, FIN);
  const P = box(page, 'Pression');
  await expect(P.locator('svg.pzch .pzk')).toHaveCount(9);
  await expect(P.locator('svg.pzch .pzs')).toHaveText(['0–1', '1–1', '2–1', '3–1', '4–1', '4–2', '4–3', '5–3', '6–3']);
  await expect(P.locator('.pzp .pzpl')).toHaveText(['1re période', '2e période', '3e période']);
  await expect(P.locator('.pzh', { hasText: 'Contre le cours du jeu' })).toHaveCount(0);
  await P.locator('.pzo button').nth(2).click();
  await expect(P.locator('.pzd .pzdh b')).toHaveText('1re période, de 10:00 à 15:00');
});

// Carte des actions (demande du 27 décembre 2026, validée le 28) : en tête de l'onglet Action par action, les actions qu'ESPN place sur le terrain
const lv = page => box(page, 'Carte des actions');
const lvPick = (page, id, k) => page.evaluate(([id, k]) => { const g = findGame(id); const J = D.summary[id].j; const A = g.sport === 'basketball' ? bkLvActs(g, J) : g.sport === 'hockey' ? nhLvActs(g, J) : mbLvActs(g, J);
  let ix = -1; A.forEach((a, n) => { if (a.k === k) ix = n; }); UI.lvg = id; UI.lvi = ix; renderMatch(); return ix; }, [id, k]);

test('carte des actions NHL : la patinoire entière, un but va dans la cage, les actions en français', async ({ page }) => {
  await open(page, SO); await tab(page, 'pbp');
  expect((await boxes(page))[0]).toBe('Carte des actions');
  const b = lv(page);
  await expect(b.locator('.nhic')).toHaveCount(1); await expect(b.locator('.lvc')).toHaveCount(14);
  for (let k = 0; k < 14; k++) {
    await b.locator('.lvc').nth(k).click();
    expect(await b.locator('.lvac p').textContent()).not.toMatch(/\b(shot|saved by|blocked by|faceoff|won|hit|giveaway|takeaway)\b/i);
  }
  expect(await lvPick(page, SO, 'goal')).toBeGreaterThan(0);
  await expect(b.locator('.lvtg')).toHaveText('But'); await expect(b.locator('.lvgo')).toHaveCount(1);
  await expect(b.locator('.lvac p')).toContainText('But de');
  await lvPick(page, SO, 'hit');
  await expect(b.locator('.lvtg')).toHaveText('Mise en échec'); await expect(b.locator('.lvsh')).toHaveCount(0);
  await expect(b.locator('.bxs')).toContainText('actions situées par ESPN');
  await expect(b).not.toContainText('Tirs au but'); // la séance de tirs au but n'est pas sur la carte
});

test('carte des actions NHL pendant le match (simulation) et à 320 px', async ({ page }) => {
  await open(page, LIVE, { width: 320 }); await tab(page, 'pbp'); const b = lv(page);
  await expect(b.locator('.lvpu')).toHaveCount(1); await expect(b).not.toContainText('direct');
  expect(await page.evaluate(() => document.querySelector('#match').scrollWidth - document.querySelector('#match').clientWidth)).toBe(0);
});
