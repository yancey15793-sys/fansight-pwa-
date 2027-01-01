import { test, expect, boot, FAVS } from '../support/fixtures.js';

// La page Actus, rangée (audit du 29 décembre 2026), puis « au fil » (prototype du 1er janvier 2027, validé « Oui ») : `ED.tour`, `art`, `car`, `filGrp`, `filRow`.
// Le tour de tes clubs : un panneau par club, choisi par son logo. Le fil : un même sujet repris par plusieurs médias en une entrée.
// Heure figée : jeudi 17 décembre 2026, 18:18 en Guadeloupe. Clubs suivis : Liverpool, Knicks, Real Madrid.
const T0 = Date.parse('2026-12-17T22:18:00Z'), V = '#v-news';
const it = (id, title, src, hAgo, x = {}) => ({ id, title, link: 'https://www.lequipe.fr/' + id, date: T0 - hAgo * 3600e3, desc: title, img: `https://a.espncdn.com/photo/2026/1217/${id}.jpg`, src, sid: 'x-' + src, sport: 'soccer', ...x });
const ITEMS = [
  it('s1', 'Liverpool : Mohamed Salah prolonge son contrat jusqu’en 2028', 'L’Équipe', .5), it('s2', 'Mohamed Salah prolonge son contrat avec Liverpool jusqu’en 2028', 'RMC Sport', 2), it('s3', 'Officiel : Salah prolonge à Liverpool jusqu’en 2028', 'Foot Mercato', 9),
  it('k1', 'Les Knicks enchaînent une cinquième victoire de suite face à Boston', 'Basket USA', 8, { sport: 'basketball' }), it('k2', 'Cinquième victoire de suite pour les Knicks contre Boston', 'Basket Session', 10, { sport: 'basketball' }),
  // Liverpool : la plus récente ne nomme pas le club dans son titre, elle passe après les deux autres
  it('l1', 'Gakpo raconte son enfance à Eindhoven', 'L’Équipe', 3, { desc: 'L’ailier de Liverpool se confie.' }), it('l2', 'Liverpool ouvre son musée aux supporters', 'RMC Sport', 5), it('l3', 'Anfield affiche complet jusqu’au printemps', 'L’Équipe', 6),
  it('n1', 'Les Knicks dévoilent un maillot rétro', 'Basket USA', 4, { sport: 'basketball' }),
  // Real Madrid : cinq actus sans photo, quatre au plus dans son panneau
  ...['Le Real Madrid visite un hôpital de la capitale', 'Un documentaire sur le Real Madrid arrive en janvier', 'Le stade du Real Madrid accueillera un concert', 'Le Real Madrid fête ses bénévoles', 'La boutique du Real Madrid déménage'].map((t, i) => it('r' + (i + 1), t, 'L’Équipe', 4.2 + i, { img: '' })),
  // un même sujet, un seul média : rien à regrouper
  it('d1', 'Nantes inaugure sa nouvelle pelouse hybride', 'L’Équipe', 7), it('d2', 'Nantes inaugure enfin sa nouvelle pelouse hybride', 'L’Équipe', 7.5),
  ...['Les Chiefs attendent Buffalo dimanche', 'Un trophée géant exposé à Lens', 'Le vélodrome de Roubaix rénové', 'Une statue pour Tony Parker', 'Le ski alpin lance son application', 'Un livre raconte les Jeux de Grenoble', 'La voile française reçue au Sénat'].map((t, i) => it('g' + (i + 1), t, 'L’Équipe', 1.1 + i / 10, { sport: '' }))];
const start = async (page, { fav = FAVS, items = ITEMS, casse = '', ...x } = {}) => { await page.route(u => /[?&]url=|\/news(\?|$)|\.rss|\/feed|\/rss/.test(u.href), r => r.abort()); if (casse) await page.route(u => u.href.includes(casse), r => r.abort());
  await boot(page, { store: { onboarded: true, spo0: 1, fav, ...x }, ls: { 'sifflet.news': { at: T0 - 600e3, src: {}, items } } }); await page.locator('#nav [data-v="news"]').click(); await expect(page.locator(`${V} .na`)).toBeVisible();
  await page.waitForFunction(() => !document.getAnimations().some(a => a.animationName === 'viewin' && a.playState === 'running')); }; // la page glisse de 6 px en s'ouvrant : une mesure prise pendant ce temps serait fausse
const fil = async page => { await page.locator(`${V} .tabs [data-k="rc"]`).click(); await expect(page.locator(`${V} .nafi`)).toBeVisible(); };
const chip = (page, k) => page.locator(`${V} .edc .ptlk [data-k="${k}"]`), pane = page => page.locator(`${V} .edpn.on`);
const seen = (page, sel) => page.locator(`${V} ${sel}`).evaluateAll(l => l.map(e => e.dataset.id));
const box = (page, sel) => page.locator(`${V} ${sel}`).first().evaluate(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), b: Math.round(r.bottom + scrollY) }; });

test('le tour de tes clubs : un seul panneau, un logo par club avec son nombre d’actus', async ({ page }) => {
  await start(page);
  expect(await page.locator(`${V} .edc .ptlk button`).evaluateAll(l => l.map(b => [b.querySelector(':scope > span:not(.lg):not(.cgl)').textContent, b.querySelector('small').textContent, b.getAttribute('aria-pressed')].join(' ')))).toEqual(['Liverpool 6 true', 'Knicks 3 false', 'Real Madrid 5 false']);
  await expect(chip(page, 'liv')).toHaveAttribute('aria-label', 'Liverpool, 6 actus en 24 h, non lues');
  await expect(page.locator(`${V} .edpn`)).toHaveCount(3); await expect(page.locator(`${V} .edpn:visible`)).toHaveCount(1);
  // le titre qui nomme le club passe devant une actu plus récente qui le cite seulement dans son résumé
  expect(await seen(page, '.edpn.on [data-act="read"]')).toEqual(['l2', 'l3']);
  await expect(pane(page).locator('.pfa.im img')).toHaveCount(1); await expect(pane(page).locator('.pfa.th')).toHaveCount(1);
});

test('changer de club : la page ne bouge pas, le focus et le choix restent, « Tout voir » suit', async ({ page }) => {
  await start(page); const sec = page.locator(`${V} .edc`); await sec.scrollIntoViewIfNeeded();
  const m = () => page.evaluate(() => [...document.querySelectorAll('#v-news .edc, #v-news .nae')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; })), a = await m();
  await chip(page, 'liv').focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
  await expect(chip(page, 'nyk')).toHaveAttribute('aria-pressed', 'true'); await expect(chip(page, 'nyk')).toBeFocused(); await expect(pane(page)).toHaveAttribute('data-k', 'nyk'); expect(await m()).toEqual(a);
  // un panneau caché ne se lit pas et ne s'atteint pas au clavier
  expect(await page.locator(`${V} .edpn:not(.on) button`).evaluateAll(l => l.filter(b => { b.focus(); return document.activeElement === b; }).length)).toBe(0);
  await chip(page, 'rma').click(); expect(await m()).toEqual(a);
  await page.locator(`${V} .tabs [data-k="mc"]`).click(); await page.locator(`${V} .tabs [data-k="ed"]`).click(); await expect(pane(page)).toHaveAttribute('data-k', 'rma');
  await sec.locator('.nalk').click(); await expect(page.locator('#page')).toHaveClass(/\bon\b/); await expect(page.locator('#page')).toContainText('Real Madrid');
  await expect(page.locator('#page .tabs .on, #page [role="tab"][aria-selected="true"]').first()).toContainText('Actus');
});

test('le point d’un club s’éteint quand ses actus sont lues', async ({ page }) => {
  await start(page); await expect(page.locator(`${V} .edc .ud`)).toHaveCount(3);
  await chip(page, 'nyk').click(); await pane(page).locator('[data-id="n1"]').click(); await expect(page.locator('#reader')).toBeVisible(); await page.evaluate(() => history.back());
  await expect(page.locator(`${V} .edc .ud`)).toHaveCount(2); await expect(chip(page, 'nyk')).toHaveAttribute('aria-label', 'New York Knicks, 3 actus en 24 h');
});

test('un panneau court se complète : quatre titres sans photo, le prochain match ; une photo qui manque s’efface sans laisser de cadre', async ({ page }) => {
  await start(page, { casse: '/n1.jpg' });
  await chip(page, 'rma').click(); expect(await seen(page, '.edpn.on [data-act="read"]')).toEqual(['r1', 'r2', 'r3', 'r4']); await expect(pane(page).locator('.pfa :is(img,.nai)')).toHaveCount(0);
  await chip(page, 'nyk').click(); await page.evaluate(() => document.querySelectorAll('#v-news img').forEach(i => { i.loading = 'eager'; }));
  const c = pane(page).locator('[data-id="n1"]'); await expect(c.locator('img')).toHaveCount(0); await expect(c).toContainText('Les Knicks dévoilent un maillot rétro'); expect(await c.evaluate(e => e.getBoundingClientRect().height)).toBeLessThan(120);
  // le calendrier des Knicks vient de Pour toi
  await page.evaluate(async () => { await loadNext('nyk'); renderNews(); }); await expect(pane(page).locator('.ptnx')).toContainText('Wizards');
});

test('un seul club suivi : son nom en titre ; aucun club : pas de tour', async ({ page }) => {
  await start(page, { fav: ['C:rma', 'L:ll'] });
  await expect(page.locator(`${V} .edc .ptlk`)).toHaveCount(0); await expect(page.locator(`${V} .edc h2`)).toHaveText('Real Madrid'); await expect(page.locator(`${V} .edc .nah p`)).toHaveText('5 actus en 24 h');
  await page.evaluate(() => { S.clubs = []; renderNews(); }); await expect(page.locator(`${V} .edc`)).toHaveCount(0); await expect(page.locator(`${V} .nat`)).toBeVisible();
});

test('la jauge ne compte que ce que la page montre : on peut finir l’édition', async ({ page }) => {
  await start(page); const n = new Set(await seen(page, '.na [data-act="read"]')).size, lu = page.locator(`${V} .nam i`), dit = page.locator(`${V} .nam span`), fin = page.locator(`${V} .nae b`);
  await expect(lu).toHaveAttribute('aria-label', `Lu 0 sur ${n}`); await expect(dit).toHaveText(`${n} à lire`); await expect(fin).toHaveText('La prochaine édition arrive à 5 h.');
  await page.evaluate(() => { document.querySelectorAll('#v-news .na [data-act="read"]').forEach(b => { S.read[b.dataset.id] = now(); }); renderNews(); });
  await expect(lu).toHaveAttribute('aria-label', `Lu ${n} sur ${n}`); await expect(dit).toHaveText('Tout lu'); await expect(fin).toHaveText('Tu as tout lu. La prochaine édition arrive à 5 h.');
  await page.locator(`${V} .nae .nalk`).click(); await expect(page.locator(`${V} .tabs [data-k="rc"]`)).toHaveClass(/on/); await expect(page.locator(`${V} .nafs h2`).first()).toBeInViewport();
});

test('les titres : ni vidéo ni programme télé, sans photo ; un score ne se coupe pas en deux ; Le fil garde tout', async ({ page }) => {
  const plus = [it('v1', 'Nets vs. Kings: Game Highlights', 'ESPN', .2, { link: 'https://www.espn.com/video/clip/_/id/1/x', sport: '' }), it('v2', 'Portland face à Denver : à quelle heure et sur quelle chaîne ?', 'L’Équipe', .3, { sport: '' }), it('v3', 'Le Havre domine Brest 129-105 en amical', 'L’Équipe', .4, { sport: '' })];
  await start(page, { items: [...plus, ...ITEMS] }); const t = await seen(page, '.nat [data-act="read"]');
  expect(t).toHaveLength(5); expect(t).not.toContain('v1'); expect(t).not.toContain('v2'); await expect(page.locator(`${V} .nat img`)).toHaveCount(0);
  await fil(page); const all = await seen(page, '[data-act="read"]'); expect(all).toContain('v1'); expect(all).toContain('v2');
  await expect(page.locator(`${V} [data-id="v3"] .bd b`)).toHaveText('Le Havre domine Brest 129\u2011105 en amical');
});

test('un carrousel s’ouvre en liste sur place, garde le focus et revient à la même carte', async ({ page }) => {
  const mc = ['Lens vise un ailier', 'Nantes cible un gardien', 'Metz suit un milieu', 'Brest recrute un latéral'].map((t, i) => it('c' + i, 'Mercato : ' + t, 'Foot Mercato', 3 + i / 10, { sport: '' }));
  await start(page, { items: [...mc, ...ITEMS], casse: '/c1.jpg' }); const s = page.locator(`${V} .na-mc`); await s.scrollIntoViewIfNeeded(); await expect(s.locator('.nac')).toHaveCount(4);
  // une photo qui manque : le nom du média à sa place
  await page.evaluate(() => document.querySelectorAll('#v-news .na-mc img').forEach(i => { i.loading = 'eager'; })); const c = s.locator('[data-id="c1"] .nai'); await expect(c).toHaveClass(/noim/); expect(await c.evaluate(e => getComputedStyle(e, '::before').content)).toBe('"Foot Mercato"');
  await s.locator('.crla').last().click(); await expect(s.locator('.crln')).toHaveText('2 sur 4');
  const b = s.locator('.ptmr'); await b.focus(); await page.keyboard.press('Enter'); await expect(b).toHaveText('Réduire'); await expect(b).toBeFocused();
  await expect(s.locator('.nac')).toHaveCount(0); await expect(s.locator('.pfa em')).toHaveCount(4);
  await b.click(); await expect(s.locator('.nac')).toHaveCount(4); await expect(s.locator('.crln')).toHaveText('2 sur 4');
});

test('Mercato : au-delà de six sujets, un bouton dit combien il en reste, chez tes clubs comme ailleurs', async ({ page }) => {
  // des titres sans mots communs : sinon ils ne feraient qu'un seul sujet
  const A = ['Lens vise un ailier norvégien', 'Metz piste Traoré', 'Nantes fonce sur Delcourt', 'Angers interesse Bergström', 'Auxerre veut Okafor', 'Lorient reve de Santini', 'Toulouse plans hivernaux', 'Nice postule pour Vermeulen'], B = ['Liverpool vise Lindqvist', 'Anfield piste Moretti', 'Liverpool fonce sur Kowalski', 'Anfield veut Dupraz', 'Liverpool reve de Yilmaz', 'Anfield postule pour Ferreira', 'Liverpool interesse Hansen'];
  const m = [...A.map((t, i) => it('x' + i, 'Mercato : ' + t, 'Foot Mercato', 3 + i / 10, { sport: '' })), ...B.map((t, i) => it('y' + i, 'Mercato : ' + t, 'Foot Mercato', 5 + i / 10))];
  await start(page, { items: m }); await page.locator(`${V} .tabs [data-k="mc"]`).click();
  const cl = page.locator(`${V} .nam1`).first(), ail = page.locator(`${V} .nan`); await expect(ail.locator('.pfl0')).toHaveText('8pistes');
  await expect(cl.locator('.pfa')).toHaveCount(5); await expect(ail.locator('.pfa')).toHaveCount(5); await expect(cl.locator('.pfto')).toHaveText('Voir les 2 autres'); await expect(ail.locator('.pfto')).toHaveText('Voir les 3 autres');
  await ail.locator('.pfto').click(); await expect(ail.locator('.pfa')).toHaveCount(8); await expect(ail.locator('.pfto')).toHaveText('Réduire'); await expect(cl.locator('.pfa')).toHaveCount(5);
  await cl.locator('.pfto').click(); expect(new Set(await seen(page, '.na [data-act="read"]')).size).toBe(15);
});

test('Le fil : un sujet repris par plusieurs médias tient en une entrée, dépliée sur place', async ({ page }) => {
  await start(page); await fil(page); const g = page.locator(`${V} .nsj`).first(), b = g.locator('.nsjb');
  await expect(page.locator(`${V} .nsj`)).toHaveCount(2); await expect(g.locator('.nfr')).toHaveAttribute('data-id', 's1');
  await expect(b.locator('b')).toHaveText('2 autres actus sur ce sujet'); await expect(b.locator('small')).toHaveText('RMC Sport, Foot Mercato'); await expect(b).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator(`${V} .nsj`).nth(1).locator('.nsjb')).toHaveText(/1 autre actu sur ce sujet\s*Basket Session/);
  // deux actus du même média ne se regroupent pas
  for (const id of ['d1', 'd2']) await expect(page.locator(`${V} .nfr[data-id="${id}"]`)).toHaveCount(1);
  const y = await b.evaluate(e => Math.round(e.getBoundingClientRect().top)); await b.focus(); await page.keyboard.press('Enter');
  await expect(b).toHaveAttribute('aria-expanded', 'true'); await expect(b).toBeFocused(); expect(await b.evaluate(e => Math.round(e.getBoundingClientRect().top))).toBe(y);
  expect(await seen(page, '.nsj.on .nsjl [data-act="read"]')).toEqual(['s2', 's3']);
  await page.locator(`${V} .nsj`).nth(1).locator('.nsjb').click(); const all = await seen(page, '[data-act="read"]'); expect(all.length).toBe(ITEMS.length); expect(new Set(all).size).toBe(ITEMS.length); // rien de perdu, rien en double
  await g.locator('.nsjl button').first().click(); await expect(page.locator('#reader h1')).toHaveText(ITEMS[1].title); await page.evaluate(() => history.back());
  await expect(g.locator('.nsjl button').first()).toHaveClass(/read/); await b.click(); await expect(g.locator('.nsjl')).toHaveCount(0);
});

test('Le fil : le média s’écrit une seule fois par actu', async ({ page }) => {
  await start(page); await fil(page);
  expect(await page.locator(`${V} .nfr`).evaluateAll(l => l.filter(e => { const s = e.innerText.match(/L’Équipe|RMC Sport|Foot Mercato|Basket USA|Basket Session/g) || []; return s.length !== 1; }).map(e => e.innerText))).toEqual([]);
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : rien ne déborde, aucun nom coupé, 44 px au moins à toucher`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 }); await start(page, { theme });
  const bad = () => page.evaluate(() => ({ over: document.scrollingElement.scrollWidth - innerWidth, coupe: [...document.querySelectorAll('#v-news .ptlk span, #v-news .pfl0 b, #v-news .nsjb b, #v-news .nsjb small')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent),
    petit: [...document.querySelectorAll('#v-news .edc button, #v-news .nalk, #v-news .crlb button, #v-news .nafi button, #v-news .nsj button')].filter(b => { const p = parseFloat(getComputedStyle(b, '::after').top) || 0, h = b.getBoundingClientRect().height; return h - 2 * Math.min(p, 0) < 43.5; }).map(b => b.className + b.textContent.slice(0, 30)) }));
  const ok = { over: 0, coupe: [], petit: [] }; for (const k of ['liv', 'nyk', 'rma']) { await chip(page, k).click(); expect(await bad(), k).toEqual(ok); }
  await fil(page); await page.locator(`${V} .nsjb`).first().click(); expect(await bad(), 'Le fil').toEqual(ok);
});

test.describe('iPad', () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  test('la une et les titres, puis Ça brûle et tes clubs, finissent ensemble ; en portrait, l’ordre de l’iPhone', async ({ page }) => {
    await start(page); const u = await box(page, '.nau .pfhe'), t = await box(page, '.nat'), h = await box(page, '.na-hot'), c = await box(page, '.edc');
    expect(t.x).toBeGreaterThanOrEqual(u.x + u.w); expect(Math.abs(t.y - u.y)).toBeLessThanOrEqual(4); expect(Math.abs((await box(page, '.nau')).b - t.b)).toBeLessThanOrEqual(1); await expect(page.locator(`${V} .nat .pfa`)).toHaveCount(6);
    expect(c.x).toBeGreaterThanOrEqual(h.x + h.w); expect([h.y, h.b]).toEqual([c.y, c.b]);
    const ordre = () => page.locator(`${V} .na section h2`).evaluateAll(l => l.map(h => h.textContent).slice(0, 3)); expect(await ordre()).toEqual(['Les titres', 'Ça brûle', 'Tes clubs']);
    await page.setViewportSize({ width: 820, height: 1180 }); await expect.poll(ordre).toEqual(['Les titres', 'Ça brûle', 'Tes clubs']); await expect(page.locator(`${V} .nat .pfa`)).toHaveCount(5);
    expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBe(0);
  });

  test('sans club suivi, Ça brûle prend toute la largeur', async ({ page }) => {
    await start(page, { fav: ['L:nba'] }); const h = await box(page, '.na-hot'), n = await box(page, '.nam'); expect(Math.abs(h.w - n.w)).toBeLessThanOrEqual(24); await expect(page.locator(`${V} .edc`)).toHaveCount(0);
  });
});
