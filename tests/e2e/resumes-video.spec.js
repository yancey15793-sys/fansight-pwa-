import { test, expect, boot, homeReady } from '../support/fixtures.js';

/* Résumés vidéo officiels (YouTube) : flux des chaînes des ligues et des clubs lus par notre Worker,
   rattachés à un match seulement si le titre est un résumé qui nomme les deux équipes, paru dans les 4 jours. */

const entry = (id, title, at) => `<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><title>${title}</title><published>${new Date(at).toISOString()}</published></entry>`;
const feed = (author, entries) => `<?xml version="1.0" encoding="UTF-8"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom"><title>${author}</title><author><name>${author}</name></author>${entries.join('')}</feed>`;
const YT_ROUTE = /workers\.dev\/\?url=https%3A%2F%2Fwww\.youtube\.com%2Ffeeds%2Fvideos\.xml/;

test('titres : seuls les résumés qui nomment les deux équipes, aux bonnes dates', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const T = Date.UTC(2026, 11, 13, 15); // samedi 13 décembre 2026, 15 h UTC
    const g = { id: 't1', lk: 'pl', sport: 'soccer', state: 'post', date: T, home: { id: '364', name: 'Liverpool', short: 'Liverpool' }, away: { id: '367', name: 'Tottenham Hotspur', short: 'Tottenham' } };
    const e = (yt, h, dt) => ({ yt, h, t: T + dt * 3600e3, ch: 'Liverpool FC', fk: 'C:liv', sp: 'soccer' });
    const xs = [
      e('aaaaaaaaaa1', 'Highlights: Liverpool 2-1 Tottenham Hotspur | A Cody Gakpo double!', 3),
      e('aaaaaaaaaa2', 'Liverpool 2-1 Spurs | Extended Highlights | Premier League', 30),
      e('aaaaaaaaaa3', 'Highlights: Liverpool FC Women 1-1 Tottenham', 5),            // équipe féminine
      e('aaaaaaaaaa4', 'Liverpool 3-0 Brentford | Highlights', 4),                     // un autre adversaire
      e('aaaaaaaaaa5', 'Liverpool v Tottenham | Highlights', -20),                     // paru avant le match
      e('aaaaaaaaaa6', 'Liverpool vs Tottenham Highlights | December 6, 2026', 6),     // date du titre différente
      e('aaaaaaaaaa7', 'Liverpool 4-0 Tottenham | 2008 Highlights', 7),                // vieux match rediffusé
      e('aaaaaaaaaa8', 'Post-Match press conference: Liverpool 2-1 Tottenham Hotspur', 2),
      e('aaaaaaaaaa9', 'Liverpool v Tottenham Highlights', 24 * 5)                     // plus de 4 jours après
    ];
    ytStore().e = xs;
    const out = { all: ytFor(g).map(x => x.yt), one: ytItems([g]).map(x => x.yt) };
    S.spoiler.liv = true; out.masked = ytFor(g).length; delete S.spoiler.liv;
    out.pre = ytFor({ ...g, state: 'pre' }).length;
    out.basket = ytFor({ ...g, sport: 'basketball' }).length;
    out.parse = ytParse(`<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom"><author><name>NBA</name></author>
      <entry><yt:videoId>UDqRsJTSwss</yt:videoId><title>PACERS at LAKERS | FULL GAME HIGHLIGHTS | December 21, 2026</title><published>2026-12-22T06:09:00+00:00</published></entry>
      <entry><yt:videoId>bbbbbbbbbb1</yt:videoId><title>NBA's Nightly Recap | December 21, 2026</title><published>2026-12-22T07:20:00+00:00</published></entry></feed>`, 'L:nba')
      .map(x => [x.yt, x.ch, x.sp]);
    return out;
  });
  expect(r.all).toEqual(['aaaaaaaaaa1', 'aaaaaaaaaa2']);
  expect(r.one).toEqual(['aaaaaaaaaa1']);
  expect(r.masked).toBe(0);
  expect(r.pre).toBe(0);
  expect(r.basket).toBe(0);
  expect(r.parse).toEqual([['UDqRsJTSwss', 'NBA', 'basketball']]);
});

test('fiche d\'un match joué : résumé vidéo sous le score, lecteur YouTube, rien en mode sans spoiler', async ({ page }) => {
  let calls = 0; let g = null;
  await page.route(YT_ROUTE, route => { calls++;
    const xml = g ? feed('Officiel', [entry('cccccccccc1', `${g.home} vs ${g.away} | Highlights`, g.date + 3 * 3600e3), entry('cccccccccc2', 'Inside training | Highlights of the week', g.date + 3600e3)]) : feed('Officiel', []);
    route.fulfill({ status: 200, contentType: 'application/atom+xml', body: xml, headers: { 'access-control-allow-origin': '*' } }); });
  // le lecteur YouTube n'est pas joignable dans les tests : une page vide à sa place
  await page.route(/youtube-nocookie\.com/, route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>lecteur</title>' }));
  await boot(page);
  await homeReady(page);
  // un match terminé du jour, d'une compétition qui a sa chaîne officielle
  g = await page.evaluate(() => { const x = Object.values(D.days).flatMap(d => d.games).find(x => x.state === 'post' && YT_LG[x.lk] && x.home.short && x.away.short);
    return x && { id: x.id, home: x.home.short, away: x.away.short, date: x.date }; });
  test.skip(!g, 'aucun match terminé dans les données figées');
  await page.evaluate(id => openMatch(id), g.id);
  const box = page.locator('#match .ytm');
  await expect(box.locator('.bxh h2')).toHaveText('Résumé vidéo', { timeout: 10000 });
  await expect(box.locator('[data-act="yt-vid"]')).toHaveCount(1);
  await expect(box.locator('.tt')).toHaveText(`${g.home} vs ${g.away} | Highlights`);
  await expect(box.locator('.mt')).toHaveText('YouTube · Officiel');
  expect(calls).toBeGreaterThan(0);
  // gardé sur l'appareil
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.yt')).e.map(x => x.yt))).toContain('cccccccccc1');
  // la boîte reste sous le score sur les autres onglets
  await page.locator('#match .mtabs [data-k="stats"]').click();
  await expect(box).toHaveCount(1);
  // lecteur : YouTube sans cookies, et un lien pour ouvrir dans YouTube
  await box.locator('[data-act="yt-vid"]').click();
  await expect(page.locator('#lhplay iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/cccccccccc1\?/);
  await expect(page.locator('#lhplay .ytx')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=cccccccccc1');
  await page.locator('#lhplay .gb').click();
  await expect(page.locator('#lhplay iframe')).toHaveCount(0);
  // mode sans spoiler sur la compétition : plus aucune vidéo
  await page.evaluate(lk => { S.spoiler[lk] = true; renderMatch(); }, await page.evaluate(id => findGame(id).lk, g.id));
  await expect(page.locator('#match .ytm')).toHaveCount(0);
});

test('aucun résumé trouvé : aucune boîte, aucun message', async ({ page }) => {
  await page.route(YT_ROUTE, route => route.fulfill({ status: 200, contentType: 'application/atom+xml', body: feed('Officiel', []), headers: { 'access-control-allow-origin': '*' } }));
  await boot(page);
  await homeReady(page);
  const id = await page.evaluate(() => { const x = Object.values(D.days).flatMap(d => d.games).find(x => x.state === 'post' && YT_LG[x.lk]); return x && x.id; });
  test.skip(!id, 'aucun match terminé dans les données figées');
  await page.evaluate(id => openMatch(id), id);
  await page.waitForTimeout(1500);
  await expect(page.locator('#match .ytm')).toHaveCount(0);
});
