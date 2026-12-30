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

test('CANAL+ Sport : en priorité pour la Premier League et les coupes d\'Europe, ouvert dans YouTube', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const T = Date.UTC(2026, 11, 13, 15);
    const g = { id: 't2', lk: 'pl', sport: 'soccer', state: 'post', date: T, home: { id: '363', name: 'Chelsea', short: 'Chelsea' }, away: { id: '362', name: 'Aston Villa', short: 'Aston Villa' } };
    const tv = (yt, h, dt) => ({ yt, h, t: T + dt * 3600e3, ch: 'CANAL+ Sport', fk: 'T:cps', sp: 'soccer', ext: 1 });
    const own = (yt, h, dt) => ({ yt, h, t: T + dt * 3600e3, ch: 'Premier League', fk: 'L:pl', sp: 'soccer' });
    const xs = [
      tv('dddddddddd1', 'Le résumé de Chelsea / Aston Villa - Premier League 2026-27 (J16)', 2),
      own('dddddddddd2', 'Chelsea v Aston Villa | Highlights | Premier League', 4),
      own('dddddddddd3', 'Chelsea 2-2 Aston Villa | Extended Highlights', 20),
      own('dddddddddd4', 'Chelsea vs Aston Villa | Every Angle Highlights', 26),
      tv('dddddddddd5', 'Le résumé de Chelsea / Aston Villa - Arkema Première Ligue', 3),            // championnat féminin
      tv('dddddddddd6', 'Retro Premier League 2011-12 : le résumé de Chelsea / Aston Villa', 5)     // vieux match
    ];
    ytStore().e = xs;
    const out = { all: ytFor(g).map(x => [x.yt, !!x.ext]), one: ytItems([g]).map(x => x.yt) };
    // sans CANAL+, la chaîne de la compétition
    ytStore().e = xs.filter(x => x.fk !== 'T:cps'); out.noTv = ytItems([g]).map(x => x.yt);
    ytStore().e = xs.filter(x => x.fk === 'T:cps');
    out.alone = ytItems([g]).map(x => x.yt);
    // pas en Ligue 1 (autre diffuseur), ni dans un autre sport
    out.l1 = ytFor({ ...g, lk: 'l1' }).length;
    out.feeds = [ytFeeds([g]), ytFeeds([{ ...g, lk: 'l1' }]), ytFeeds([{ ...g, lk: 'ucl' }]).includes('T:cps')];
    out.parse = ytParse(`<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom"><author><name>CANAL+ Sport</name></author>
      <entry><yt:videoId>dddddddddd1</yt:videoId><title>Le résumé de Chelsea / Aston Villa - Premier League 2026-27 (J16)</title><published>2026-12-13T17:00:00+00:00</published></entry>
      <entry><yt:videoId>dddddddddd7</yt:videoId><title>TOUS LES BUTS de la 16e journée</title><published>2026-12-14T09:00:00+00:00</published></entry></feed>`, 'T:cps')
      .map(x => [x.yt, x.ch, x.sp, x.ext]);
    // ouvert dans YouTube, pas dans le lecteur de l'app
    const opened = []; window.open = (u, t, f) => { opened.push([u, t, f]); return null; };
    ytOpen('dddddddddd1'); out.opened = opened; out.player = !!document.querySelector('#lhplay iframe');
    return out;
  });
  expect(r.all).toEqual([['dddddddddd1', true], ['dddddddddd2', false], ['dddddddddd3', false]]);
  expect(r.one).toEqual(['dddddddddd1']);
  expect(r.alone).toEqual(['dddddddddd1']);
  expect(r.noTv).toEqual(['dddddddddd2']);
  expect(r.l1).toBe(0);
  expect(r.feeds[0]).toEqual(expect.arrayContaining(['L:pl', 'T:cps']));
  expect(r.feeds[1]).not.toContain('T:cps');
  expect(r.feeds[2]).toBe(true);
  expect(r.parse).toEqual([['dddddddddd1', 'CANAL+ Sport', 'soccer', 1]]);
  expect(r.opened).toEqual([['https://www.youtube.com/watch?v=dddddddddd1', '_blank', 'noopener']]);
  expect(r.player).toBe(false);
});

test('chaînes des clubs, titres de la Ligue 1, équipes de jeunes écartées, un seul résumé avec ESPN', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const T = Date.UTC(2026, 11, 13, 20);
    const g = { id: 't3', lk: 'l1', sport: 'soccer', state: 'post', date: T, home: { id: '6997', name: 'Brest', short: 'Brest' }, away: { id: '170', name: 'Troyes', short: 'Troyes' } };
    const xml = `<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom"><author><name>Ligue 1 McDonald’s</name></author>
      <entry><yt:videoId>eeeeeeeeee1</yt:videoId><title>STADE BRESTOIS 29 - ESTAC TROYES (0-1) | Week 14 - Ligue 1 McDonald's 26/27</title><published>2026-12-13T23:00:00+00:00</published></entry>
      <entry><yt:videoId>eeeeeeeeee2</yt:videoId><title>SOUS TOUS LES ANGLES : "VÉRITÉ" | OL-OM (1-2)</title><published>2026-12-14T16:00:00+00:00</published></entry></feed>`;
    const out = { l1: ytParse(xml, 'L:l1').map(x => x.yt), pl: ytParse(xml, 'L:pl').map(x => x.yt) };
    ytStore().e = ytParse(xml, 'L:l1'); out.match = ytFor(g).map(x => x.yt);
    // les chaînes des deux clubs (numéro ESPN), en plus de celle de la compétition
    out.feeds = ytFeeds([{ ...g, lk: 'pl', home: { id: '363' }, away: { id: '362' } }]);
    // équipes de jeunes, réserves et filiales écartées
    out.youth = ['HIGHLIGHTS | Spurs U21 v Albion U21 | PL2', 'Resumen del partido Betis Deportivo - Sevilla Atlético (3-0) | CANTERA',
      'Celta Fortuna vs CD Eldense (1-3) | Resumen y goles | LALIGA Hypermotion', "Getafe CF 'B' 4-2 Paso | RESUMEN J16", 'HL | GENOA 0-2 UDINESE | SERIE A ENILIVE 2026/27'].map(h => ytIsRes(h, 'S:1'));
    // Vidéos de Pour toi : le résumé YouTube remplace celui d'ESPN, les autres vidéos ESPN restent
    const m = { id: 't4', lk: 'pl', sport: 'soccer', state: 'post', date: Date.now() - 5 * 3600e3, home: { id: '364', name: 'Liverpool', short: 'Liverpool' }, away: { id: '367', name: 'Tottenham Hotspur', short: 'Tottenham' } };
    ytStore().e = [{ yt: 'ffffffffff1', h: 'Highlights: Liverpool 2-1 Tottenham Hotspur', t: m.date + 3 * 3600e3, ch: 'Liverpool FC', fk: 'S:364', sp: 'soccer' }];
    D.extra[m.id] = m; vidGames = () => [m]; ytLoad = () => { };
    D.hvs = { t4: { v: [{ id: 'esp1', h: 'Liverpool vs. Tottenham Hotspur - Game Highlights', src: 'https://x/1.mp4', th: '', gid: 't4', t: m.date + 2 * 3600e3 },
      { id: 'esp2', h: 'Salah reacts to the win', src: 'https://x/2.mp4', th: '', gid: 't4', t: m.date + 4 * 3600e3 }] } };
    ptVids(); out.pt = D.hv.map(x => x.yt || x.id);
    return out;
  });
  expect(r.l1).toEqual(['eeeeeeeeee1']);
  expect(r.pl).toEqual([]);
  expect(r.match).toEqual(['eeeeeeeeee1']);
  expect(r.feeds).toEqual(expect.arrayContaining(['L:pl', 'T:cps', 'S:363', 'S:362']));
  expect(r.youth).toEqual([false, false, false, false, true]);
  expect(r.pt.sort()).toEqual(['esp2', 'ffffffffff1']);
});

test('fiche d\'un match joué : résumé vidéo sous le score, lecteur YouTube, rien en mode sans spoiler', async ({ page }) => {
  let calls = 0; let g = null;
  await page.route(YT_ROUTE, route => { calls++;
    // la chaîne de CANAL+ Sport (diffuseur) ne donne rien dans ce test
    const xml = /UULF8ggH3zU61XO0nMskSQwZdA/.test(route.request().url()) ? feed('CANAL+ Sport', []) : g ? feed('Officiel', [entry('cccccccccc1', `${g.home} vs ${g.away} | Highlights`, g.date + 3 * 3600e3), entry('cccccccccc3', `${g.home} vs ${g.away} | Extended Highlights`, g.date + 5 * 3600e3), entry('cccccccccc2', 'Inside training | Highlights of the week', g.date + 3600e3)]) : feed('Officiel', []);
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
  const box = page.locator('#match section[aria-labelledby="ytmh"]');
  await expect(box.locator('.bxh h2')).toHaveText('Résumé vidéo', { timeout: 10000 });
  // un seul résumé par match, le premier paru
  await expect(box.locator('[data-act="yt-vid"]')).toHaveCount(1);
  await expect(box.locator('.tt')).toHaveText(`${g.home} vs ${g.away} | Highlights`);
  await expect(box.locator('.mt')).toHaveText('YouTube · Officiel');
  expect(calls).toBeGreaterThan(0);
  // gardé sur l'appareil
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.yt')).e.map(x => x.yt))).toContain('cccccccccc1');
  // première boîte de l'onglet Match, et de lui seul : les autres onglets commencent par ce qu'ils annoncent
  expect(await page.locator('#match .lbx').first().getAttribute('aria-labelledby')).toBe('ytmh');
  await page.locator('#match .mtabs [data-k="stats"]').click(); await expect(box).toHaveCount(0);
  await page.locator('#match .mtabs [data-k="res"]').click(); await expect(box).toHaveCount(1);
  // lecteur : YouTube sans cookies, et un lien pour ouvrir dans YouTube
  await box.locator('[data-act="yt-vid"]').click();
  await expect(page.locator('#lhplay iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/cccccccccc1\?/);
  await expect(page.locator('#lhplay .ytx')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=cccccccccc1');
  await page.locator('#lhplay .gb').click();
  await expect(page.locator('#lhplay iframe')).toHaveCount(0);
  // mode sans spoiler sur la compétition : plus aucune vidéo
  await page.evaluate(lk => { S.spoiler[lk] = true; renderMatch(); }, await page.evaluate(id => findGame(id).lk, g.id));
  await expect(page.locator('#match section[aria-labelledby="ytmh"]')).toHaveCount(0);
});

test('aucun résumé trouvé : aucune boîte, aucun message', async ({ page }) => {
  await page.route(YT_ROUTE, route => route.fulfill({ status: 200, contentType: 'application/atom+xml', body: feed('Officiel', []), headers: { 'access-control-allow-origin': '*' } }));
  await boot(page);
  await homeReady(page);
  const id = await page.evaluate(() => { const x = Object.values(D.days).flatMap(d => d.games).find(x => x.state === 'post' && YT_LG[x.lk]); return x && x.id; });
  test.skip(!id, 'aucun match terminé dans les données figées');
  await page.evaluate(id => openMatch(id), id);
  await page.waitForTimeout(1500);
  await expect(page.locator('#match section[aria-labelledby="ytmh"]')).toHaveCount(0);
});
