import { test, expect, boot, STORE, meGo } from '../support/fixtures.js';

// Calendrier des suivis (demande n° 72, partie 2) : la ligne et la page de Mon espace, l'adresse fixe tirée au hasard,
// la liste des suivis envoyée au Worker (routes /cal/* servies ici, chaque envoi gardé) et l'événement du calendrier
// (?m=<id>&d=<jour>) qui ouvre son match.
async function worker(page, { fail = false } = {}) {
  const calls = [];
  await page.route(/^https:\/\/fansight-pwa\.yancey15793\.workers\.dev\/cal\//, async r => {
    const q = r.request(), p = new URL(q.url()).pathname;
    calls.push({ p, body: q.postData() ? JSON.parse(q.postData()) : null });
    await r.fulfill({ status: fail ? 503 : 200, contentType: 'application/json', headers: { 'access-control-allow-origin': 'http://localhost:8790' }, body: JSON.stringify({ ok: !fail }) });
  });
  return calls;
}
const sec = page => page.locator('#cal-sec');
const saved = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)).cal, STORE);
// la navigation vers webcal:// est gardée au lieu d'ouvrir l'app Calendrier
const noNav = page => page.evaluate(() => { window.__nav = []; calNav = u => window.__nav.push(u); });

test('la ligne de Mon espace dit le nombre de suivis, la page les liste (football, NBA) et ce qui n\'y est pas', async ({ page }) => {
  await worker(page);
  await boot(page, { store: { onboarded: true, fav: ['C:liv', 'C:nyk', 'L:pl', 'L:nba', 'C:rma', 'L:atp'] } });
  await page.click('#nav [data-act="go"][data-v="me"]');
  const row = page.locator('#v-me .mer[data-k="cal"]');
  await expect(row).toContainText('Calendrier');
  await expect(row).toContainText('3 suivis');
  // juste après les alertes, dans la même boîte
  expect(await page.locator('#v-me .megp').first().locator('.mer').evaluateAll(r => r.map(x => x.dataset.k))).toEqual(['fav', 'al', 'cal', 'spo']);
  await meGo(page, 'cal');
  await expect(page.locator('#v-me .mett')).toHaveText('Calendrier');
  await expect(sec(page).locator('[data-act="cal-sub"]')).toHaveText('S’abonner dans Calendrier');
  await expect(sec(page).locator('[data-act="cal-copy"]')).toHaveText('Copier l’adresse');
  await expect(sec(page).locator('.prefl b')).toHaveText(['Liverpool', 'New York Knicks', 'Real Madrid']);
  await expect(sec(page).locator('.prefl small')).toHaveText(['Toutes ses compétitions', 'Saison et playoffs', 'Toutes ses compétitions']);
  await expect(sec(page)).toContainText('Le tennis : l’horaire d’un match n’est connu que la veille.');
  await expect(sec(page)).toContainText('Sans les scores.');
  await expect(sec(page)).toContainText('Ni nom ni compte.');
  // pas d'adresse encore : rien à couper
  await expect(sec(page).locator('[data-act="cal-off"]')).toHaveCount(0);
});

test('s\'abonner : un code de 22 caractères, la liste envoyée au Worker, puis webcal:// vers l\'adresse fixe', async ({ page }) => {
  const calls = await worker(page);
  await boot(page, { store: { onboarded: true, fav: ['C:liv', 'C:nyk', 'L:pl'] } });
  await meGo(page, 'cal'); await noNav(page);
  await sec(page).locator('[data-act="cal-sub"]').click();
  await expect.poll(() => page.evaluate(() => window.__nav.length)).toBe(1);
  const c = await saved(page);
  expect(c.id).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect(c.sig).toBe('s364~nba.18');
  expect(calls).toEqual([{ p: '/cal/set', body: { id: c.id, c: 's364~nba.18' } }]);
  expect(await page.evaluate(() => window.__nav[0])).toBe('webcal://fansight-pwa.yancey15793.workers.dev/cal/' + c.id + '.ics');
  await expect(sec(page)).toContainText('Adresse créée');
  await expect(sec(page).locator('[data-act="cal-off"]')).toHaveText('Couper l’adresse');
  // le même code au deuxième abonnement : l'adresse est fixe
  await sec(page).locator('[data-act="cal-sub"]').click();
  await expect.poll(() => page.evaluate(() => window.__nav.length)).toBe(2);
  expect((await saved(page)).id).toBe(c.id);
});

test('un suivi ajouté ou retiré part au Worker sous le même code, sans s\'abonner de nouveau', async ({ page }) => {
  const calls = await worker(page);
  await boot(page, { store: { onboarded: true, fav: ['C:liv', 'L:pl'], cal: { id: 'AbCdEfGhIjKlMnOpQrStUv', sig: 's364', at: 1 } } });
  // la liste n'a pas changé : rien n'est envoyé au démarrage
  await page.waitForTimeout(2600);
  expect(calls).toEqual([]);
  await page.evaluate(() => { S.fav.push('C:nyk'); S.clubs.push('nyk'); save(); document.body.click(); });
  await expect.poll(() => calls.length, { timeout: 6000 }).toBe(1);
  expect(calls[0]).toEqual({ p: '/cal/set', body: { id: 'AbCdEfGhIjKlMnOpQrStUv', c: 's364~nba.18' } });
  expect((await saved(page)).sig).toBe('s364~nba.18');
  // plus aucun suivi pour le calendrier : il est vidé, le code reste
  await page.evaluate(() => { S.fav = ['L:pl']; S.clubs = []; save(); document.body.click(); });
  await expect.poll(() => calls.length, { timeout: 6000 }).toBe(2);
  expect(calls[1]).toEqual({ p: '/cal/del', body: { id: 'AbCdEfGhIjKlMnOpQrStUv' } });
  expect((await saved(page)).id).toBe('AbCdEfGhIjKlMnOpQrStUv');
});

test('F1, UFC et combattant : f1, ufc et mm<id> ; un pilote suivi compte pour la F1', async ({ page }) => {
  await worker(page);
  await boot(page, { store: { onboarded: true, fav: ['L:ufc'] } });
  // un pilote et un combattant suivis comme dans l'app (fiches faites par f1Key et mmKey)
  await page.evaluate(() => { const d = f1Key('4665', { name: 'Max Verstappen' }), m = mmKey('3155420', { name: 'Yair Rodriguez' }); addXTeam(d, XT[d]); addXTeam(m, XT[m]); S.fav.push('C:' + d, 'C:' + m); S.clubs.push(d, m); save(); });
  await meGo(page, 'cal');
  expect(await page.evaluate(() => calList())).toBe('ufc~f1~mm3155420');
  await expect(sec(page).locator('.prefl b')).toHaveText(['UFC', 'Formule 1', 'Yair Rodriguez']);
});

test('couper l\'adresse : le Worker vide le calendrier, l\'app oublie le code', async ({ page }) => {
  const calls = await worker(page);
  await boot(page, { store: { onboarded: true, fav: ['C:liv'], cal: { id: 'AbCdEfGhIjKlMnOpQrStUv', sig: 's364', at: 1 } } });
  await meGo(page, 'cal');
  await sec(page).locator('[data-act="cal-off"]').click();
  await expect(sec(page).locator('[data-act="cal-off"]')).toHaveCount(0);
  expect(calls.filter(c => c.p === '/cal/del')).toEqual([{ p: '/cal/del', body: { id: 'AbCdEfGhIjKlMnOpQrStUv' } }]);
  expect(await saved(page)).toBeUndefined();
  await expect(page.locator('#toast')).toContainText('Adresse coupée');
});

test('Worker injoignable : pas de code gardé, un message, l\'adresse copiée ou montrée sinon', async ({ page, context }) => {
  await worker(page, { fail: true });
  await boot(page, { store: { onboarded: true, fav: ['C:liv'] } });
  await meGo(page, 'cal'); await noNav(page);
  await sec(page).locator('[data-act="cal-sub"]').click();
  await expect(page.locator('#toast')).toContainText('Le calendrier ne répond pas');
  expect(await saved(page)).toBeUndefined();
  expect(await page.evaluate(() => window.__nav.length)).toBe(0);
  await page.unroute(/\/cal\//); await worker(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await sec(page).locator('[data-act="cal-copy"]').click();
  await expect(page.locator('#toast')).toContainText('Adresse copiée');
  const id = (await saved(page)).id;
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://fansight-pwa.yancey15793.workers.dev/cal/' + id + '.ics');
});

test('préférences relues sans confiance : un code mal formé est effacé', async ({ page }) => {
  await worker(page);
  await boot(page, { store: { onboarded: true, fav: ['C:liv'], cal: { id: '../x', sig: 's364' } } });
  expect(await page.evaluate(() => S.cal)).toBeUndefined();
});

test('l\'événement du calendrier (?m=<id>&d=<jour>) ouvre son match', async ({ page }) => {
  await worker(page);
  // un match des données figées, cherché d'abord le jour donné par le lien
  await boot(page);
  const g = await page.evaluate(() => { for (const k in D.days) for (const x of D.days[k].games) if (!x.demo) return { id: x.id, d: new Date(x.date).toISOString().slice(0, 10).replace(/-/g, '') }; return null; });
  expect(g).not.toBeNull();
  await page.goto('/?m=' + g.id + '&d=' + g.d);
  await expect(page.locator('#match')).toHaveClass(/open|on/, { timeout: 10000 });
  expect(await page.evaluate(() => location.search)).toBe('');
});
