import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';
import { unfold, mLine } from '../support/match.js';

// Forme, confrontations et lieu en bas de l'onglet Match pendant et après le match (demande n° 60, 24 décembre 2026).
// Vrais résumés ESPN des fixtures du centre de match, complétés par ce qu'ESPN y met encore après le match
// (fixtures/match/contexte.json : forme et confrontations du football, série de la saison, lieu et affluence),
// un match de NHL (Blues–Lightning) et les calendriers des équipes, enregistrés le 24 décembre 2026.
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const FT = rd('espn.json'), BK = rd('basket.json'), CX = rd('contexte.json');
const BHA = '401878739', NY = '401910178', NHL = '401892983';
const SUM = { [BHA]: { ...FT.sum[BHA], ...CX.sum[BHA] }, [NY]: { ...BK.sum[NY], ...CX.sum[NY] }, [NHL]: CX.sum[NHL] };
const EV = [[BHA, 'pl', FT.ev[BHA]], [NY, 'nba', BK.ev[NY]], [NHL, 'nhl', CX.ev[NHL]]];

async function open(page, id, { width, spoiler } = {}) {
  const asked = [];
  await page.route(/\/summary\?event=/, r => { const id = new URL(r.request().url()).searchParams.get('event'); return r.fulfill({ json: SUM[id] || {} }); });
  await page.route(/\/sports\/([a-z]+\/[a-z.0-9-]+)\/teams\/(\d+)\/schedule/, r => { const m = /\/sports\/([a-z]+\/[a-z.0-9-]+)\/teams\/(\d+)\/schedule/.exec(r.request().url()); asked.push(m[1] + ':' + m[2] + new URL(r.request().url()).search); return r.fulfill({ json: CX.sch[m[1] + ':' + m[2]] || { events: [] } }); });
  if (width) await page.setViewportSize({ width, height: 844 });
  await boot(page, spoiler ? { store: { onboarded: true, spoiler } } : undefined); await homeReady(page);
  await page.evaluate(evs => { for (const [id, lk, ev] of evs) { const g = normGame(ev, lk); D.extra[g.id] = g; } const f = findGame; window.findGame = id => D.extra[id] || f(id); }, EV);
  asked.length = 0; // seuls comptent les calendriers demandés par le centre de match (l'accueil charge ceux des clubs suivis)
  await page.evaluate(id => openMatch(id), id);
  await page.waitForFunction(id => D.summary[id] && D.summary[id].j, id);
  await expect(page.locator('#match .skel')).toHaveCount(0);
  await page.waitForTimeout(200);
  return asked;
}
const boxes = page => page.locator('#match .amb .bxh h2').allTextContents();
const box = (page, t) => page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: t }) });
// « Avant ce match » : des lignes repliées, chacune avec sa conclusion
const lines = page => box(page, 'Avant ce match').locator('.mdl .srt b').allTextContents();
const cells = async b => (await b.locator('.cgf>span:not(.lg)').allTextContents()).map(s => s.trim());

test('football terminé : forme lue dans le résumé, face-à-face, stade avec l’affluence et sans météo', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const asked = await open(page, BHA);
  expect((await boxes(page)).slice(-1)).toEqual(['Avant ce match']); expect(await lines(page)).toEqual(['La forme', 'Face-à-face', 'American Express Stadium']);
  await expect(mLine(page, 'La forme').locator('.wkc').first().locator('i')).toHaveText(['N', 'N', 'N', 'V', 'N']); // Brighton, sans rien toucher
  // en football, la forme vient du résumé ; les calendriers demandés sont ceux des faits du match (demande n° 6 de la liste), chacun une fois
  expect(new Set(asked).size).toBe(asked.length);
  const f = await unfold(page, 'La forme');
  await expect(f.locator('.lhseg button')).toHaveText(['Brighton', 'Ipswich']);
  expect(await cells(f)).toEqual(['0-0', '0-0', '2-2', '2-1', '1-1']);
  await expect(f.locator('.amfh em')).toHaveText('7 pts sur 15');
  await expect(f.locator('.bxs')).toContainText('Les cinq matchs joués avant celui-ci');
  await f.locator('.lhseg button', { hasText: 'Ipswich' }).click();
  await expect(f.locator('.amfh > span:not(.lg)')).toHaveText('Ipswich');
  await expect(mLine(page, 'Face-à-face').locator('.srt small')).toHaveText('1 victoire chacun sur les 5 dernières rencontres');
  const h = await unfold(page, 'Face-à-face');
  await expect(h.locator('.amh')).toHaveCount(5);
  await expect(h).not.toContainText('20 déc.'); // le match affiché n'y entre pas
  // le stade : la ville, le pays et l'affluence sur la ligne ; rien de plus à lire, donc rien à déplier
  const v = mLine(page, 'American Express Stadium');
  await expect(v.locator('.srt small')).toHaveText(/^Falmer, Angleterre · 31\s?660 spectateurs$/);
  await expect(v.locator('button')).toHaveCount(0); await expect(v).not.toContainText('Météo');
  expect(errs).toEqual([]);
});

test('NBA terminé : forme lue dans le calendrier, avant ce match, série de la saison sans lui, aréna', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const asked = await open(page, NY);
  expect([...new Set(asked.map(k => k.split('?')[0]))].sort()).toEqual(['basketball/nba:18', 'basketball/nba:26']);
  // les faits du match lisent aussi le calendrier de la saison (déjà lu par la forme) et les saisons passées, chacune une fois
  const past = asked.filter(k => /season=/.test(k)); expect(past.length).toBeGreaterThan(0); expect(new Set(past).size).toBe(past.length);
  expect((await boxes(page)).slice(-1)).toEqual(['Avant ce match']); expect(await lines(page)).toEqual(['La forme', 'Dernière confrontation', 'Madison Square Garden']);
  const f = await unfold(page, 'La forme');
  await expect(f.locator('.lhseg button')).toHaveText(['Jazz', 'Knicks']);
  // les cinq défaites du Jazz avant sa victoire à New York, score du Jazz d'abord
  expect(await cells(f)).toEqual(['123-137', '115-119', '96-131', '129-144', '115-119']);
  await expect(f.locator('.amfh em')).toHaveText('0 V · 5 D');
  await expect(f.locator('button.cgf')).toHaveCount(5); // une case rouvre ce match
  const c = await unfold(page, 'Dernière confrontation');
  await expect(c).toContainText('Première rencontre de la saison'); await expect(c.getByText('Encore une rencontre cette saison : 30 décembre')).toHaveCount(1); // lue sur la ligne, pas redite dessous
  await expect(c).not.toContainText('127');
  await expect(mLine(page, 'Madison Square Garden').locator('.srt small')).toHaveText(/^New York, États-Unis · 19\s812 spectateurs$/);
  expect(errs).toEqual([]);
});

test('NHL terminé : l’onglet Match du hockey (demande n° 63), puis forme, dernière confrontation de la saison et patinoire', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await open(page, NHL, { width: 320 });
  expect((await boxes(page)).slice(-1)).toEqual(['Avant ce match']); expect(await lines(page)).toEqual(['La forme', 'Dernière confrontation', 'Benchmark International Arena']);
  // résumé réduit à l'en-tête (ni actions ni feuille) : les boîtes du hockey qui n'en ont pas besoin, plus l'ancien Résumé et ses meilleurs joueurs
  expect((await boxes(page))[0]).toBe('En chiffres');
  await expect(page.locator('#match .ev.ld')).toHaveCount(0);
  await expect(mLine(page, 'Dernière confrontation').locator('.srt small')).toHaveText('Lightning mène la série de la saison 1-0');
  await unfold(page, 'La forme'); const c = await unfold(page, 'Dernière confrontation');
  await expect(c).toContainText('13 décembre 2026'); // 14 décembre en UTC, le 13 au soir en Guadeloupe (fuseau des tests)
  expect(await page.evaluate(() => document.querySelector('#match').scrollWidth - document.querySelector('#match').clientWidth)).toBeLessThanOrEqual(0);
  expect(errs).toEqual([]);
});

test('à 320 px, le face-à-face garde les noms entiers ; mode sans spoiler : scores de la forme masqués', async ({ page }) => {
  await open(page, BHA, { width: 320 }); await unfold(page, 'Face-à-face'); await expect(page.locator('#match .amh .t')).toHaveCount(10);
  const words = await page.$$eval('#match .amh .t', ts => ts.filter(t => { const r = document.createRange(); r.selectNodeContents(t); return r.getClientRects().length > 1; }).map(t => t.textContent));
  expect(words).toEqual([]);
  // la forme d'une ligue masquée : le match affiché est masqué aussi (« Score masqué »), rien n'est montré
  await page.evaluate(() => { S.spoiler.pl = true; renderMatch(); });
  await expect(page.locator('#match .empty b')).toHaveText('Score masqué');
  await expect(page.locator('#match .amb')).toHaveCount(0);
});
