import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Carte du direct (27 décembre 2026) : les actions situées par ESPN sur une pelouse verte inclinée. Données du centre de match football (demande n° 58, 24 décembre 2026) : onglets Match, Stats,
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


const lv = page => box(page, 'Carte du direct');

test('match terminé : la carte s’ouvre sur la dernière action, la frise et les flèches la parcourent', async ({ page }) => {
  await open(page, BHA);
  expect((await boxes(page))[0]).toBe('Carte du direct');
  const b = lv(page);
  await expect(b.locator('.lvon')).toHaveCount(0); // pas de « En direct » après le match
  await expect(b.locator('.lvpu')).toHaveCount(0);
  await expect(b.locator('.lvhd')).toContainText('Brighton'); await expect(b.locator('.lvhd')).toContainText('Ipswich');
  await expect(b.locator('.lvc')).toHaveCount(14);
  await expect(b.locator('.lvc').last()).toHaveClass(/on/);
  await expect(b.locator('.lvb').last()).toBeDisabled();
  await expect(b.locator('.bxs')).toContainText('58 actions situées par ESPN') // les fautes en double (faute commise, coup franc obtenu) comptent une fois;
  // le but de la tête de la 82e : tracé jusqu'au but, rond blanc au bout, texte du minute par minute
  await b.locator('.lvc', { hasText: "82'" }).filter({ hasText: 'But' }).click();
  await expect(b.locator('.lvc.on')).toContainText("82'");
  await expect(b.locator('.lvtg')).toHaveText('But');
  await expect(b.locator('.lvsh')).toHaveCount(1); await expect(b.locator('.lvgo')).toHaveCount(1);
  await expect(b.locator('.lvac p b')).toHaveText(/^But ! Brighton 4, Ipswich 0\./);
  // la flèche de gauche recule d'une action
  const before = await b.locator('.lvc.on').textContent();
  await b.locator('.lvb').first().click();
  await expect(b.locator('.lvc.on')).not.toHaveText(before);
  // un point par action, aux couleurs du club (Brighton attaque vers la droite)
  await expect(b.locator('.lvpt')).toHaveCount(1);
  await expect(page.locator('#match .tcx .lvbox')).toHaveCount(1);
});

test('en direct à la 67e : la dernière action clignote, « Revenir au direct » ramène à elle', async ({ page }) => {
  await open(page, LIVE);
  const b = lv(page);
  await expect(b.locator('.lvon')).toHaveText('En direct');
  await expect(b.locator('.lvc.on')).toContainText("67'"); await expect(b.locator('.lvc.on')).toContainText('Hors-jeu');
  await expect(b.locator('.lvtg')).toHaveText('Hors-jeu');
  await expect(b.locator('.lvpu')).toHaveCount(1);
  await expect(b.locator('.lvac p')).toHaveText('Hors-jeu de Charalampos Kostoulas (Brighton).'); // le joueur hors-jeu, pas le passeur d'ESPN
  await b.locator('.lvb').first().click();
  await expect(b.locator('.lvpu')).toHaveCount(0);
  await expect(b.locator('.lvbk')).toHaveText('Revenir au direct');
  await b.locator('.lvbk').click();
  await expect(b.locator('.lvon')).toHaveText('En direct');
  await expect(b.locator('.lvc.on')).toContainText('Hors-jeu');
  // la frise montre l'action choisie
  expect(await b.locator('.lvfr').evaluate(f => { const on = f.querySelector('.on').getBoundingClientRect(), r = f.getBoundingClientRect(); return on.left >= r.left - 1 && on.right <= r.right + 1; })).toBe(true);
});

test('sans actions situées (Olympiakos–AEK), pas de carte', async ({ page }) => {
  await open(page, OLY);
  await expect(lv(page)).toHaveCount(0);
});

test('à 320 px, la carte tient dans l’écran', async ({ page }) => {
  await open(page, BHA, { width: 320 });
  await expect(lv(page)).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

// l'animation (27 décembre 2026) : le ballon suit le tracé, Lecture enchaîne les actions seule, un choix à la main l'arrête
test('le ballon suit le tracé du tir, Lecture enchaîne les actions puis s’arrête sur la dernière', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-17T22:18:00Z') });
  await open(page, BHA);
  const b = lv(page);
  await expect(b.locator('.lvbl animateMotion')).toHaveCount(1); // le but de la 82e : le ballon part du tireur
  await expect(b.locator('.lvsh')).toHaveAttribute('pathLength', '1');
  // Lecture depuis la dernière action : on repart dix actions plus tôt
  await b.locator('.lvpl').click();
  await expect(b.locator('.lvpl')).toHaveAttribute('aria-pressed', 'true');
  await expect(b.locator('.lvpl')).toHaveAttribute('aria-label', 'Mettre en pause');
  const at = async () => +(await b.locator('.lvc.on').getAttribute('data-k'));
  const n = await page.evaluate(() => +document.querySelector('#match .lvbox').dataset.n);
  expect(await at()).toBe(n - 10);
  await page.clock.runFor(2700); expect(await at()).toBe(n - 9);
  await page.clock.runFor(2700); expect(await at()).toBe(n - 8);
  // un choix à la main arrête la lecture
  await b.locator('.lvb[aria-label="Action précédente"]').click();
  await expect(b.locator('.lvpl')).toHaveAttribute('aria-pressed', 'false');
  const k = await at(); await page.clock.runFor(6000); expect(await at()).toBe(k);
  // jusqu'au bout : la lecture s'arrête sur la dernière action
  await b.locator('.lvpl').click(); await page.clock.runFor(2700 * 12);
  expect(await at()).toBe(n - 1); await expect(b.locator('.lvpl')).toHaveAttribute('aria-pressed', 'false');
});

test('« Réduire les animations » : le ballon est posé à l’arrivée, sans trajet', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, BHA);
  const b = lv(page);
  await expect(b.locator('.lvbl')).toHaveCount(1); await expect(b.locator('.lvbl animateMotion')).toHaveCount(0);
  expect(await b.locator('.lvsh').evaluate(e => getComputedStyle(e).animationName)).toBe('none');
});

test('l’animation ne se rejoue pas quand la page se redessine sans nouvelle action', async ({ page }) => {
  await open(page, BHA);
  const b = lv(page);
  const same = () => page.evaluate(() => document.querySelector('#match .lvtl')._vu === 1);
  await page.evaluate(() => { document.querySelector('#match .lvtl')._vu = 1; renderMatch(); });
  expect(await same()).toBe(true); // le même terrain, pas un neuf : le tracé ne repart pas de zéro
  await b.locator('.lvb[aria-label="Action précédente"]').click(); // une autre action : un terrain neuf, l'animation repart
  await expect(b.locator('.lvc.on')).not.toHaveAttribute('data-k', String(await page.evaluate(() => +document.querySelector('#match .lvbox').dataset.n - 1)));
  expect(await same()).toBe(false);
});
