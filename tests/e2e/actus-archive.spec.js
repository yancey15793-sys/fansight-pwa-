import { test, expect, boot, FAVS } from '../support/fixtures.js';

// Depuis le 21 décembre 2026 (demande n° 28) : l'onglet Actus des pages club et ligue vient en deuxième,
// en cartes à la manière de l'app de la Premier League (photo 16:9, titre sur trois lignes au plus), rangées
// par jour (Aujourd'hui, Hier, le jour de la semaine, puis la date). Chaque actu reçue est gardée sans limite
// de durée sur l'appareil (IndexedDB sifflet.archive). Une actu sans photo prend l'image de partage de la page
// de l'article (og:image, par le Worker), comme dans Carnet.
// Heure figée : 17 décembre 2026, 22:18 UTC (18:18 en Guadeloupe).
const NOW = Date.parse('2026-12-17T22:18:00Z'), H = 3600000;
const liv = (id, title, ago, extra = {}) => Object.assign({ id, title, link: 'https://www.theguardian.com/football/2026/' + id, date: NOW - ago * H, desc: title, img: `https://a.espncdn.com/photo/2026/${id}.jpg`, src: 'The Guardian', sid: 'guardian-foot', sport: 'soccer', lgKey: null, teamKey: null }, extra);
const LS = { 'sifflet.news': { at: NOW - 600000, src: {}, items: [liv('liv-a', 'Slot wants Liverpool to stay calm before the Anfield test', 2), liv('liv-b', 'Salah back in Liverpool training ahead of the weekend', 5)] } };
// 30 actus de Liverpool plus anciennes, une toutes les 9 h : de la veille à onze jours avant
const OLD = Array.from({ length: 30 }, (_, i) => liv('liv-old' + i, `Liverpool archive story number ${i + 1}, from the days before the trip to the Emirates`, 20 + i * 9));
const openNews = async page => {
  await page.evaluate(() => openTeam('pl', '364'));
  await expect(page.locator('#page')).toHaveClass(/\bon\b/);
  await page.locator('#page .tabs [data-act="pg-tab"][data-k="news"]').click();
  await expect(page.locator('#page .ncard').first()).toBeVisible({ timeout: 15000 });
};
const lines = page => page.$$eval('#page .ncard .tt', ts => ts.map(t => Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight))));

for (const width of [320, 390]) {
  test.describe(`iPhone ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('Actus en deuxième onglet, en cartes rangées par jour ; « Remonter le temps » jusqu\'au début de l\'archive', async ({ page }) => {
      await boot(page, { ls: LS });
      await page.evaluate(async old => { await arcLoad(); await arcPut(old); }, OLD);
      await page.evaluate(() => openTeam('pl', '364'));
      const tabs = await page.locator('#page .tabs [data-act="pg-tab"]').allTextContents();
      expect(tabs.slice(0, 2)).toEqual(['Aperçu', 'Actus']);
      await openNews(page);
      // les jours : Aujourd'hui, Hier, puis le nom du jour
      const days = await page.locator('#page .ncd').evaluateAll(hs => hs.map(h => h.firstChild.textContent));
      expect(days.slice(0, 3)).toEqual(['Aujourd’hui', 'Hier', 'Mardi']);
      await expect(page.locator('#page .ncd').first()).toContainText(/\d+ actus?$/);
      // la carte : photo 16:9 à coins arrondis, titre sur trois lignes au plus, la source et l'heure
      const im = await page.locator('#page .ncard .im').first().evaluate(e => { const r = e.getBoundingClientRect(); return [r.width / r.height, getComputedStyle(e).borderTopLeftRadius]; });
      expect(Math.abs(im[0] - 16 / 9)).toBeLessThan(0.02);
      expect(im[1]).toBe('16px');
      (await lines(page)).forEach(n => expect(n).toBeLessThanOrEqual(3));
      await expect(page.locator('#page .ncard').first().locator('.mt')).toContainText('The Guardian');
      await expect(page.locator('#page .ncard')).toHaveCount(20);
      // un trait sépare ce qui est arrivé depuis la dernière visite
      await expect(page.locator('#page .ncsep')).toHaveText('Avant ta dernière visite');
      // remonter le temps : 20 de plus, puis le début de l'archive
      await page.locator('#page [data-act="pg-nmore"]').click();
      await expect.poll(() => page.locator('#page .ncard').count()).toBeGreaterThan(31);
      await expect(page.locator('#page .ncard', { hasText: 'story number 30,' })).toHaveCount(1); // onze jours avant
      await expect(page.locator('#page .ncend')).toContainText('Tu es au début de l’archive');
      await expect(page.locator('#page .ncd').last()).toContainText(/^Dimanche 6 décembre/);
      await expect(page.locator('#page .ncnow')).toBeVisible();
      await page.locator('#page').evaluate(e => e.scrollTo(0, e.scrollHeight));
      await page.locator('#page .ncnow').click();
      await expect.poll(() => page.locator('#page').evaluate(e => e.scrollTop)).toBe(0);
      expect(await page.evaluate(() => document.querySelector('#page').scrollWidth)).toBeLessThanOrEqual(width);
    });
  });
}

test('l\'archive survit au rechargement (au-delà des 4 jours des actus) ; Mon espace la compte et la vide', async ({ page }) => {
  await boot(page, { ls: LS });
  await page.evaluate(async old => { await arcLoad(); await arcPut(old); }, OLD);
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  await openNews(page);
  await page.locator('#page [data-act="pg-nmore"]').click();
  await expect(page.locator('#page .ncard', { hasText: 'story number 30,' })).toHaveCount(1); // onze jours avant
  await page.locator('#page [data-act="pg-back"]').click();
  await page.click('#nav [data-act="go"][data-v="me"]');
  const sec = page.locator('#v-me section.sec').filter({ has: page.locator('.h2', { hasText: 'Archive des actus' }) });
  // au moins les 30 anciennes et les 2 du cache (plus celles des flux figés)
  await expect.poll(async () => +((await sec.locator('.prefl').first().innerText()).match(/\d+/) || [0])[0]).toBeGreaterThanOrEqual(32);
  await expect(sec).toContainText('Depuis le');
  page.once('dialog', d => d.accept());
  await sec.locator('[data-act="arc-clear"]').click();
  await expect(page.locator('#toast')).toHaveText('Archive vidée');
  await expect(sec.locator('.prefl').first()).toContainText(/Actus gardées\s*0/);
  expect(await page.evaluate(() => new Promise(res => { const r = indexedDB.open('sifflet.archive'); r.onsuccess = () => { const q = r.result.transaction('news').objectStore('news').count(); q.onsuccess = () => res(q.result); }; }))).toBe(0);
});

test('une actu sans photo prend l\'image de partage de son article ; une photo cassée en cherche une autre', async ({ page }) => {
  const asked = [];
  await page.route(/^https:\/\/fansight-pwa\.yancey15793\.workers\.dev\/\?og=1&url=/, r => {
    const u = new URL(r.request().url()).searchParams.get('url'); asked.push(u);
    const img = /sans-photo/.test(u) ? 'https://a.espncdn.com/photo/2026/og-sans.jpg' : /cassee/.test(u) ? 'https://a.espncdn.com/photo/2026/og-cassee.jpg' : null;
    return r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ img }) });
  });
  const ls = { 'sifflet.news': { at: NOW - 600000, src: {}, items: [
    liv('sans-photo', 'Liverpool news without a picture in its feed', 1, { img: '' }),
    liv('cassee', 'Liverpool news whose picture does not load', 3, { img: 'https://images.example.org/cassee.jpg' })] } };
  await boot(page, { ls });
  await openNews(page);
  const card = t => page.locator('#page .ncard', { hasText: t }).locator('.im');
  await expect(card('without a picture')).toHaveAttribute('src', 'https://a.espncdn.com/photo/2026/og-sans.jpg', { timeout: 10000 });
  await expect(card('does not load')).toHaveAttribute('src', 'https://a.espncdn.com/photo/2026/og-cassee.jpg', { timeout: 10000 });
  expect(asked).toContain('https://www.theguardian.com/football/2026/sans-photo');
  // la trouvaille est gardée : pas de seconde recherche après un rechargement
  const og = await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.og')));
  expect(og['https://www.theguardian.com/football/2026/sans-photo']).toBe('https://a.espncdn.com/photo/2026/og-sans.jpg');
  const n = asked.length;
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  await openNews(page);
  await expect(card('without a picture')).toHaveAttribute('src', 'https://a.espncdn.com/photo/2026/og-sans.jpg');
  expect(asked.filter(u => /sans-photo/.test(u)).length).toBe(asked.slice(0, n).filter(u => /sans-photo/.test(u)).length);
});

test('lecture des flux comme dans Carnet : flux réparé, image la plus large, images différées, srcset, pixels écartés', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    // « & » nu, entité HTML, préfixes dc: et content: non déclarés : le flux est réparé puis relu
    const xml = `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Foot01</title>
<item><title>Un & deux</title><link>https://www.foot01.com/a</link><pubDate>Thu, 17 Dec 2026 20:00:00 +0100</pubDate><media:content url="https://cdn.foot01.com/140.jpg" width="140" medium="image"/><media:content url="https://cdn.foot01.com/1200.jpg" width="1200" medium="image"/><description>T&eacute;l&eacute;</description></item>
<item><title>Deux</title><link>https://www.foot01.com/b</link><description><![CDATA[<img src="https://cdn.foot01.com/1x1.gif"><img data-lazy-src="https://cdn.foot01.com/lazy.jpg" src="data:image/gif;base64,AA">]]></description></item>
<item><title>Trois</title><link>https://www.foot01.com/c</link><dc:creator>X</dc:creator><content:encoded><![CDATA[<img srcset="https://cdn.foot01.com/300.jpg 300w, https://cdn.foot01.com/1500.jpg 1500w">]]></content:encoded><description>Résumé. Cet article Trois est apparu en premier sur Top Mercato.</description></item>
<item><title>Quatre</title><link>https://www.foot01.com/d</link><enclosure url="https://cdn.foot01.com/clip.mp4" type="video/mp4"/><description>sans image</description></item>
</channel></rss>`;
    const atom = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom</title><link rel="replies" href="https://www.sofoot.com/r"/><link rel="alternate" href="https://www.sofoot.com/a"/><updated>2026-12-17T10:00:00Z</updated></entry></feed>`;
    return { rss: parseFeed(xml, { name: 'Foot01', id: 'foot01', sport: 'soccer' }).map(n => [n.title, n.img, n.desc]), atom: parseFeed(atom, { name: 'So Foot', id: 'sofoot', sport: 'soccer' }).map(n => n.link) };
  });
  expect(r.rss).toEqual([
    ['Un & deux', 'https://cdn.foot01.com/1200.jpg', 'Télé'],
    ['Deux', 'https://cdn.foot01.com/lazy.jpg', ''],
    ['Trois', 'https://cdn.foot01.com/1500.jpg', 'Résumé.'],
    ['Quatre', '', 'sans image']]);
  expect(r.atom).toEqual(['https://www.sofoot.com/a']);
});

test('plus aucune actu ESPN en football : ni source, ni cache, ni archive ; ESPN garde la NBA', async ({ page }) => {
  const espn = (id, sport, extra = {}) => Object.assign({ id, title: 'ESPN story ' + id, link: 'https://www.espn.com/' + id, date: NOW - 3 * H, desc: '', img: '', src: 'ESPN', sport, lgKey: sport === 'soccer' ? 'pl' : 'nba', teamKey: null }, extra);
  const items = [espn('e-pl', 'soccer', { sid: 'espn-pl' }), espn('e-rss', 'soccer', { sid: 'espn-soccer-rss' }), espn('e-nba', 'basketball', { sid: 'espn-nba' })];
  await boot(page, { ls: { 'sifflet.news': { at: NOW - 600000, src: {}, items } } });
  await page.evaluate(async list => { await arcLoad(); await arcPut(list); }, [espn('a-pl', 'soccer'), espn('a-nba', 'basketball')]);
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 8000 });
  const r = await page.evaluate(async () => {
    await arcLoad(); await new Promise(r => setTimeout(r, 300));
    const db = await arcOpen();
    const arc = await new Promise(res => { const q = db.transaction('news').objectStore('news').getAll(); q.onsuccess = () => res(q.result); });
    return { src: allSources().map(s => s.id), news: D.news.map(n => n.id), arc: arc.map(n => n.id) };
  });
  expect(r.src).not.toContain('espn-soccer-rss');
  expect(r.src.filter(id => /^espn-(pl|ll|ucl)$/.test(id))).toEqual([]);
  expect(r.src).toContain('espn-nba');
  expect(r.news).not.toContain('e-pl');
  expect(r.news).not.toContain('e-rss');
  expect(r.arc).not.toContain('a-pl');
  expect(r.arc).toContain('a-nba');
});
