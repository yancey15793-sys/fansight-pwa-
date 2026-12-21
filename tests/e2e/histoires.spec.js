import { test, expect, boot, homeReady, FAVS } from '../support/fixtures.js';

// Depuis le 21 décembre 2026 (demande n° 27) : les affiches de l'accueil sont retirées. « Pour toi » gagne
// les histoires des clubs suivis (la tuile du rail porte un anneau et ouvre l'histoire), le direct épinglé
// dans l'en-tête fixe et « Pendant ta nuit » (les résultats depuis la dernière visite, en cartes à retourner).
// Données figées du 17 décembre 2026 à 22:18 UTC : Liverpool a deux actus avec photo puis son prochain match,
// les Knicks un résultat (Pelicans–Knicks, la veille à 20:00 heure de Guadeloupe), deux actus et le prochain match.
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

    test('histoires : l\'anneau du rail ouvre l\'histoire, on avance, on enchaîne le club suivant, rien ne déborde', async ({ page }) => {
      await boot(page, { ls: LS });
      await ready(page);
      const tile = page.locator('#v-home [data-act="filter"][data-fi="C:liv"]');
      await expect(tile.locator('.ring')).toHaveClass(/\bsn\b/);
      await expect(tile).toContainText('nouvelle histoire');
      const n = await page.evaluate(() => storySlides('liv').length);
      expect(n).toBe(3);
      await tile.click();
      const st = page.locator('#story');
      await expect(st).toHaveClass(/\bon\b/);
      await expect(st).toHaveAttribute('role', 'dialog');
      await expect(st.locator('.stbar i')).toHaveCount(n);
      await expect(st.locator('.sthd .stn b')).toHaveText('Liverpool');
      expect(await label(page)).toBe('Histoire de Liverpool, 1 sur 3');
      // une actu : sa photo, son titre, « Lire l'actu » et « Page du club »
      await expect(st.locator('.sti.news .sttt')).not.toBeEmpty();
      await expect(st.locator('.stft [data-act="st-read"]')).toHaveText('Lire l’actu');
      await expect(st.locator('.stft [data-act="st-club"]')).toContainText('Page du club');
      expect(await overflow(page)).toEqual([]);
      await st.locator('.stz.r').click();
      expect(await label(page)).toBe('Histoire de Liverpool, 2 sur 3');
      await st.locator('.stz.r').click();
      // le prochain match : le compte à rebours, l'adversaire en entier
      await expect(st.locator('.sti.next .stbig')).not.toBeEmpty();
      await expect(st.locator('.sti.next .stvs')).toHaveText(/^(contre|chez)$/);
      const cut = await page.evaluate(() => [...document.querySelectorAll('#story .stt b, #story .stbig')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
      expect(cut, 'noms coupés').toEqual([]);
      expect(await overflow(page)).toEqual([]);
      // gauche revient en arrière, droite enchaîne sur les Knicks
      await st.locator('.stz.l').click();
      expect(await label(page)).toBe('Histoire de Liverpool, 2 sur 3');
      await st.locator('.stz.r').click(); await st.locator('.stz.r').click();
      expect(await label(page)).toMatch(/^Histoire de New York Knicks, 1 sur 4$/);
      // le résultat : l'issue en grand et le score
      await expect(st.locator('.sti.res .stbig')).toHaveText(/^(Victoire|Défaite|Nul)$/);
      await expect(st.locator('.sti.res .sts')).toHaveText(/^\d+-\d+$/);
      await expect(st.locator('.stft [data-act="st-match"]')).toHaveText('Voir le match');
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
  });
}

test('histoire : rouvrir reprend à la première diapositive non vue ; pause, Échap, retour arrière', async ({ page }) => {
  await boot(page, { ls: LS });
  await ready(page);
  await page.locator('#v-home [data-fi="C:nyk"]').click();
  const st = page.locator('#story');
  expect(await label(page)).toBe('Histoire de New York Knicks, 1 sur 4');
  await st.locator('.stz.r').click();
  await page.keyboard.press('Escape');
  await expect(st).not.toHaveClass(/\bon\b/);
  // la 3e diapositive n'a pas été vue : l'histoire reprend là
  await page.locator('#v-home [data-fi="C:nyk"]').click();
  expect(await label(page)).toBe('Histoire de New York Knicks, 3 sur 4');
  // pause : la barre ne bouge plus, même quand le temps de la diapositive serait écoulé
  await st.locator('[data-act="st-pause"]').click();
  await expect(st.locator('[data-act="st-pause"]')).toHaveAttribute('aria-label', 'Reprendre');
  await page.evaluate(() => { ST.el = 5990; });
  await page.waitForTimeout(400);
  expect(await label(page)).toBe('Histoire de New York Knicks, 3 sur 4');
  // reprise : la diapositive se termine et la suivante arrive seule
  await st.locator('[data-act="st-pause"]').click();
  await page.evaluate(() => { ST.el = 5990; });
  await expect.poll(() => label(page)).toBe('Histoire de New York Knicks, 4 sur 4');
  // flèches du clavier
  await page.keyboard.press('ArrowLeft');
  expect(await label(page)).toBe('Histoire de New York Knicks, 3 sur 4');
  // le retour arrière du navigateur ferme l'histoire, pas l'accueil
  await page.goBack();
  await expect(st).not.toHaveClass(/\bon\b/);
  await expect(page.locator('#v-home')).toBeVisible();
});

test('histoire : « Page du club » ouvre la page par-dessus ; sans spoiler, le score attend « Révéler le score »', async ({ page }) => {
  await boot(page, { store: { onboarded: true, fav: FAVS, spoiler: { nyk: true }, spo0: 1 }, ls: LS });
  await ready(page);
  await page.locator('#v-home [data-fi="C:nyk"]').click();
  const st = page.locator('#story');
  await expect(st.locator('.sti.res .stbig')).toHaveText('Terminé');
  await expect(st.locator('.sti.res .sts')).toHaveText('– : –');
  await st.locator('[data-act="st-reveal"]').click();
  await expect(st.locator('.sti.res .stbig')).toHaveText(/^(Victoire|Défaite|Nul)$/);
  await expect(st.locator('.sti.res .sts')).toHaveText(/^\d+-\d+$/);
  // la page du club s'ouvre au-dessus : l'histoire est en pause, la refermer y ramène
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

test('direct épinglé : un match en cours de tes clubs reste dans l\'en-tête fixe, s\'anime au but, ouvre le centre de match', async ({ page }) => {
  await boot(page, { ls: LS });
  await ready(page);
  await expect(page.locator('#v-home .ldock')).toHaveCount(0);
  // aucun club suivi ne joue dans les données figées : on met en direct un match de foot du jour, rattaché à Liverpool
  // par son calendrier (comme loadNext le fait pour un match hors des ligues du jour)
  const id = await page.evaluate(() => {
    const g = Object.values(D.days).flatMap(d => (d && d.games) || []).find(x => x.sport === 'soccer' && !x.demo);
    g.date = now() - 70 * MIN; D.nx.liv = { at: now(), gs: [g] };
    Object.assign(g, { state: 'in', clock: "67'", details: [] }); g.home.score = '1'; g.away.score = '0';
    renderHome(); return g.id;
  });
  const card = page.locator(`#v-home .vfix .ldock .ldc[data-id="${id}"]`);
  await expect(card).toBeVisible();
  await expect(card.locator('.rg i')).toHaveText("67'");
  await expect(card.locator('.lds')).toHaveText('1-0');
  // toujours visible en bas de page : il est dans l'en-tête fixe
  await page.evaluate(() => scrollTo(0, document.scrollingElement.scrollHeight));
  await page.waitForTimeout(300);
  await expect(card).toBeInViewport();
  // un but : la carte s'anime avec le buteur
  await page.evaluate(id => { const g = findGame(id); g.home.score = '2'; g.clock = "71'"; g.details.push({ kind: 'goal', who: 'Buteur Test', clock: "71'", side: 'home' }); renderHome(); }, id);
  await expect(card).toHaveClass(/\bgoal\b/);
  await expect(card.locator('.ldm')).toHaveText(/But · Buteur Test 71'/);
  expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(390);
  await card.click();
  await expect(page.locator('#match')).toHaveClass(/\bon\b/);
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
