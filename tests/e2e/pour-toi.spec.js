import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// « Pour toi, rangé » (audit du 29 décembre 2026, prototype validé, « Oui ») : tout reste là, dans l'ordre où l'on en a besoin.
// Aujourd'hui, ta nuit, à regarder, tes clubs et tes sportifs ; puis la une, le classement, les actus des clubs, les affiches, les vidéos
// et Tes rendez-vous. Le détail de chaque boîte est essayé dans accueil, semaine, annee, ce-jour et affiches.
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

test('Tes sportifs : le tennis et l’UFC dans une seule boîte, juste après Aujourd’hui et la nuit', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:xmm4881999', 'C:liv', 'L:pl'], xteams: XT } }); await homeReady(page); await sport(page);
  const b = box(page, 'ptsp');
  await expect(b.locator('h2')).toHaveText('Tes sportifs'); await expect(b.locator('.wkh span')).toHaveText(['Tennis', 'UFC']);
  await expect(b.locator('.tnm:not(.mmb)')).toHaveCount(1); await expect(b.locator('.mmb')).toHaveCount(1);
  await expect(box(page, 'pttn')).toHaveCount(0); await expect(box(page, 'ptmm')).toHaveCount(0);
  const o = await order(page); expect(o.slice(0, 3)).toEqual(['ptd', 'ptv', 'ptsp']);
  await b.locator('.tnm:not(.mmb)').click(); await expect(page.locator('#page')).toHaveClass(/\bon\b/); // la ligne garde son geste
});

test('Tes sportifs en direct passe avant la semaine des clubs ; sans direct, après', async ({ page }) => {
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['C:xmm4881999', 'C:liv', 'L:pl'], xteams: XT } }); await homeReady(page); await sport(page, true);
  await page.evaluate(() => { UI.wkForce = true; renderHome(); });
  await expect(box(page, 'ptsp').locator('.tag.lv')).toHaveText('En direct');
  let o = await order(page); expect(o.indexOf('ptsp')).toBeLessThan(o.indexOf('wkt'));
  await page.evaluate(() => { const f = Object.values(TN.atp.ev).flatMap(e => e.ms).find(m => m.state === 'in'); f.state = 'post'; f.done = true; renderHome(); });
  await expect(box(page, 'ptsp').locator('.tag.lv')).toHaveCount(0);
  o = await order(page); expect(o.indexOf('ptsp')).toBeGreaterThan(o.indexOf('wkt'));
});

test('un match en direct : première ligne d’Aujourd’hui, en rouge, et ce que tu as déplié plus bas reste ouvert quand le score change', async ({ page }) => {
  await boot(page); await homeReady(page);
  const id = await page.evaluate(() => { const g = D.days[TODAY()].games.filter(g => S.leagues.includes(g.lk) && g.sport === 'basketball').pop(); Object.assign(g, { state: 'in', stName: 'STATUS_IN_PROGRESS', period: 2, clock: '8:12' }); g.home.score = '41'; g.away.score = '44'; UI.wkForce = true; renderHome(); return g.id; });
  const first = box(page, 'ptd').locator('.mln').first();
  await expect(first).toHaveAttribute('data-id', id); await expect(first.locator('.st.lv .dot')).toHaveCount(1); await expect(first.locator('.sc')).toHaveText(/4[14] – 4[14]/);
  const wk = box(page, 'wkt').locator('[data-act="wk-o"]').first(); await wk.click(); await expect(wk).toHaveAttribute('aria-expanded', 'true');
  const y = await page.evaluate(() => { window.scrollTo(0, 500); return new Promise(r => setTimeout(() => r([scrollY, document.querySelector('#v-home [data-act="wk-o"]').getBoundingClientRect().top]), 200)); });
  await page.evaluate(id => { findGame(id).home.score = '46'; renderHome(); }, id);
  await expect(first.locator('.sc')).toContainText('46'); await expect(wk).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => [scrollY, document.querySelector('#v-home [data-act="wk-o"]').getBoundingClientRect().top])).toEqual(y);
});

for (const [w, h, fav] of [[320, 640, FAVS], [390, 844, FAVS], [820, 1180, FAVS], [1180, 820, FAVS], [320, 640, ['C:liv', 'L:pl']]]) test(`${w} px, ${fav.length} suivis : rien ne déborde, rien n’est coupé, tout se touche`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await boot(page, { store: { onboarded: true, fav } }); await homeReady(page);
  await page.evaluate(() => { UI.wkForce = true; UI.yrForce = 2026; renderHome(); });
  await expect(box(page, 'wkt').locator('.wks').first()).not.toHaveText('Lecture de la semaine', { timeout: 15000 });
  if (fav === FAVS) await expect(box(page, 'afb')).toBeVisible({ timeout: 20000 }); await expect(box(page, 'ptrdv')).toBeVisible();
  await box(page, 'wkt').locator('[data-act="wk-o"]').first().click();
  const r = await page.evaluate(() => { const out = { cut: [], over: [], small: [] }, vw = innerWidth;
    for (const e of document.querySelectorAll('#v-home .lh.pt .lbx *')) { const q = e.getBoundingClientRect(); if (!q.width || !q.height) continue; const slide = e.closest('.ptrk, .lhvid, .ptsg');
      if (!slide && (q.right > vw + 1 || q.left < -1)) out.over.push(e.className || e.tagName);
      if (!e.children.length && e.textContent.trim() && getComputedStyle(e).overflow === 'hidden' && getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) out.cut.push(e.textContent); }
    for (const b of document.querySelectorAll('#v-home .lh.pt .srh, #v-home .lh.pt .ptmr, #v-home .lh.pt .mln, #v-home .lh.pt .mth > button')) { const q = b.getBoundingClientRect(), x = getComputedStyle(b, '::after'); const more = x.content !== 'none' && x.position === 'absolute' ? -parseFloat(x.top) - parseFloat(x.bottom) : 0; if (q.height && q.height + (more > 0 ? more : 0) < 43.5) out.small.push(b.className + ' ' + q.height); }
    return Object.assign(out, { page: document.scrollingElement.scrollWidth - vw }); });
  expect(r).toEqual({ cut: [], over: [], small: [], page: 0 });
  // iPad : à gauche ce qui se passe, à droite ce qui situe
  const cols = await page.evaluate(() => ['.lhmain', '.lhside'].map(s => [...document.querySelectorAll('#v-home ' + s + ' .lbx')].map(e => e.getAttribute('aria-labelledby'))));
  if (w >= 768) { expect(cols[0].slice(0, 2)).toEqual(['ptd', 'wkt']); expect(cols[0]).toContain('afb'); expect(cols[1][0]).toBe('ptt'); expect(cols[1].at(-1)).toBe('ptrdv'); } else { expect(cols[1]).toEqual([]); expect(cols[0].at(-1)).toBe('ptrdv'); }
});
