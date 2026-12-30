import { test, expect, boot, FAVS, skipSplash } from '../support/fixtures.js';

// Phase 1 de l'audit (20 décembre 2026) : aucun contenu venu d'un flux, d'ESPN ou d'un proxy ne doit
// pouvoir exécuter du code ni faire charger quoi que ce soit en passant par le texte, une couleur, un lien
// ou un identifiant. Chaque piège incrémente window.__fsHit s'il s'exécute ; le compteur doit rester à 0.
const HIT = 'window.__fsHit=(window.__fsHit||0)+1';
test.use({ refus: true }); // ces pièges contiennent du code : la politique de sécurité (30 décembre 2026) le refuse aussi, et le navigateur l'écrit dans sa console
const hits = page => page.evaluate(() => window.__fsHit || 0);

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Piège</title>
<item>
  <title><![CDATA[Titre <img src="https://piege.test/titre.png" onerror="${HIT}">piégé]]></title>
  <link>https://www.basketusa.com/news/piege-1/</link>
  <pubDate>${new Date().toUTCString()}</pubDate>
  <description><![CDATA[<p>Résumé <b>en gras</b> &amp; propre</p><img src="https://piege.test/resume.png"><img src=x onerror="${HIT}"><svg><image href="https://piege.test/svg.png"/></svg>]]></description>
</item>
<item>
  <title>Lien piégé</title>
  <link>javascript:${HIT}</link>
  <pubDate>${new Date().toUTCString()}</pubDate>
  <description>Ce lien ne doit jamais arriver dans l'app.</description>
</item>
</channel></rss>`;

test('flux piégé : rien ne s\'exécute, aucune image n\'est chargée, le lien javascript: est écarté', async ({ page }) => {
  const piege = [];
  page.on('request', r => { if (/piege\.test/.test(r.url())) piege.push(r.url()); });
  // Basket USA, en direct comme par le Worker, sert le flux piégé
  await page.route(/basketusa\.com(%2F|\/)feed/, r => r.fulfill({ status: 200, headers: { 'content-type': 'application/rss+xml', 'access-control-allow-origin': '*' }, body: FEED }));
  await boot(page);
  await page.evaluate(() => syncNews(true));
  await page.waitForFunction(() => !D.syncing && D.src.basketusa && D.src.basketusa.state === 'ok', null, { timeout: 20000 });
  await page.waitForTimeout(500);
  const got = await page.evaluate(() => D.news.filter(n => n.sid === 'basketusa').map(n => ({ title: n.title, desc: n.desc, link: n.link, img: n.img })));
  expect(got, 'une seule actu gardée : celle au lien https').toEqual([{ title: 'Titre piégé', desc: 'Résumé en gras & propre', link: 'https://www.basketusa.com/news/piege-1/', img: 'https://piege.test/resume.png' }]);
  expect(piege, 'images du flux chargées pendant la synchronisation').toEqual([]);
  // l'actu s'affiche bien, sans balise et sans lien javascript:
  await page.locator('#nav [data-v="news"]').click();
  await page.locator('#v-news .tabs [data-k="rc"]').click();
  await expect(page.locator('#v-news').getByText('Titre piégé').first()).toBeVisible();
  expect(await page.locator('a[href^="javascript:" i]').count(), 'lien javascript: dans la page').toBe(0);
  expect(await hits(page), 'code du flux exécuté').toBe(0);
  // à l'affichage, seule la vignette de l'actu (première image du résumé) est chargée
  expect([...new Set(piege)], 'images chargées à l\'affichage').toEqual(['https://piege.test/resume.png']);
});

test('cache d\'actus ancien : un lien javascript: déjà gardé est écarté au chargement', async ({ page }) => {
  await boot(page);
  await page.waitForFunction(() => D.newsAt > 0 && !D.syncing, null, { timeout: 20000 });
  await page.evaluate(([k]) => {
    const it = (id, link) => ({ id, title: 'Actu ' + id, link, date: Date.now(), desc: '', img: '', src: 'Test', sid: 'basketusa', sport: 'basketball', lgKey: null, teamKey: null });
    localStorage.setItem(k, JSON.stringify({ items: [it('nok', 'javascript:alert(1)'), it('nok2', 'data:text/html,x'), it('ok', 'http://www.basketusa.com/a')], at: Date.now(), src: {} }));
  }, ['sifflet.news']);
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort('failed')); // aucune synchronisation ne vient remplacer le cache
  await page.reload();
  await skipSplash(page);
  const cached = await page.evaluate(() => D.news.filter(n => /^n?ok/.test(n.id)).map(n => [n.id, n.link]));
  expect(cached).toEqual([['ok', 'https://www.basketusa.com/a']]);
});

test('club gardé sur l\'appareil avec une couleur piégée : couleur écartée, rien ne s\'exécute au lancement', async ({ page }) => {
  const bad = `#000;"><img src=x onerror="${HIT}">`;
  const xteams = { xso999: { name: 'Club Piégé', abbr: 'CPG', l: 'pl', espn: '999', m: ['club piégé'], kw: ['Club Piégé'], logo: '', col: bad, pc: bad, x: true } };
  await boot(page, { store: { onboarded: true, fav: ['C:xso999', ...FAVS], xteams } });
  await page.waitForTimeout(500);
  expect(await hits(page), 'code de la couleur exécuté').toBe(0);
  const t = await page.evaluate(() => ({ col: TEAMS.xso999.col, pc: TEAMS.xso999.pc || '' }));
  expect(t.col).toMatch(/^#[0-9a-f]{6}$/i);
  expect(t.pc).toBe('');
  await expect(page.locator('#v-home [data-fi="C:xso999"]').first()).toBeVisible();
});

test('liste de clubs ESPN, fiche de club et identifiants piégés : couleurs et ids contrôlés', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(bad => {
    // liste des clubs d'une ligue (vient du Worker ou d'un proxy)
    const { e } = teamEntry('pl', { id: '998', displayName: 'Club Liste', abbreviation: 'CLL', color: bad });
    // fiche d'un club hors catalogue (teams/{id}, même chemin)
    D.team['pl:997'] = { at: Date.now(), info: { displayName: 'Club Fiche', color: bad }, games: [], roster: null };
    const page = teamPage({ kind: 'team', lk: 'pl', id: '997', ck: null, tab: 'squad', seed: {} });
    // identifiant de match (calendrier lu par le Worker)
    const g = normGame({ id: '1"><img src=x onerror=alert(1)>', competitions: [{ competitors: [] }] }, 'pl');
    return { col: e.col, page, gid: g.id, ok: teamEntry('pl', { id: '996', displayName: 'Club Sain', color: 'C8102E' }).e.col };
  }, `000"><img src=x onerror="${HIT}">`);
  expect(r.col).toMatch(/^#[0-9a-f]{6}$/i);
  expect(r.ok, 'une couleur ESPN valide est gardée telle quelle').toBe('#C8102E');
  expect(r.page).not.toContain('onerror');
  expect(r.page).toContain('background:#1b1c1e');
  expect(r.gid).toMatch(/^[\w.-]*$/);
  await page.waitForTimeout(300);
  expect(await hits(page)).toBe(0);
});

test('porte safe : texte, adresses, couleurs et identifiants', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => ({
    text: [safe.text('<p>Un &amp; <i>deux</i></p>\n  trois'), safe.text('<script>x()</script>Quatre<style>p{}</style>'), safe.text(''), safe.text(null)],
    url: [safe.url('http://a.fr/x?y=1'), safe.url('https://a.fr/'), safe.url(' https://a.fr/b '), safe.url('javascript:alert(1)'), safe.url('JaVaScRiPt:alert(1)'), safe.url('data:text/html,x'), safe.url('//a.fr/c'), safe.url('/relatif'), safe.url('')],
    color: [safe.color('C8102E'), safe.color('#ffffff'), safe.color('fff'), safe.color('000"><b>'), safe.color(''), safe.color(null)],
    id: [safe.id('401234'), safe.id('a-b_c.1'), safe.id('1"><img>'), safe.id(null)]
  }));
  expect(r.text).toEqual(['Un & deux trois', 'Quatre', '', '']);
  expect(r.url).toEqual(['https://a.fr/x?y=1', 'https://a.fr/', 'https://a.fr/b', '', '', '', 'https://a.fr/c', '', '']);
  expect(r.color).toEqual(['#C8102E', '#ffffff', '', '', '', '']);
  expect(r.id).toEqual(['401234', 'a-b_c.1', '1img', '']);
});
