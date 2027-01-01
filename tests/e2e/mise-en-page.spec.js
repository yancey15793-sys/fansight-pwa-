import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';
import { readFileSync } from 'node:fs';

const NAMES = JSON.parse(readFileSync(new URL('../fixtures/noms-espn.json', import.meta.url), 'utf8')); // 228 noms courts ESPN

// dans les lignes des meilleurs joueurs (`.ev.ld` ; en basket, `.amkp` depuis la demande n° 59) : aucun élément n'en recouvre un autre
const ldCheck = () => [...document.querySelectorAll('#match .ev.ld, #match .amkp')].flatMap(e => {
  const r = [...e.children].map(c => [c, c.getBoundingClientRect()]).filter(([, b]) => b.width && b.height); const bad = [];
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
    const a = r[i][1], b = r[j][1]; const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 1 && h > 1) bad.push(e.textContent.trim().slice(0, 50));
  }
  return bad;
});

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('onglet Matchs : rien ne déborde, aucun nom coupé au milieu d\'un mot', async ({ page }) => {
      // depuis le 21 décembre 2026, toutes les lignes de match du jour sont dans l'onglet Matchs (avant : « Tes matchs » et « Tous les matchs »)
      await boot(page, { store: { onboarded: true, fav: FAVS.filter(x => x[0] === 'C') } });
      await homeReady(page);
      await page.locator('#nav [data-v="games"]').click();
      await expect(page.locator('#v-games .gbx').first()).toBeVisible();
      const r = await page.evaluate(async () => {
        const out = { rows: 0, over: [], split: [], wide: 0, boxes: 0 };
        for (const off of [-1, 0, 1]) {
          await loadDay(ymd(dayOf(off))); UI.day = off; renderGames();
          out.boxes = Math.max(out.boxes, document.querySelectorAll('#v-games .gbx').length);
          document.querySelectorAll('#v-games .mrow').forEach(row => {
            out.rows++; if (row.scrollWidth > row.clientWidth + 1) out.over.push(row.textContent.trim().slice(0, 60));
            row.querySelectorAll('.tline .nm').forEach(s => { const lh = parseFloat(getComputedStyle(s).lineHeight) || 20.8;
              if (Math.round(s.getBoundingClientRect().height / lh) > s.textContent.trim().split(/\s+/).length) out.split.push(s.textContent.trim()); });
          });
          document.querySelectorAll('#v-games .gbh b').forEach(b => { if (b.scrollWidth > b.clientWidth + 1) out.over.push(b.textContent); });
          out.wide = Math.max(out.wide, document.scrollingElement.scrollWidth);
        }
        return out;
      });
      expect(r.boxes).toBeGreaterThan(2);
      expect(r.rows).toBeGreaterThan(10);
      expect(r.wide).toBeLessThanOrEqual(width);
      expect(r.over, 'lignes qui débordent').toEqual([]);
      expect(r.split, 'noms coupés au milieu d\'un mot').toEqual([]);
    });

    // défaut relevé le 18 décembre 2026, corrigé le 21 : à 320 px, un nom long passait sur le bilan ou le score à sa droite
    test('lignes de match : aucun nom ne recouvre le bilan ou le score, avec les 12 noms ESPN les plus larges', async ({ page }) => {
      await boot(page);
      await homeReady(page);
      const r = await page.evaluate(names => {
        const box = document.createElement('div'); document.querySelector('#v-home .hmain').appendChild(box);
        const probe = document.createElement('span'); probe.style.cssText = 'font:600 16px Inter;white-space:nowrap;position:absolute'; document.body.appendChild(probe);
        const wd = n => Math.max(...n.split(/\s+/).map(t => { probe.textContent = t; return probe.getBoundingClientRect().width; }));
        const top = names.map(n => [n, wd(n)]).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]); probe.remove();
        const t = (n, score, rec) => ({ id: '', name: n, short: n, abbr: 'AAA', logo: '', score, rec, winner: false, lines: [], lead: {} });
        const bad = []; let lines = 0;
        for (const n of top) for (const [state, score, rec] of [['pre', '', '100-62'], ['pre', '', '20-10-3'], ['post', '128', '22-10'], ['in', '108', '']]) {
          const g = { id: 'z', lk: 'nba', sport: 'basketball', state, stName: state === 'post' ? 'STATUS_FINAL' : '', short: '', clock: '4:12', period: 3, date: now() + 3600e3, details: [], tv: '', venue: '',
            away: t(n, score, rec), home: t(top[(top.indexOf(n) + 1) % top.length], score && '131', rec) };
          box.innerHTML = mrow(g, { meta: '' });
          box.querySelectorAll('.tline').forEach(tl => { lines++;
            const nm = tl.querySelector('.nm'), x = tl.querySelector('.sc,.rc'); const a = nm.getBoundingClientRect(), b = x.getBoundingClientRect();
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (nm.scrollWidth > nm.clientWidth + 1 || (w > 0.5 && h > 0.5)) bad.push(`${nm.textContent} / ${x.textContent}`);
            if (b.right > tl.getBoundingClientRect().right + 1) bad.push(`${x.textContent} hors de la ligne`);
          });
        }
        box.remove(); return { lines, bad };
      }, NAMES);
      expect(r.lines).toBe(96);
      expect(r.bad, 'noms qui recouvrent le bilan ou le score').toEqual([]);
    });

    // un match terminé de chaque sport à scores longs : NBA (3 chiffres) et NFL (valeurs longues des meilleurs joueurs)
    for (const [lk, off] of [['nba', -1], ['nfl', -4]]) {
      test(`centre de match ${lk.toUpperCase()} : en-tête et meilleurs joueurs à leur place`, async ({ page }) => {
        // En-tête sur deux lignes depuis le 18 décembre 2026 : logos et score en haut, noms et bilans dessous ;
        // le score réduit seulement quand il ne tient pas (avant, à 320 px, les scores passaient sur les logos).
        await boot(page, { store: { onboarded: true, fav: FAVS, spoiler: {} } }); // scores visibles
        await homeReady(page);
        const id = await page.evaluate(async ([lk, off]) => { const d = await loadDay(ymd(dayOf(off))); const g = d.games.find(g => g.lk === lk && g.state === 'post'); return g && g.id; }, [lk, off]);
        expect(id, `un match ${lk} terminé dans les données figées`).toBeTruthy();
        await page.evaluate(id => openMatch(id), id);
        await expect(page.locator('#match .ev.ld, #match .amkp').first()).toBeVisible({ timeout: 15000 });
        await page.waitForTimeout(1000); // fin de l'animation d'ouverture
        expect(await page.evaluate(ldCheck), 'meilleurs joueurs : chevauchements').toEqual([]);
        const headCheck = () => {
          const h = document.querySelector('#match .trh');
          if (h) { // match terminé : le score géant, puis les deux noms avec leur logo, puis la courbe
            const bad = [], W = document.querySelector('#match').clientWidth, B = e => e.getBoundingClientRect(), sc = B(h.querySelector('.trs b:last-child')), s0 = B(h.querySelector('.trs b')), nm = [...h.querySelectorAll('.trn>*')].map(B);
            if (s0.left < 0 || sc.right > W) bad.push('le score sort de l\'écran'); if (nm.length !== 2) bad.push('noms absents'); else { if (nm[0].right > nm[1].left - 4) bad.push('les deux noms se touchent'); if (nm[0].left < 16 || nm[1].right > W - 16) bad.push('un nom touche le bord de l\'écran'); }
            if (sc.bottom > nm[0].top + 1) bad.push('le score passe sur les noms');
            h.querySelectorAll('.trn>*>span:not(.lg)').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) bad.push(`nom coupé : ${e.textContent}`); });
            if (document.querySelector('#match').scrollWidth > W + 1) bad.push('le centre de match déborde en largeur'); return bad;
          }
          const g = document.querySelector('#match .score .g'); const M = document.querySelector('#match'); const W = M.clientWidth; const bad = [];
          const R = e => e.getBoundingClientRect();
          const top = [...g.children].filter(c => !c.classList.contains('nms')).map(R); // logo, score, logo
          for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) if (Math.min(top[i].right, top[j].right) - Math.max(top[i].left, top[j].left) > -4) bad.push(`blocs ${i} et ${j} de la première ligne se touchent`);
          g.querySelectorAll('.tl .lg').forEach(l => { const r = R(l); if (r.left < 16 || r.right > W - 16) bad.push('un logo touche le bord de l\'écran'); });
          const nm = [...g.querySelectorAll('.nms .nm')]; if (nm.length !== 2) bad.push('noms absents de la seconde ligne');
          else { const [a, b] = nm.map(R); if (a.right > b.left - 4) bad.push('les deux noms se touchent'); if (a.left < 16 || b.right > W - 16) bad.push('un nom touche le bord de l\'écran'); }
          nm.forEach(n => { const sm = n.querySelector('small'); if (sm && R(sm).height > parseFloat(getComputedStyle(sm).lineHeight || 16) * 1.5) bad.push(`bilan « ${sm.textContent} » sur deux lignes`); });
          if (M.scrollWidth > W + 1) bad.push('le centre de match déborde en largeur');
          return bad;
        };
        expect(await page.evaluate(headCheck), 'en-tête du match').toEqual([]);
        // pire cas : les deux noms ESPN d'un seul mot les plus longs et deux scores à trois chiffres sans « 1 »
        await page.evaluate(id => { const g = findGame(id); g.away.short = 'Diamondbacks'; g.home.short = 'Timberwolves'; g.away.score = '208'; g.home.score = '209'; g.away.rec = '100-62'; g.home.rec = '99-63'; renderMatch(); }, id);
        await page.waitForTimeout(300);
        const head = await page.evaluate(headCheck);
        expect(head, 'en-tête du match').toEqual([]);
      });
    }
  });
}

test('test de charge à 390 px : les noms ESPN les plus larges, deux à deux, tiennent sans être coupés', async ({ page }) => {
  await boot(page);
  await homeReady(page);
  const r = await page.evaluate(names => {
    const box = document.createElement('div'); box.style.cssText = 'padding:0 20px'; document.querySelector('#v-home .hmain').appendChild(box);
    const mk = (x, y, sc) => crow({ id: 'z', lk: 'pl', sport: 'soccer', state: sc ? 'in' : 'pre', stName: '', short: '', clock: "67'", period: 2, date: Date.now() + 3600e3, details: [], home: { name: x, short: x, abbr: 'AAA', logo: '', score: sc ? '105' : '', rec: '' }, away: { name: y, short: y, abbr: 'BBB', logo: '', score: sc ? '98' : '', rec: '' } });
    const probe = document.createElement('span'); probe.style.cssText = 'font:600 15px Inter;white-space:nowrap;position:absolute'; document.body.appendChild(probe);
    const wd = n => Math.max(...n.split(/\s+/).map(t => { probe.textContent = t; return probe.getBoundingClientRect().width; }));
    const top = names.map(n => [n, wd(n)]).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]); probe.remove();
    const over = [], split = [];
    for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) for (const sc of [0, 1]) {
      box.innerHTML = mk(top[i], top[j], sc); const row = box.firstChild;
      if (row.scrollWidth > row.clientWidth + 1) over.push(top[i] + ' / ' + top[j]);
      row.querySelectorAll('.h>span,.a>span').forEach(s => { if (!s.textContent.trim() || s.classList.contains('lg')) return; const lh = parseFloat(getComputedStyle(s).lineHeight) || 19.5; if (Math.round(s.getBoundingClientRect().height / lh) > s.textContent.split(/\s+/).length) split.push(s.textContent); });
    }
    box.remove(); return { pairs: top.length * (top.length - 1), over, split };
  }, NAMES);
  expect(r.pairs).toBe(132);
  expect(r.over, 'paires qui débordent').toEqual([]);
  expect(r.split, 'noms coupés').toEqual([]);
});

test.describe('iPad', () => {
  test.use({ viewport: { width: 1024, height: 1366 } });
  test('grand écran : navigation à gauche, Vidéos et Classement dans la colonne de droite de l\'accueil', async ({ page }) => {
    await boot(page);
    await homeReady(page);
    const nav = await page.locator('#nav').boundingBox();
    expect(nav.height).toBeGreaterThan(nav.width); // verticale
    expect(nav.x).toBeLessThan(20); // capsule de verre à 12 px du bord (depuis le 19 décembre 2026)
    await page.waitForFunction(() => !D.ptStP && !D.nxP, null, { timeout: 15000 });
    // la colonne de droite (demande n° 31) : le classement de tes clubs à droite de la colonne principale
    const side = page.locator('#v-home .lh.pt .lhside');
    await expect(side.locator('.pttab')).toBeVisible();
    const [m, sd] = await Promise.all([page.locator('#v-home .lh.pt .lhmain').boundingBox(), side.boundingBox()]);
    expect(sd.x).toBeGreaterThan(m.x + m.width - 1);
    await expect(page.locator('#v-home .hside')).toHaveCount(0);
    expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(1024);
  });
});
