import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';
import { unfold, mLine, mBox } from '../support/match.js';

// La page d'un match, rangée (audit du 29 décembre 2026, prototype validé le 30, « Oui, intègre-la à FanSight ») : fonctions `md…`.
// D'abord ce qu'on vient chercher (le score, les buteurs, l'histoire du match), le reste au toucher, sur place. L'ordre des boîtes et leur
// contenu sont vérifiés sport par sport dans match-*.spec.js et avant-match.spec.js ; ici, ce qui vaut pour toute la page : les gestes,
// la place gardée, l'iPad, le mode sans spoiler, les largeurs et les zones de toucher.
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const FT = rd('espn.json'), BK = rd('basket.json'), CX = rd('contexte.json'), HK = rd('nhl.json');
const BHA = '401878739', NY = '401910178', TOR = '401892988';
const SUM = { [BHA]: { ...FT.sum[BHA], ...CX.sum[BHA] }, [NY]: { ...BK.sum[NY], ...CX.sum[NY] }, [TOR]: HK.fin.sum };
const EV = [[BHA, 'pl', FT.ev[BHA]], [NY, 'nba', BK.ev[NY]], [TOR, 'nhl', HK.fin.ev]];

async function open(page, id, { width = 390, height = 844, store } = {}) {
  await page.route(/\/summary\?event=/, r => r.fulfill({ json: SUM[new URL(r.request().url()).searchParams.get('event')] || {} }));
  await page.route(/\/sports\/([a-z]+\/[a-z.0-9-]+)\/teams\/(\d+)\/schedule/, r => { const m = /\/sports\/([a-z]+\/[a-z.0-9-]+)\/teams\/(\d+)\/schedule/.exec(r.request().url()); return r.fulfill({ json: CX.sch[m[1] + ':' + m[2]] || { events: [] } }); });
  await page.setViewportSize({ width, height });
  await boot(page, store ? { store } : undefined); await homeReady(page);
  await page.evaluate(evs => { for (const [, lk, ev] of evs) { const g = normGame(ev, lk); D.extra[g.id] = g; } const f = findGame; window.findGame = id => D.extra[id] || f(id); }, EV);
  await page.evaluate(id => openMatch(id), id);
  await page.waitForFunction(id => D.summary[id] && D.summary[id].j, id);
  await expect(page.locator('#match .skel')).toHaveCount(0); await page.waitForTimeout(200);
  await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('#match-in').getBoundingClientRect().left - document.querySelector('#match').offsetLeft))).toBe(0); // la page a fini de glisser
}
const heads = page => page.locator('#match .lbx .bxh h2').allTextContents();
// touche toutes les commandes qui déplient, jusqu'à ce qu'il n'en reste plus
async function openAll(page) {
  for (let i = 0; i < 40; i++) { const n = await page.evaluate(() => { const b = document.querySelector('#match .mtabs~div [aria-expanded="false"]'); if (b) b.click(); return !!b; }); if (!n) return; await page.waitForTimeout(40); }
  throw new Error('des lignes ne se déplient pas');
}
const over = page => page.evaluate(() => [...document.querySelectorAll('#match *')].filter(e => !e.closest('.hx') && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className).slice(0, 4));

test('une ligne se déplie sur place et se referme ; la page ne bouge pas sous le doigt', async ({ page }) => {
  await open(page, NY); await page.addStyleTag({ content: '*{overflow-anchor:none!important}' }); // Safari sur iPhone n'ancre pas le défilement
  await mLine(page, 'La forme').scrollIntoViewIfNeeded();
  const top = () => mLine(page, 'La forme').locator('.srh').evaluate(e => Math.round(e.getBoundingClientRect().top));
  const a = await top(); await unfold(page, 'La forme'); expect(Math.abs(await top() - a)).toBeLessThan(2);
  await expect(mLine(page, 'La forme').locator('.cgf')).toHaveCount(5);
  await mLine(page, 'La forme').locator('.srh').click(); await expect(mLine(page, 'La forme').locator('.mdin')).toHaveCount(0); expect(Math.abs(await top() - a)).toBeLessThan(2);
});

test('à l’ouverture, rien ne s’affiche seul pour être poussé ensuite ; sans résumé d’ESPN, les buts du tableau des scores restent', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await boot(page); await homeReady(page); let go; const wait = new Promise(r => { go = r; }); let fail = false;
  await page.route(/\/summary\?event=/, async r => { await wait; return fail ? r.fulfill({ status: 500, body: '' }) : r.fulfill({ json: SUM[new URL(r.request().url()).searchParams.get('event')] || {} }); });
  await page.evaluate(evs => { for (const [, lk, ev] of evs) { const g = normGame(ev, lk); D.extra[g.id] = g; } const f = findGame; window.findGame = id => D.extra[id] || f(id); }, EV);
  await page.evaluate(id => openMatch(id), BHA);
  await expect(page.locator('#match .skel')).toHaveCount(3); expect(await heads(page)).toEqual([]); await expect(page.locator('#match .mft>b')).toHaveText(['4', '0']);
  go(); await expect(page.locator('#match .skel')).toHaveCount(0); expect((await heads(page))[0]).toBe('L’histoire du match');
  fail = true; await page.evaluate(id => { closeMatch(true); D.summary[id] = undefined; openMatch(id); }, BHA); // ESPN ne répond pas
  await expect(mBox(page, 'Buts et tournants')).toContainText('Gómez'); await expect(page.locator('#match .skel')).toHaveCount(0);
});

test('ce qui est déplié le reste quand les chiffres se rafraîchissent et quand on change d’onglet', async ({ page }) => {
  await open(page, NY); await unfold(page, 'La forme'); await page.locator('#match .mdcv [data-act="md-c"][data-k="p"]').click();
  await page.evaluate(() => renderMatch());
  await expect(mLine(page, 'La forme').locator('.mdin')).toHaveCount(1); await expect(page.locator('#match .mdcv [data-act="md-c"][data-k="p"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#match .mtabs [data-k="stats"]').click(); await page.locator('#match .mtabs [data-k="res"]').click();
  await expect(mLine(page, 'La forme').locator('.mdin')).toHaveCount(1);
});

test('iPad en paysage : deux colonnes qui finissent à peu près ensemble, l’histoire du match en haut à gauche', async ({ page }) => {
  for (const id of [NY, TOR]) {
    await open(page, id, { width: 1180, height: 820 });
    const c = await page.evaluate(() => { const f = s => { const e = document.querySelector('#match .mdcols>' + s); return { h: [...e.children].reduce((n, x) => n + x.offsetHeight, 0), w: e.offsetWidth, t: [...e.querySelectorAll('.bxh h2')].map(x => x.textContent) }; }; return { a: f('.mdc1'), b: f('.mdc2') }; });
    expect(c.a.t[0]).toBe('L’histoire du match'); expect(c.b.t.length).toBeGreaterThan(0); expect(Math.abs(c.a.w - c.b.w)).toBeLessThan(2);
    expect(Math.abs(c.a.h - c.b.h) / Math.max(c.a.h, c.b.h)).toBeLessThan(0.25); // sinon une colonne vide à côté d'une longue
    expect(new Set([...c.a.t, ...c.b.t]).size).toBe(c.a.t.length + c.b.t.length); // aucune boîte en double
    expect(await over(page)).toEqual([]);
  }
  await page.setViewportSize({ width: 820, height: 1180 }); await page.evaluate(() => renderMatch()); await expect(page.locator('#match .mdcols')).toHaveCount(0); // en portrait, une colonne
});

test('mode sans spoiler : ni buteurs, ni histoire, ni « À savoir », ni « Avant ce match » avant « Révéler le score »', async ({ page }) => {
  await open(page, BHA, { store: { onboarded: true, spo0: 1, fav: ['L:pl'], spoiler: { pl: true } } });
  await expect(page.locator('#match .empty b')).toHaveText('Score masqué');
  await expect(page.locator('#match .mft>b, #match .mdla, #match .mdst, #match .mdkn, #match .mxev, #match .mdl')).toHaveCount(0);
  // le bilan de la saison (9-3-4) n'est pas un score
  expect((await page.locator('#match-in').innerText()).replace(/\d+-\d+-\d+/g, '')).not.toMatch(/Gómez|Gross|Minteh|\d\s*[–-]\s*\d/);
  await page.locator('#match [data-act="reveal"]').first().click();
  await expect(page.locator('#match .mft>b')).toHaveCount(2); await expect(mBox(page, 'Buts et tournants')).toContainText('Diego Gómez'); await expect(mBox(page, 'L’histoire du match')).toHaveCount(1);
});

test('le score : une équipe par ligne, le perdant en gris, chaque ligne ouvre son club ; les buts à leur minute, un carton rouge dit comme tel', async ({ page }) => {
  await open(page, BHA);
  const r = page.locator('#match .mft'); await expect(r).toHaveCount(2); await expect(r.first()).toContainText('Brighton'); await expect(r.nth(1)).toHaveClass(/lose/); await expect(r.first()).not.toHaveClass(/lose/);
  expect(await r.locator('.mfn').evaluateAll(l => l.every(b => b.tagName === 'BUTTON' && b.offsetHeight >= 44))).toBe(true);
  await page.evaluate(id => { const j = D.summary[id].j; j.keyEvents = (j.keyEvents || []).concat([{ id: 'rc', scoringPlay: false, type: { text: 'Red Card', type: 'red-card' }, period: { number: 2 }, clock: { displayValue: "88'" }, team: { id: '373' }, participants: [{ athlete: { displayName: 'Jacob Greaves', shortName: 'J. Greaves' } }] }]); renderMatch(); }, BHA);
  const tl = mBox(page, 'Buts et tournants'); await expect(tl.locator('.mxtc b', { hasText: 'Diego Gómez' })).toHaveCount(2);
  // dans chaque score, le chiffre qui vient de changer est celui de l'équipe qui marque
  const m = await tl.locator('.mxtl').evaluateAll(l => l.filter(x => x.querySelector('.mxtm b')).map(x => [x.querySelector('.mxtc').className.includes(' h ') ? 0 : 1, [...x.querySelectorAll('.mxtm b *, .mxtm b')].length && x.querySelector('.mxtm b').innerHTML.startsWith('<em>') ? 0 : 1]));
  expect(m.length).toBeGreaterThan(3); for (const [a, b] of m) expect(b).toBe(a);
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : tout déplié, rien ne déborde ; chaque commande se touche facilement`, async ({ page }) => {
  for (const id of [BHA, NY, TOR]) {
    await open(page, id, { width: w, store: { onboarded: true, theme } });
    expect(await over(page), id).toEqual([]);
    const small = await page.evaluate(() => [...document.querySelectorAll('#match .mdla,#match .ptmr,#match button.srh,#match .mth button,#match button.amh,#match .mnb')].filter(e => e.offsetHeight < 44).map(e => e.className + ' ' + e.offsetHeight));
    expect(small, id).toEqual([]);
    await openAll(page); expect(await over(page), id + ' déplié').toEqual([]);
    const h = await heads(page); expect(new Set(h).size, h.join()).toBe(h.length); // aucun titre deux fois
    const ids = await page.evaluate(() => [...document.querySelectorAll('#match [id]')].map(e => e.id)); expect(new Set(ids).size).toBe(ids.length);
  }
});
