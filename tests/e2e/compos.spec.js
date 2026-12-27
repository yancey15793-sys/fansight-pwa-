import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Compositions sur un terrain (27 décembre 2026) : l'onglet Compos d'un match de football montre les deux onze face à face,
// placés par la formation et le poste d'ESPN, avec maillots aux couleurs du match, marques (buts, passes décisives, cartons,
// sorties) et remplaçants en bas. Vrais résumés ESPN (fixtures/match/espn.json) : Brighton–Ipswich et Olympiakos–AEK.
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const E = JSON.parse(fs.readFileSync(path.join(DIR, 'espn.json'), 'utf8'));
const AFM = JSON.parse(fs.readFileSync(path.join(DIR, 'afm-olympiakos.json'), 'utf8'));
const BHA = '401878739', OLY = '401896717';

async function open(page, id, { af = null, sum = null, width } = {}) {
  const sums = { [BHA]: E.sum[BHA], [OLY]: E.sum[OLY], ...(sum ? { [id]: sum } : {}) };
  await page.route(/\/summary\?event=/, r => { const k = new URL(r.request().url()).searchParams.get('event'); return sums[k] ? r.fulfill({ json: sums[k] }) : r.fulfill({ json: {} }); });
  await page.route(/workers\.dev\/\?afm=1/, r => r.fulfill({ json: af || { ok: false, why: 'hors de la fenêtre' }, headers: { 'access-control-allow-origin': '*' } }));
  if (width) await page.setViewportSize({ width, height: 844 });
  await boot(page); await homeReady(page);
  await page.evaluate(([evs]) => {
    LEAGUES.gre = { name: 'Super League grecque', col: '#ffffff', abbr: 'SLG', sport: 'soccer', lg: 'gre.1', sub: 'Football · Grèce', kw: [], logo: '', cup: 'nat' };
    for (const [k, lk, ev] of evs) { const g = normGame(ev, lk); D.extra[g.id] = g; }
  }, [[[BHA, 'pl', E.ev[BHA]], [OLY, 'gre', E.ev[OLY]]]]);
  await page.evaluate(k => openMatch(k), id);
  await expect(page.locator('#match .mtabs')).toBeVisible();
  await expect(page.locator('#match .skel')).toHaveCount(0);
  await page.locator('#match .mtabs [data-k="lineup"]').click();
}
const box = (page, t) => page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: t }) });
const shirt = (half, n) => half.locator('.lup', { has: half.page().locator(`.lush text:text-is("${n}")`) });

test('match terminé : deux onze face à face, formation, maillots, buts, passes, cartons, sorties', async ({ page }) => {
  await open(page, BHA);
  const lu = box(page, 'Compositions');
  await expect(lu.locator('.luhd b')).toHaveText(['Brighton', 'Ipswich']); // le club qui reçoit en haut
  await expect(lu.locator('.luhd .xifm')).toHaveText(['4-2-3-1', '3-4-2-1']);
  const [H, A] = [lu.locator('.luh.luhi'), lu.locator('.luh.luho')];
  await expect(H.locator('.lup')).toHaveCount(11); await expect(A.locator('.lup')).toHaveCount(11);
  // lignes : 1-4-2-3-1 en haut ; en bas, l'attaque d'abord (vers le centre), le gardien tout en bas
  expect(await H.locator('.lul').evaluateAll(ls => ls.map(l => l.children.length))).toEqual([1, 4, 2, 3, 1]);
  expect(await A.locator('.lul').evaluateAll(ls => ls.map(l => l.children.length))).toEqual([1, 2, 4, 3, 1]);
  await expect(H.locator('.lul').first().locator('.lush')).toHaveClass(/gk/);
  await expect(A.locator('.lul').last().locator('.lush')).toHaveClass(/gk/);
  // maillot à la couleur portée (ESPN : uniform.color), le numéro dessus en contraste
  expect(await H.locator('.lush:not(.gk) path').first().evaluate(p => p.style.fill)).toBe('rgb(1, 70, 139)');
  // n° 25 : deux buts et sorti à la 80e ; n° 29 : deux passes décisives ; n° 24 d'Ipswich : carton jaune
  const p25 = shirt(H, '25');
  await expect(p25.locator('.lumk .g')).toHaveText('2'); await expect(p25.locator('.luout')).toHaveText('80’');
  await expect(p25).toHaveAttribute('aria-label', /sorti à la 80e/);
  await expect(shirt(H, '29').locator('.lumk i[title="Passe décisive"]')).toHaveText('2');
  await expect(shirt(A, "24").locator(".lucd.cardy")).toHaveCount(1);
  await expect(shirt(A, "28").locator(".lucd.cardy")).toHaveCount(1); // le gardien aussi
  // toucher un joueur ouvre sa page
  await expect(p25).toHaveAttribute('data-act', 'page-ath');
  await expect(lu.locator('.bxs')).toContainText('lus dans les actions d’ESPN');
  await expect(lu.locator('.bxs')).not.toContainText('Brassard');
  await expect(lu.locator('.lucap')).toHaveCount(0); // API-Football n'a pas ce match : pas de brassard inventé
});

test('remplaçants : entrés d’abord avec leur minute, puis les autres en gris', async ({ page }) => {
  await open(page, BHA);
  const bn = box(page, 'Remplaçants');
  const bha = bn.locator('.lubn').first();
  await expect(bha.locator('.luhd b')).toHaveText('Brighton');
  await expect(bha.locator('.luhd .xifm')).toHaveCount(0);
  await expect(bha.locator('.lubr')).toHaveCount(9);
  await expect(bha.locator('.lubr.in')).toHaveCount(5);
  expect(await bha.locator('.lubr').evaluateAll(rs => rs.map(r => r.classList.contains('in')))).toEqual([true, true, true, true, true, false, false, false, false]);
  await expect(bha.locator('.lubr.in small').first()).toHaveText('Entré à la 74e pour Jack Hinshelwood');
  // le n° 11 entre à la 80e et marque à la 82e
  const r11 = bha.locator('.lubr', { has: page.locator('.lush text:text-is("11")') });
  await expect(r11.locator('small')).toHaveText(/^Entré à la 80e pour \S/); await expect(r11.locator('.lumk .g')).toHaveCount(1);
  await expect(bn.locator('.lubn').nth(1).locator('.luhd b')).toHaveText('Ipswich');
});

test('brassard d’API-Football, retrouvé par le numéro', async ({ page }) => {
  const af = structuredClone(AFM); af.pl.h.forEach(p => { p.cap = p.num === 2; });
  await open(page, OLY, { af });
  const lu = box(page, 'Compositions');
  await expect(lu.locator('.lucap')).toHaveCount(1);
  await expect(lu.locator('.lup', { has: page.locator('.lucap') })).toHaveAttribute('aria-label', /numéro 2, capitaine/);
  await expect(lu.locator('.luh.luhi .lucap')).toHaveCount(1);
  await expect(lu.locator('.bxs')).toContainText('Brassard : API-Football.');
});

test('avant le match, terrain sans marques (et rien ne déborde à 320 px)', async ({ page }) => {
  await open(page, BHA, { width: 320 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.evaluate(() => { const g = findGame('401878739'); g.state = 'pre'; renderMatch(); });
  const lu = box(page, 'Compositions');
  await expect(lu.locator('.lup')).toHaveCount(22);
  await expect(lu.locator(".lumk, .luout, .lucd")).toHaveCount(0);
  await expect(lu.locator('.bxs')).toContainText('Compositions annoncées');
  await expect(box(page, 'Remplaçants').locator('.lubr.in')).toHaveCount(0);
});

test('onze incomplet : la liste d’avant reste', async ({ page }) => {
  const s = structuredClone(E.sum[BHA]); s.rosters[0].roster.find(x => x.starter && x.position.abbreviation !== 'G').starter = false;
  await open(page, BHA, { sum: s });
  await expect(page.locator('#match .lupt')).toHaveCount(0);
  await expect(page.locator('#match .lineup')).not.toHaveCount(0);
});
