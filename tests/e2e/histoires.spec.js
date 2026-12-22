import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Depuis le 21 décembre 2026 (demande n° 27) : les affiches de l'accueil sont retirées. « Pour toi » gagne
// les histoires des clubs suivis (la tuile du rail porte un anneau et ouvre l'histoire) et « Pendant ta nuit »
// (les résultats depuis la dernière visite, en cartes à retourner). Depuis le 22 décembre 2026, les histoires ne
// contiennent que des articles (« que des écrits ») et le direct épinglé de l'en-tête est retiré.
// Données figées du 17 décembre 2026 à 22:18 UTC : Liverpool a deux actus avec photo, les Knicks un résultat
// (Pelicans–Knicks, la veille à 20:00 heure de Guadeloupe) et leurs actus du jour.
// Les deux actus de Liverpool venaient du flux BBC du club, retiré le 21 décembre 2026 (demande n° 28) : elles sont
// posées dans le cache des actus (sifflet.news), que la synchronisation garde.
const livNews = (id, title, h) => ({ id, title, link: 'https://www.theguardian.com/football/2026/dec/17/' + id, date: Date.parse(`2026-12-17T${h}:00Z`), desc: title, img: `https://a.espncdn.com/photo/2026/1217/${id}.jpg`, src: 'The Guardian', sid: 'guardian-foot', sport: 'soccer', lgKey: null, teamKey: null });
const LS = { 'sifflet.news': { at: Date.parse('2026-12-17T22:00:00Z'), src: {}, items: [
  livNews('liv-slot', 'Slot wants Liverpool to stay calm before the Anfield test', '19'),
  livNews('liv-salah', 'Salah back in Liverpool training ahead of the weekend', '16')] } };
const NIGHT = { onboarded: true, fav: FAVS, lastVisit: Date.parse('2026-12-17T00:18:00Z') };
const ready = async page => {
  await homeReady(page);
  await page.waitForFunction(() => !D.nxP && !D.stP, null, { timeout: 15000 });
  await page.waitForTimeout(200);
};
const label = page => page.locator('#story').getAttribute('aria-label');
const overflow = page => page.evaluate(() => [...document.querySelectorAll('#story .sti *')].filter(e => {
  const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1);
}).map(e => e.className || e.tagName));

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('histoires : que des articles ; l\'anneau ouvre l\'histoire, on avance, on enchaîne le club suivant, rien ne déborde', async ({ page }) => {
      await boot(page, { ls: LS });
      await ready(page);
      const tile = page.locator('#v-home [data-act="filter"][data-fi="C:liv"]');
      await expect(tile.locator('.ring')).toHaveClass(/\bsn\b/);
      await expect(tile).toContainText('nouvelle histoire');
      const n = await page.evaluate(() => storySlides('liv').length);
      expect(n).toBe(2);
      // chaque diapositive est un article des dernières 24 h, la plus récente d'abord, quatre au plus
      const all = await page.evaluate(() => S.clubs.flatMap(k => storySlides(k).map(s => ({ t: s.t, age: now() - s.n.date, k }))));
      expect(all.length).toBeGreaterThan(2);
      expect(all.every(s => s.t === 'news' && s.age < 24 * 3600e3)).toBe(true);
      expect(await page.evaluate(() => S.clubs.every(k => storySlides(k).length <= 4))).toBe(true);
      await tile.click();
      const st = page.locator('#story');
      await expect(st).toHaveClass(/\bon\b/);
      await expect(st).toHaveAttribute('role', 'dialog');
      await expect(st.locator('.stbar i')).toHaveCount(n);
      await expect(st.locator('.sthd .stn b')).toHaveText('Liverpool');
      expect(await label(page)).toBe('Histoire de Liverpool, 1 sur 2');
      // l'actu la plus récente : sa photo, son titre, « Lire l'actu » et « Page du club » ; aucun bouton de match
      await expect(st.locator('.sti.news .sttt')).toHaveText('Slot wants Liverpool to stay calm before the Anfield test');
      await expect(st.locator('.sti.news .stim')).toHaveCount(1);
      await expect(st.locator('.stft [data-act="st-read"]')).toHaveText('Lire l’actu');
      await expect(st.locator('.stft [data-act="st-club"]')).toContainText('Page du club');
      await expect(st.locator('.stc, .stvid, [data-act="st-match"]')).toHaveCount(0);
      expect(await overflow(page)).toEqual([]);
      await st.locator('.stz.r').click();
      expect(await label(page)).toBe('Histoire de Liverpool, 2 sur 2');
      await expect(st.locator('.sti.news .sttt')).toHaveText('Salah back in Liverpool training ahead of the weekend');
      // gauche revient en arrière, droite enchaîne sur les Knicks
      await st.locator('.stz.l').click();
      expect(await label(page)).toBe('Histoire de Liverpool, 1 sur 2');
      await st.locator('.stz.r').click(); await st.locator('.stz.r').click();
      expect(await label(page)).toMatch(/^Histoire de New York Knicks, 1 sur \d$/);
      await expect(st.locator('.sti.news .sttt')).not.toBeEmpty();
      expect(await overflow(page)).toEqual([]);
      // fermer : l'histoire de Liverpool est vue (anneau gris), celle des Knicks a encore des actus non vues
      await st.locator('[data-act="st-close"]').click();
      await expect(st).not.toHaveClass(/\bon\b/);
      await expect(tile.locator('.ring')).toHaveClass(/\bss\b/);
      await expect(page.locator('#v-home [data-fi="C:nyk"] .ring')).toHaveClass(/\bsn\b/);
      // vu reste vu après un rechargement
      await page.reload(); await ready(page);
      await expect(page.locator('#v-home [data-fi="C:liv"] .ring')).toHaveClass(/\bss\b/);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(width);
    });

    test('histoire sans photo : le titre seul en grand sur la couleur du club, le résumé dessous', async ({ page }) => {
      const noImg = { ...LS['sifflet.news'], items: [{ ...LS['sifflet.news'].items[0], id: 'liv-txt', img: '', desc: 'Arne Slot asks for patience before Sunday.', date: Date.parse('2026-12-17T21:00:00Z'), title: 'Slot asks Liverpool fans for patience before the Anfield derby' }, LS['sifflet.news'].items[1]] };
      await boot(page, { ls: { 'sifflet.news': noImg } });
      await ready(page);
      await page.locator('#v-home [data-fi="C:liv"]').click();
      const sti = page.locator('#story .sti');
      await expect(sti).toHaveClass(/\btx\b/);
      await expect(sti.locator('.stim')).toHaveCount(0);
      await expect(sti.locator('.sttt')).toHaveText('Slot asks Liverpool fans for patience before the Anfield derby');
      await expect(sti.locator('.stds')).toHaveText('Arne Slot asks for patience before Sunday.');
      const bg = await sti.evaluate(e => getComputedStyle(e).backgroundColor);
      expect(bg).not.toBe('rgb(11, 12, 14)');
      expect(await overflow(page)).toEqual([]);
    });
  });
}

// quatre actus de Liverpool : l'histoire a quatre diapositives
const LS4 = { 'sifflet.news': { ...LS['sifflet.news'], items: LS['sifflet.news'].items.concat([
  livNews('liv-konate', 'Konaté is fit again for Liverpool after his knee scare', '14'), livNews('liv-anfield', 'Anfield ready for a full house against Arsenal', '12')]) } };
test('histoire : rouvrir reprend à la première diapositive non vue ; pause, Échap, flèches, retour arrière', async ({ page }) => {
  await boot(page, { ls: LS4 });
  await ready(page);
  const n = await page.evaluate(() => storySlides('liv').length);
  expect(n).toBe(4);
  await page.locator('#v-home [data-fi="C:liv"]').click();
  const st = page.locator('#story');
  expect(await label(page)).toBe(`Histoire de Liverpool, 1 sur ${n}`);
  await st.locator('.stz.r').click();
  await page.keyboard.press('Escape');
  await expect(st).not.toHaveClass(/\bon\b/);
  // la 3e diapositive n'a pas été vue : l'histoire reprend là
  await page.locator('#v-home [data-fi="C:liv"]').click();
  expect(await label(page)).toBe(`Histoire de Liverpool, 3 sur ${n}`);
  // pause : la barre ne bouge plus, même quand le temps de la diapositive serait écoulé
  await st.locator('[data-act="st-pause"]').click();
  await expect(st.locator('[data-act="st-pause"]')).toHaveAttribute('aria-label', 'Reprendre');
  await page.evaluate(() => { ST.el = 5990; });
  await page.waitForTimeout(400);
  expect(await label(page)).toBe(`Histoire de Liverpool, 3 sur ${n}`);
  // reprise : la diapositive se termine et la suivante arrive seule
  await st.locator('[data-act="st-pause"]').click();
  await page.evaluate(() => { ST.el = 5990; });
  await expect.poll(() => label(page)).toBe(`Histoire de Liverpool, 4 sur ${n}`);
  // flèches du clavier
  await page.keyboard.press('ArrowLeft');
  expect(await label(page)).toBe(`Histoire de Liverpool, 3 sur ${n}`);
  // le retour arrière du navigateur ferme l'histoire, pas l'accueil
  await page.goBack();
  await expect(st).not.toHaveClass(/\bon\b/);
  await expect(page.locator('#v-home')).toBeVisible();
});

test('histoire : « Page du club » ouvre la page par-dessus, l\'histoire attend en pause', async ({ page }) => {
  await boot(page, { ls: LS });
  await ready(page);
  await page.locator('#v-home [data-fi="C:nyk"]').click();
  const st = page.locator('#story');
  await st.locator('[data-act="st-club"]').click();
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await expect(page.locator('#page')).toContainText('Knicks');
  const i = await label(page);
  await page.evaluate(() => { ST.el = 5990; });
  await page.waitForTimeout(400);
  expect(await label(page)).toBe(i);
  await page.locator('#page [data-act="pg-back"]').click();
  await expect(page.locator('#page')).not.toHaveClass(/\bon\b/);
  await expect(st).toHaveClass(/\bon\b/);
});

test('plus de direct épinglé : un match en cours de tes clubs n\'est plus dans l\'en-tête fixe, il reste dans les tickets', async ({ page }) => {
  await boot(page, { ls: LS });
  await ready(page);
  const id = await page.evaluate(() => {
    const g = D.days[TODAY()].games.find(x => isMine(x) && !x.demo) || D.days[TODAY()].games.find(x => !x.demo);
    Object.assign(g, { state: 'in', clock: "67'", details: [] }); g.home.score = '1'; g.away.score = '0'; g.date = now() - 70 * MIN;
    renderHome(); return g.id;
  });
  await expect(page.locator('.ldock, .ldc')).toHaveCount(0);
  await expect(page.locator('#v-home .vfix [data-id="' + id + '"]')).toHaveCount(0);
  await expect(page.locator(`#v-home .tix [data-id="${id}"]`)).toHaveCount(1);
});

test('Pendant ta nuit : le score reste caché jusqu\'au retournement, gardé à la relance ; le briefing ne le dévoile pas', async ({ page }) => {
  await boot(page, { store: NIGHT, ls: LS });
  await ready(page);
  const sec = page.locator('#v-home .night');
  await expect(sec.locator('.h2')).toHaveText('Pendant ta nuit');
  const card = sec.locator('.nc');
  await expect(card).toHaveCount(1);
  const id = await card.getAttribute('data-id');
  const g = await page.evaluate(id => { const g = findGame(id); return { a: g.away.score, h: g.home.score }; }, id);
  // recto : les deux clubs, pas de score lisible (le verso est masqué aux lecteurs d'écran)
  await expect(card).not.toHaveClass(/\bon\b/);
  await expect(card.locator('.nf')).toContainText('Pelicans');
  await expect(card.locator('.nf')).toContainText('Knicks');
  await expect(card.locator('.nf')).not.toContainText(g.h);
  await expect(card.locator('.nb')).toHaveAttribute('aria-hidden', 'true');
  expect(await card.getAttribute('aria-label')).not.toContain(g.h);
  // le briefing annonce les cartes sans les scores, et le match n'est pas dans les tickets
  await expect(page.locator('#v-home .brief')).toContainText('1 résultat de tes clubs pendant ta nuit');
  await expect(page.locator(`#v-home .tix .tk[data-id="${id}"]`)).toHaveCount(0);
  // retourner : l'issue et le score ; un second toucher ouvre le centre de match
  await card.click();
  await expect(card).toHaveClass(/\bon\b/);
  await expect(card.locator('.nr')).toHaveText(/^(Victoire|Défaite|Nul)$/);
  await expect(card.locator('.nb')).toHaveAttribute('aria-hidden', 'false');
  expect(await card.getAttribute('aria-label')).toContain(g.h);
  expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(390);
  // le retournement est gardé sur l'appareil (et vaut « Révéler » en mode sans spoiler)
  expect(await page.evaluate(id => !!JSON.parse(localStorage.getItem('sifflet.v1')).flip[id], id)).toBe(true);
  await card.click();
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
});

test('Pendant ta nuit : rien sans résultat depuis la dernière visite', async ({ page }) => {
  await boot(page, { ls: LS });
  await ready(page);
  await expect(page.locator('#v-home .night')).toHaveCount(0);
});
