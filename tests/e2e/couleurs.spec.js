import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Demande n° 77 (prototype validé le 27 décembre 2026, « Tout est bon parfait. Je valide. ») : les couleurs des équipes dans
// les graphiques, les trois couleurs des résultats, les logos lisibles sur les tuiles et le multiplex tous sports avec les joueurs.

test('couleurs des équipes : la principale si elle se voit, sinon la secondaire ; deux couleurs trop proches, la droite change', async ({ page }) => {
  await boot(page); await homeReady(page);
  const r = await page.evaluate(() => ({
    // la Juventus en noir sur le fond noir : sa secondaire, le blanc ; Brighton en bleu reste bleu
    juv: tcPair({ col: '#000000', ac: '#ffffff' }, { col: '#0000ff' }, '#000000', '#ffffff', '#8e8e92'),
    // deux rouges : celui de droite prend sa secondaire
    red: tcPair({ col: '#da291c' }, { col: '#c8102e', ac: '#ffffff' }, '#000000', '#ffffff', '#8e8e92'),
    // sans couleur : les neutres du thème
    none: tcPair({}, {}, '#ffffff', '#0d0d0f', '#6b6b70'),
    vars: tcVars({ col: '#000000', ac: '#ffffff' }, { col: '#0000ff' })
  }));
  expect(r.juv).toEqual(['#ffffff', '#0000ff']);
  expect(r.red).toEqual(['#da291c', '#ffffff']);
  expect(r.none).toEqual(['#0d0d0f', '#6b6b70']);
  expect(r.vars).toBe('--tld:#ffffff;--trd:#0000ff;--tll:#000000;--trl:#0000ff');
});

test('victoire, nul, défaite : trois couleurs sourdes, un peu plus foncées en thème clair', async ({ page }) => {
  await boot(page); await homeReady(page);
  const v = () => page.evaluate(() => { const s = getComputedStyle(document.documentElement); return ['--xrv', '--xrn', '--xrd'].map(k => s.getPropertyValue(k).trim()); });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  expect(await v()).toEqual(['#3e9b63', '#c7962f', '#b5473f']);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  expect(await v()).toEqual(['#2f8552', '#b07f1f', '#ad3a33']);
});

test('logos sur les tuiles : la part visible mesurée, la combinaison retenue gardée en mémoire', async ({ page }) => {
  await boot(page); await homeReady(page);
  const r = await page.evaluate(() => {
    const px = (n, c) => { const a = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) a.set([...c, 255], i * 4); return a; };
    const lg = 'https://a.espncdn.com/i/teamlogos/nba/500/hou.png', col = '#ce1141';
    const before = tileOf({ col, logo: lg });
    tlMem()[lg + '|' + col] = { c: '#1b1c1e', d: 1 };
    return { black: tlVis(px(10, [0, 0, 0]), '#000000'), white: tlVis(px(10, [255, 255, 255]), '#000000'), dark: tlDark(lg),
      before: [before.c, before.l], after: (t => [t.c, t.l])(tileOf({ col, logo: lg })) };
  });
  expect(r.black).toBe(0);
  expect(r.white).toBe(1);
  expect(r.dark).toBe('https://a.espncdn.com/i/teamlogos/nba/500-dark/hou.png');
  expect(r.before).toEqual(['#ce1141', 'https://a.espncdn.com/i/teamlogos/nba/500/hou.png']);
  expect(r.after).toEqual(['#1b1c1e', 'https://a.espncdn.com/i/teamlogos/nba/500-dark/hou.png']);
});

test('multiplex : les joueurs de la dernière action d’ESPN, seulement si elle est le point de cette équipe ; les meneurs', async ({ page }) => {
  await boot(page); await homeReady(page);
  const r = await page.evaluate(() => {
    const g = (sport, lk, h, a) => ({ id: 'x', lk, sport, state: 'in', stName: 'STATUS_IN_PROGRESS', period: 2, clock: '8:12', date: now(), home: { id: '1', short: h, name: h, abbr: h.slice(0, 3).toUpperCase(), score: '0' }, away: { id: '2', short: a, name: a, abbr: a.slice(0, 3).toUpperCase(), score: '0' }, details: [] });
    const f = (G, p, k, lp) => { G.home.score = String(k[0]); G.away.score = String(k[1]); G.lp = lp; const x = mpFact(G, p, k); return x && x.t; };
    const nhl = g('hockey', 'nhl', 'Canadiens', 'Bruins'), nba = g('basketball', 'nba', 'Knicks', 'Celtics'), mlb = g('baseball', 'mlb', 'Yankees', 'Red Sox'), nfl = g('football', 'nfl', 'Eagles', 'Cowboys');
    const lp = (tm, ty, sv, who) => ({ id: String(Math.random()), ty, sv, tm, who });
    const out = [f(nhl, [0, 0], [1, 0], lp('1', 'Goal', 1, ['C. Caufield'])),
      f(nhl, [1, 0], [1, 1], lp('1', 'Goal', 1, ['C. Caufield'])), // la dernière action est de l'autre équipe : pas de nom
      f(nba, [50, 52], [52, 52], lp('1', 'Layup', 2, ['J. Brunson'])),
      f(mlb, [0, 0], [2, 0], lp('1', 'Home Run', 2, ['A. Judge'])),
      f(nfl, [0, 0], [7, 0], lp('1', 'Passing Touchdown', 6, ['J. Hurts', 'A. Brown']))];
    nfl.lp = lp('2', 'Interception Return', 0, ['T. Diggs']); const to = mpTurn(nfl);
    nba.home.lead = { points: { n: 'J. Brunson', v: '31' }, assists: { n: 'J. Brunson', v: '7' }, rebounds: { n: 'K. Towns', v: '12' } };
    nba.away.lead = { points: { n: 'J. Tatum', v: '28' } };
    const st = mpStarRows(nba).map(x => [x.T.short, x.r.map(y => `${y.n} ${y.t}`)]);
    return { out, to: to && to.t, st };
  });
  expect(r.out).toEqual(['But de C. Caufield · Canadiens', 'But · Bruins', 'Égalité · Knicks (J. Brunson)', 'Home run, 2 points · Yankees (A. Judge)', 'Touchdown · Eagles (J. Hurts, A. Brown)']);
  expect(r.to).toBe('Interception · Cowboys (T. Diggs)');
  // l'équipe de l'extérieur d'abord, comme l'en-tête
  expect(r.st).toEqual([['Celtics', ['J. Tatum 28 pts']], ['Knicks', ['J. Brunson 31 pts, 7 passes', 'K. Towns 12 rebonds']]]);
});
