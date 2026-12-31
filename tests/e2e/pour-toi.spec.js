import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Pour toi, la une et le fil (31 décembre 2026) : le direct de tes clubs au-dessus de la photo, tes sportifs, ta semaine dans le fil,
// deux colonnes sur iPad. Le détail de chaque partie est essayé dans accueil, affiches, semaine, annee, ce-jour et a-voir.
const pl = (id, name, last, tn) => ({ name, abbr: last.slice(0, 3).toUpperCase(), short: last, l: tn, espn: id, m: [], kw: [name, last], logo: '', col: '#2a2b2e', x: true, tn });
const XT = { xtn3623: pl('3623', 'Jannik Sinner', 'Sinner', 'atp'), xmm4881999: { name: 'Diego Lopes', abbr: 'LOP', short: 'Lopes', l: 'ufc', espn: '4881999', m: [], kw: ['Diego Lopes', 'Lopes'], logo: '', col: '#2a2b2e', x: true, mm: 1 } };
const box = (page, id) => page.locator(`#v-home section[aria-labelledby="${id}"]`);
const order = page => page.$$eval('#v-home .lh.pt .lbx', a => a.map(e => e.getAttribute('aria-labelledby')));
// un match de tennis et un gala, vrais, datés d'aujourd'hui pour l'essai ; live : le match de tennis est en cours
const sport = async (page, live = false) => {
  for (const lk of ['atp', 'ufc']) await page.evaluate(k => pickComp(k), lk);
  await page.waitForFunction(() => TN.atp.ok && !TN.atp.p && MM.ok && !MM.p && mmLastEvs().length, null, { timeout: 15000 });
  await page.evaluate(live => { const f = tnFinal(tnLastEvs('atp')[0]); f.date = Date.now() - 2 * 3600e3; if (live) { f.state = 'in'; f.done = false; }
    const w = f.p.find(x => x.w) || f.p[0], k = tnKey(w.id, 'atp', { name: w.name }); addXTeam(k, XT[k] || TEAMS[k]); setFav(S.fav.concat('C:' + k));
    const e = mmEvs().find(x => x.t === 'UFC 335'); e.date = Date.now() - 3 * 3600e3; e.bs.forEach(b => { b.date = e.date; }); pickComp('all'); }, live);
};

test('Tes sportifs : le tennis et l’UFC dans une seule section, juste après le fil', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:xmm4881999', 'C:liv', 'L:pl'], xteams: XT } }); await homeReady(page); await sport(page);
  const b = box(page, 'ptsp');
  await expect(b.locator('h2')).toHaveText('Tes sportifs'); await expect(b.locator('.wkh span')).toHaveText(['Tennis', 'UFC']);
  await expect(b.locator('.tnm:not(.mmb)')).toHaveCount(1); await expect(b.locator('.mmb')).toHaveCount(1);
  await expect(box(page, 'pttn')).toHaveCount(0); await expect(box(page, 'ptmm')).toHaveCount(0);
  const o = await order(page); expect(o.indexOf('ptsp')).toBe(o.indexOf('ptf') + 1); await expect(page.locator('#v-home [data-g="nuit"] .f1sr')).toHaveCount(2);
  await b.locator('.tnm:not(.mmb)').click(); await expect(page.locator('#page')).toHaveClass(/\bon\b/); // la ligne garde son geste
});

test('Tes sportifs en direct passe avant le fil ; sans direct, après', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:xmm4881999', 'C:liv', 'L:pl'], xteams: XT } }); await homeReady(page); await sport(page, true);
  await page.evaluate(() => { UI.wkForce = true; renderHome(); });
  await expect(box(page, 'ptsp').locator('.tag.lv')).toHaveText('En direct');
  let o = await order(page); expect(o.indexOf('ptsp')).toBeLessThan(o.indexOf('ptf'));
  await page.evaluate(() => { const f = Object.values(TN.atp.ev).flatMap(e => e.ms).find(m => m.state === 'in'); f.state = 'post'; f.done = true; renderHome(); });
  await expect(box(page, 'ptsp').locator('.tag.lv')).toHaveCount(0);
  o = await order(page); expect(o.indexOf('ptsp')).toBeGreaterThan(o.indexOf('ptf'));
});

test('un match en direct de tes ligues : en tête de la bande, en rouge, et ce que tu as déplié plus bas reste ouvert quand le score change', async ({ page }) => {
  await boot(page); await homeReady(page);
  const id = await page.evaluate(() => { const g = D.days[TODAY()].games.filter(g => S.leagues.includes(g.lk) && !isMine(g) && g.sport === 'basketball').pop(); Object.assign(g, { state: 'in', stName: 'STATUS_IN_PROGRESS', period: 2, clock: '8:12' }); g.home.score = '41'; g.away.score = '44'; UI.wkForce = true; renderHome(); return g.id; });
  const cell = page.locator(`#v-home .pfb [data-id="${id}"]`);
  expect(await page.$eval('#v-home .pfb [data-id]', b => findGame(b.dataset.id).state)).toBe('in'); await expect(cell.locator('.lv')).toContainText('8:12'); await expect(cell.locator('.pft b')).toHaveText(['44', '41']);
  const wk = page.locator('#v-home [data-g="sem"] [data-act="wk-o"]').first(); await wk.click(); await expect(wk).toHaveAttribute('aria-expanded', 'true');
  const y = await page.evaluate(() => { window.scrollTo(0, 500); return new Promise(r => setTimeout(() => r([scrollY, document.querySelector('#v-home [data-act="wk-o"]').getBoundingClientRect().top]), 200)); });
  await page.evaluate(id => { findGame(id).home.score = '46'; renderHome(); }, id);
  await expect(cell.locator('.pft b')).toHaveText(['44', '46']); await expect(wk).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => [scrollY, document.querySelector('#v-home [data-act="wk-o"]').getBoundingClientRect().top])).toEqual(y);
});

test('ton club joue : son match passe au-dessus de la photo, le score en très grand ; masqué, il se révèle', async ({ page }) => {
  await boot(page); await homeReady(page);
  await expect.poll(() => page.evaluate(() => clubGames('nyk').some(g => g.state === 'pre')), { timeout: 15000 }).toBe(true);
  await page.evaluate(() => { const id = clubGames('nyk').find(g => g.state === 'pre').id; window.vif = () => { [...(D.days[TODAY()].games), ...clubGames('nyk')].filter(g => g.id === id).forEach(g => { Object.assign(g, { state: 'in', stName: 'STATUS_IN_PROGRESS', period: 3, clock: '4:12', date: now() - 5400000 }); g.home.score = '88'; g.away.score = '91'; }); renderHome(); }; vif(); });
  const lv = box(page, 'ptlv'), sc = lv.locator('.pft b');
  expect((await order(page))[0]).toBe('ptlv'); await expect(sc).toHaveText(['91', '88']); await expect(lv.locator('.pfl0')).toContainText('Direct');
  expect(await sc.first().evaluate(e => [parseFloat(getComputedStyle(e).fontSize) >= 44, /Anton/.test(getComputedStyle(e).fontFamily)])).toEqual([true, true]);
  expect(await lv.evaluate(e => { const u = document.querySelector('#v-home .pfu'); return !u || e.getBoundingClientRect().bottom <= u.getBoundingClientRect().top + 1; })).toBe(true);
  const id = await lv.locator('.pfm').getAttribute('data-id'); await expect(page.locator(`#v-home .lh [data-act="match"][data-id="${id}"]`)).toHaveCount(1); // pas répété plus bas
  await page.evaluate(() => { S.spoiler.nyk = true; vif(); });
  await expect(sc).toHaveCount(0); await expect(lv).toContainText('Score masqué'); await lv.locator('[data-act="reveal"]').click(); await expect(sc).toHaveText(['91', '88']);
});

for (const [w, h, fav] of [[320, 640, FAVS], [390, 844, FAVS], [820, 1180, FAVS], [1180, 820, FAVS], [320, 640, ['C:liv', 'L:pl']]]) test(`${w} px, ${fav.length} suivis : rien ne déborde, rien n’est coupé, tout se touche`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await boot(page, { store: { onboarded: true, fav } }); await homeReady(page);
  await page.evaluate(() => { UI.wkForce = true; UI.yrForce = 2026; renderHome(); });
  await expect(page.locator('#v-home [data-g="sem"] .wks').first()).not.toHaveText('Lecture de la semaine', { timeout: 15000 });
  if (fav === FAVS) await expect(page.locator('#v-home .pfto[data-k="fil"]')).toBeVisible({ timeout: 20000 }); await expect(box(page, 'ptrdv')).toBeVisible();
  if (fav === FAVS) await page.locator('#v-home .pfto[data-k="fil"]').click(); await page.locator('#v-home [data-g="sem"] [data-act="wk-o"]').first().click();
  const r = await page.evaluate(() => { const out = { cut: [], over: [], small: [] }, vw = innerWidth;
    for (const e of document.querySelectorAll('#v-home .lh.pt .lbx *')) { const q = e.getBoundingClientRect(); if (!q.width || !q.height) continue; const slide = e.closest('.ptrk, .lhvid, .ptsg');
      if (!slide && (q.right > vw + 1 || q.left < -1)) out.over.push(e.className || e.tagName);
      if (!e.children.length && e.textContent.trim() && getComputedStyle(e).overflow === 'hidden' && getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) out.cut.push(e.textContent); }
    for (const b of document.querySelectorAll('#v-home .pfbt, #v-home .lh.pt :is(.srh, .ptmr, .mln, .pfm, .pfa, .pfch, .pfal, .pfto, .ptrv, .mpbt, .mth > button)')) { const q = b.getBoundingClientRect(), x = getComputedStyle(b, '::after'); const more = x.content !== 'none' && x.position === 'absolute' ? -parseFloat(x.top) - parseFloat(x.bottom) : 0; if (q.height && q.height + (more > 0 ? more : 0) < 43.5) out.small.push(b.className + ' ' + q.height); }
    return Object.assign(out, { page: document.scrollingElement.scrollWidth - vw }); });
  expect(r).toEqual({ cut: [], over: [], small: [], page: 0 });
  // iPad : à gauche la photo et de quoi lire, à droite tes matchs, les vidéos et les souvenirs dessous ; debout, « À lire » dessous
  const cols = await page.evaluate(() => ['.lhmain', '.lhside', '.lhall'].map(s => [...document.querySelectorAll('#v-home ' + s + ' .lbx')].map(e => e.getAttribute('aria-labelledby'))));
  expect(cols[w >= 1000 ? 2 : 0].at(-1)).toBe('ptrdv'); if (w >= 768) expect(cols[w >= 1000 ? 0 : 2]).toContain('ptl'); if (w >= 768) { expect(cols[1]).toContain('ptf'); expect(cols[0]).not.toContain('ptf'); } else { expect(cols[1]).toEqual([]); expect(cols[0]).toContain('ptf'); }
});
