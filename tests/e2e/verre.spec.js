import { test, expect, boot, homeReady, STORE, meGo, skipSplash } from '../support/fixtures.js';

// Verre animé (23 décembre 2026, prototype validé) : la capsule du bas en verre React Bits (WebGL), posée sous les boutons,
// et la goutte de verre clair qui suit le doigt d'un onglet à l'autre. Le verre CSS de la capsule ne s'efface (classe lgx)
// qu'une fois le verre dessiné ; sans WebGL 2, quand une couche couvre la capsule ou avec « Verre animé » coupé, il reste.
const lgx = page => expect(page.locator('html')).toHaveClass(/(^|\s)lgx(\s|$)/, { timeout: 10000 });
const noLgx = page => expect(page.locator('html')).not.toHaveClass(/(^|\s)lgx(\s|$)/, { timeout: 10000 });
const tabs = page => page.evaluate(() => [...document.querySelectorAll('#nav button')].map(b => { const r = b.getBoundingClientRect(); return { v: b.dataset.v, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
const navBg = page => page.evaluate(() => { const s = getComputedStyle(document.querySelector('nav.main')); return { bg: s.backgroundColor, bf: s.backdropFilter || s.webkitBackdropFilter }; });
// glisser le doigt d'un point à un autre en n pas
async function slide(page, a, b, n = 24, mid) {
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.waitForTimeout(120);
  for (let k = 1; k <= n; k++) { await page.mouse.move(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n); await page.waitForTimeout(12); if (mid && k === Math.round(n / 2)) await mid(); }
  await page.mouse.up();
}

test('la capsule du bas : le verre WebGL se dessine sous les boutons, puis le verre CSS s\'efface', async ({ page }) => {
  await boot(page); await homeReady(page); await lgx(page);
  const r = await page.evaluate(() => { const n = document.querySelector('nav.main').getBoundingClientRect(), h = document.getElementById('lgxc').getBoundingClientRect(), c = document.querySelector('#lgxc canvas');
    return { same: ['left', 'top', 'width', 'height'].every(k => Math.abs(n[k] - h[k]) < 1), cw: c.width, ch: c.height, z: getComputedStyle(document.getElementById('lgxc')).zIndex }; });
  expect(r.same).toBe(true); expect(r.cw).toBeGreaterThan(300); expect(r.ch).toBeGreaterThan(60); expect(r.z).toBe('29');
  const s = await navBg(page);
  expect(s.bg).toBe('rgba(0, 0, 0, 0)'); expect(s.bf === 'none' || !s.bf).toBe(true);
  // la lentille de l'onglet actif reste celle d'aujourd'hui, la goutte n'apparaît qu'au toucher
  await expect(page.locator('#lgxd')).toBeHidden();
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('nav.main .in'), '::before').opacity)).toBe('1');
});

test('glissé du doigt : la goutte suit le doigt, l\'onglet sous elle s\'allume, le lâcher ouvre la vue ; un toucher garde son clic', async ({ page }) => {
  await boot(page); await homeReady(page); await lgx(page);
  const t = await tabs(page);
  await slide(page, t[0], t[2], 24, async () => {
    await expect(page.locator('#lgxd')).toHaveClass(/on/); await expect(page.locator('#lgxd')).toHaveClass(/big/);
    await expect(page.locator('html')).toHaveClass(/lgx-drag/);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('nav.main .in'), '::before').opacity)).toBe('0');
    // la goutte déborde de la capsule pendant l'appui
    const g = await page.evaluate(() => { const n = document.querySelector('nav.main').getBoundingClientRect(), d = document.getElementById('lgxd').getBoundingClientRect(); return d.height - n.height; });
    expect(g).toBeGreaterThan(8);
  });
  expect(await page.evaluate(() => UI.view)).toBe('news');
  await expect(page.locator('#v-news')).toHaveClass(/on/);
  await expect(page.locator('#lgxd')).toBeHidden({ timeout: 3000 });
  await expect(page.locator('html')).not.toHaveClass(/lgx-drag/);
  await expect(page.locator('#nav button[data-hv]')).toHaveCount(0);
  const t2 = await tabs(page);
  await slide(page, t2[2], t2[3], 10);
  expect(await page.evaluate(() => UI.view)).toBe('me');
  await slide(page, t2[3], t2[1], 16);
  expect(await page.evaluate(() => UI.view)).toBe('games');
  // partir de l'onglet affiché et y revenir ne fait rien (pas de remontée en haut comme au toucher)
  await page.evaluate(() => scrollTo(0, 400)); await page.waitForTimeout(200);
  const y0 = await page.evaluate(() => scrollY); expect(y0).toBeGreaterThan(100);
  await page.mouse.move(t2[1].x, t2[1].y); await page.mouse.down();
  for (const x of [t2[2].x, t2[3].x, t2[1].x]) { await page.mouse.move(x, t2[1].y, { steps: 6 }); await page.waitForTimeout(40); }
  await page.mouse.up(); await page.waitForTimeout(500);
  expect(await page.evaluate(() => [UI.view, scrollY])).toEqual(['games', y0]);
  // un simple toucher
  await page.mouse.click(t2[0].x, t2[0].y); await page.waitForTimeout(300);
  expect(await page.evaluate(() => UI.view)).toBe('home');
});

test('une page de club couvre la capsule : le verre s\'arrête, puis revient au retour', async ({ page }) => {
  await boot(page); await homeReady(page); await lgx(page);
  await page.evaluate(() => openTeam('pl', '364'));
  await expect(page.locator('#page')).toHaveClass(/on/);
  await noLgx(page);
  await expect(page.locator('#lgxc')).toBeHidden();
  await page.evaluate(() => pgBack());
  await lgx(page);
  await expect(page.locator('#lgxc')).toBeVisible();
});

test('sans WebGL 2 : la capsule garde son verre CSS et ses onglets, sans erreur', async ({ page }) => {
  await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; });
  await boot(page); await homeReady(page); await page.waitForTimeout(800);
  await noLgx(page);
  const s = await navBg(page);
  expect(s.bg).not.toBe('rgba(0, 0, 0, 0)'); expect(s.bf).toContain('blur');
  const t = await tabs(page);
  await page.mouse.click(t[1].x, t[1].y); await page.waitForTimeout(300);
  expect(await page.evaluate(() => UI.view)).toBe('games');
  await expect(page.locator('#lgxd')).toBeHidden();
});

test('Mon espace : « Verre animé » actif par défaut, coupé il rend le verre CSS, gardé à la relance', async ({ page }) => {
  await boot(page); await homeReady(page); await lgx(page);
  await meGo(page, 'pref');
  const sw = page.locator('#v-me button[data-act="glass"]');
  await expect(sw).toContainText('Verre animé'); await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await expect(page.locator('#v-me button[data-act="glass"]')).toHaveAttribute('aria-checked', 'false');
  await noLgx(page); await expect(page.locator('#lgxc')).toBeHidden();
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).glass, STORE)).toBe(false);
  await page.reload(); await skipSplash(page); await page.waitForTimeout(1500);
  await noLgx(page);
  // coupé, glisser le doigt ne fait pas apparaître la goutte
  const t = await tabs(page); await slide(page, t[0], t[2], 10);
  await expect(page.locator('#lgxd')).toBeHidden();
  await meGo(page, 'pref');
  await page.locator('#v-me button[data-act="glass"]').click();
  await lgx(page);
  // une valeur illisible reprend la valeur par défaut
  expect(await page.evaluate(() => normPrefs({ glass: 'oui' }).glass)).toBeUndefined();
});

test.describe('iPad', () => {
  test.use({ viewport: { width: 1024, height: 1366 } });
  test('barre verticale : le verre suit la barre, et la goutte glisse de haut en bas', async ({ page }) => {
    await boot(page); await homeReady(page); await lgx(page);
    const r = await page.evaluate(() => { const n = document.querySelector('nav.main').getBoundingClientRect(), h = document.getElementById('lgxc').getBoundingClientRect(); return { tall: n.height > n.width, same: Math.abs(n.height - h.height) < 1 && Math.abs(n.left - h.left) < 1 }; });
    expect(r).toEqual({ tall: true, same: true });
    const t = await tabs(page);
    await slide(page, t[0], t[3], 20, async () => {
      const d = await page.evaluate(() => { const n = document.querySelector('nav.main').getBoundingClientRect(), g = document.getElementById('lgxd').getBoundingClientRect(); return { wide: g.width > n.width, inBar: g.top >= n.top - 8 && g.bottom <= n.bottom + 8 }; });
      expect(d).toEqual({ wide: true, inBar: true });
    });
    expect(await page.evaluate(() => UI.view)).toBe('me');
  });
});

test.describe('iPhone 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test('rien ne déborde, la goutte reste près de la capsule', async ({ page }) => {
    await boot(page); await homeReady(page); await lgx(page);
    const t = await tabs(page);
    await slide(page, t[0], { x: 330, y: t[0].y }, 16, async () => {
      const d = await page.evaluate(() => { const n = document.querySelector('nav.main').getBoundingClientRect(), g = document.getElementById('lgxd').getBoundingClientRect(); return g.right <= n.right + 7 && g.left >= n.left - 7; });
      expect(d).toBe(true);
    });
    expect(await page.evaluate(() => UI.view)).toBe('me');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});

// Démarrage (30 décembre 2026) : le premier dessin du verre fait attendre l'app (0,6 à 0,9 s mesurés) ; il est fait d'avance, pendant
// le splash, et son résultat n'est jamais attendu. Compte les dessins WebGL et note où en était le splash au premier.
const spyGl = (page, more = {}) => page.addInitScript(([key, val]) => {
  if (window !== top) return;
  localStorage.setItem(key, val);
  window.__gl = { ctx: 0, draws: 0, first: '', asked: 0 };
  const get = HTMLCanvasElement.prototype.getContext, seen = new WeakSet();
  HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
    const gl = get.call(this, kind, ...a);
    if (kind === 'webgl2' && gl && !seen.has(gl)) {
      seen.add(gl); __gl.ctx++;
      const draw = gl.drawArrays.bind(gl), read = gl.readPixels.bind(gl);
      gl.drawArrays = (...x) => { if (!__gl.draws++) { const s = document.getElementById('splash'); __gl.first = !s ? 'retiré' : s.classList.contains('out') ? 'sortie' : 'affiché'; } draw(...x); };
      gl.readPixels = (...x) => { if (typeof x[6] === 'number') __gl.asked++; read(...x); }; // vers un tampon : l'app n'attend pas
    }
    return gl;
  };
}, [STORE, JSON.stringify({ onboarded: true, fav: ['C:liv', 'C:nyk', 'L:pl', 'L:nba'], ...more })]);

test('le verre se prépare pendant le splash, avant que la barre soit visible, avec un seul contexte WebGL', async ({ page }) => {
  await spyGl(page);
  await page.goto('/', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__gl && __gl.asked > 0, null, { timeout: 4800 });
  const g = await page.evaluate(() => ({ ...__gl, bar: document.documentElement.classList.contains('lgx'), cap: !!document.getElementById('lgxc') }));
  expect(g.first).toBe('affiché'); expect(g.bar).toBe(false); expect(g.cap).toBe(false);
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  await lgx(page); // la barre se sert du même contexte
  expect(await page.evaluate(() => __gl.ctx)).toBe(1);
});

test('« Verre animé » coupé : rien ne se prépare pendant le splash', async ({ page }) => {
  await spyGl(page, { glass: false });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 9000 });
  expect(await page.evaluate(() => __gl.ctx)).toBe(0);
  await noLgx(page);
});
