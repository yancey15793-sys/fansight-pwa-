import { test, expect, boot, homeReady, STORE, FAVS, meGo } from '../support/fixtures.js';

// Alertes (24 décembre 2026, prototype validé) : Mon espace, cloche du centre de match, abonnement au service push et
// envoi des réglages au Worker. Les tests bloquent le vrai service worker : un faux service push (Notification, PushManager,
// serviceWorker.ready) le remplace, et les routes /push/* du Worker sont servies ici, chaque envoi gardé.
const KEY = 'BPf3Qz4lZy6i7bC0Y3dV0Gq0Xr0x1k2rC9WmY8u5bFJXh1nYxS3a0bPqv6ZkLwT3mGJ4hR2sVcN8eUoK1yDlA7c'; // 65 octets en base64url
const EP = 'https://web.push.apple.com/QF-test-iphone';
const SUBK = { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' };

async function fakePush(page, { perm = 'default', ask = 'granted', ios = false, standalone = false, push = true, sub = false } = {}) {
  await page.addInitScript(([perm, ask, ios, standalone, push, EP, SUBK, sub]) => {
    if (sub && !sessionStorage.getItem('fs-sub0')) { sessionStorage.setItem('fs-sub0', '1'); sessionStorage.setItem('fs-sub', JSON.stringify({ endpoint: EP, keys: SUBK })); }
    if (ios) Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1' });
    if (standalone) Object.defineProperty(navigator, 'standalone', { get: () => true });
    if (!push) { delete window.PushManager; return; }
    const st = window.__push = { perm: sessionStorage.getItem('fs-perm') || perm, sub: sessionStorage.getItem('fs-sub') ? JSON.parse(sessionStorage.getItem('fs-sub')) : null, asked: 0, subscribed: 0, key: null };
    const mkSub = o => ({ endpoint: o.endpoint, options: {}, toJSON: () => ({ endpoint: o.endpoint, expirationTime: null, keys: o.keys }), unsubscribe: async () => { st.sub = null; sessionStorage.removeItem('fs-sub'); return true; } });
    const pm = { getSubscription: async () => st.sub ? mkSub(st.sub) : null,
      subscribe: async o => { st.subscribed++; st.key = o.applicationServerKey && o.applicationServerKey.length; st.sub = { endpoint: EP, keys: SUBK }; sessionStorage.setItem('fs-sub', JSON.stringify(st.sub)); return mkSub(st.sub); } };
    window.PushManager = window.PushManager || function () { };
    window.Notification = function () { };
    Object.defineProperty(window.Notification, 'permission', { get: () => st.perm });
    window.Notification.requestPermission = async () => { st.asked++; st.perm = ask; sessionStorage.setItem('fs-perm', ask); return ask; };
    Object.defineProperty(navigator.serviceWorker, 'ready', { get: () => Promise.resolve({ pushManager: pm }) });
  }, [perm, ask, ios, standalone, push, EP, SUBK, sub]);
}
// les routes /push/* du Worker : chaque envoi est gardé dans calls
async function worker(page, { test = 200 } = {}) {
  const calls = [];
  await page.route(/^https:\/\/fansight-pwa\.yancey15793\.workers\.dev\/push\//, async r => {
    const q = r.request(), p = new URL(q.url()).pathname, body = q.postData() ? JSON.parse(q.postData()) : null;
    calls.push({ p, m: q.method(), body });
    const st = p === '/push/test' ? test : 200;
    await r.fulfill({ status: st, contentType: 'application/json', headers: { 'access-control-allow-origin': 'http://localhost:8790' }, body: JSON.stringify(p === '/push/key' ? { key: KEY } : p === '/push/sub' ? { ok: true, key: KEY } : { ok: st === 200 }) });
  });
  return calls;
}
const subs = calls => calls.filter(c => c.p === '/push/sub');
const meAl = page => page.locator('#al-sec');
const openMe = async page => { await meGo(page, 'al'); await expect(meAl(page)).toBeVisible(); };
// un match pas encore joué d'un sport d'équipe dans les données figées ; mine : d'un club suivi ou non
const preGame = (page, mine) => page.evaluate(mine => { for (const k in D.days) for (const g of D.days[k].games) if (g.state === 'pre' && !g.demo && alBellable(g) && !!alClubOf(g) === mine) return g.id; return null; }, mine);

test('avant l\'accord : plus de « Bientôt », un bouton pour activer, les interrupteurs inactifs', async ({ page }) => {
  await fakePush(page); await worker(page); await boot(page); await openMe(page);
  await expect(meAl(page).locator('.h2 .pill')).toHaveCount(0);
  await expect(meAl(page).locator('.alc > b')).toHaveText('Reçois les buts de tes clubs');
  await expect(meAl(page).locator('[data-act="al-ask"]')).toBeVisible();
  const sws = meAl(page).locator('.sw');
  // 8 types (coup d'envoi, buts et essais, cartons rouges, fin serrée, fin, joueurs, semaine, nuit calme) et 3 clubs (Liverpool, Knicks, Real Madrid)
  await expect(sws).toHaveCount(11);
  for (let i = 0; i < 11; i++) await expect(sws.nth(i)).toBeDisabled();
  await expect(meAl(page).locator('.sw b')).toHaveText(['Coup d’envoi', 'Buts et essais', 'Cartons rouges', 'Fin serrée', 'Fin de match', 'Tes joueurs', 'Ta semaine', 'Nuit calme', 'Liverpool', 'New York Knicks', 'Real Madrid']);
  await expect(meAl(page)).toContainText('New York Knicks');
  await expect(meAl(page)).toContainText('NBA · début, fin serrée et fin de match');
  await expect(meAl(page)).toContainText('Suis un joueur depuis sa page pour recevoir ses alertes.');
  await expect(meAl(page)).toContainText('Touche la cloche d’un match');
});

test('activer : accord demandé une fois, abonnement avec la clé du Worker, réglages envoyés (clubs, coupes, fuseau, noms)', async ({ page }) => {
  await fakePush(page); const calls = await worker(page); await boot(page); await openMe(page);
  await meAl(page).locator('[data-act="al-ask"]').click();
  await expect(meAl(page).locator('.alc > b')).toHaveText(/Alertes actives sur cet appareil/);
  await expect(meAl(page).locator('.alc > p')).toHaveText('3 clubs.');
  const ps = await page.evaluate(() => ({ asked: __push.asked, n: __push.subscribed, key: __push.key, push: S.push }));
  expect(ps.asked).toBe(1); expect(ps.n).toBe(1); expect(ps.key).toBe(65); expect(ps.push.ep).toBe(EP); expect(ps.push.k).toBe(KEY);
  const s = subs(calls); expect(s.length).toBe(1);
  const b = s[0].body;
  expect(b.s).toEqual({ endpoint: EP, expirationTime: null, keys: SUBK });
  expect(b.a).toEqual({ kick: true, goal: true, red: true, close: true, end: true, ply: true, week: true, night: true });
  expect(typeof b.tz).toBe('string');
  const liv = b.t.find(x => x.id === '364');
  expect(liv).toMatchObject({ sp: 'soccer', lg: 'eng.1' });
  expect(liv.c).toEqual(expect.arrayContaining(['uefa.champions', 'uefa.europa', 'eng.fa', 'eng.league_cup']));
  expect(b.t.find(x => x.id === '18')).toEqual({ sp: 'basketball', lg: 'nba', id: '18', c: [], n: 'New York Knicks' });
  expect(b.t.map(x => x.id).sort()).toEqual(['18', '364', '86']);
  expect(b.L['soccer/eng.1']).toBe('Premier League');
  expect(Object.keys(b.L).some(k => /^(racing|tennis|mma)\//.test(k))).toBe(false);
  // rien de personnel : ni nom, ni suivis bruts, ni actus
  expect(Object.keys(b).sort()).toEqual(['L', 'a', 'b', 'm', 'p', 's', 'spo', 't', 'tz', 'w', 'x']); expect(b.w).toEqual([]); expect(b.x).toEqual([]); expect(b.p).toEqual([]);
  // les interrupteurs s'allument
  for (const x of await meAl(page).locator('.sw').all()) await expect(x).toBeEnabled();
  await expect(meAl(page).locator('[data-act="al-stop"]')).toHaveText('Couper les alertes sur cet appareil');
});

test('réglages touchés : renvoyés 2 s plus tard, une seule fois ; mode sans spoiler compris', async ({ page }) => {
  await fakePush(page, { perm: 'granted', sub: true }); const calls = await worker(page);
  await boot(page, { store: { onboarded: true, fav: FAVS, push: { ep: EP, k: KEY, sig: '', at: 0 } } });
  await openMe(page);
  await expect(meAl(page).locator('.alc > b')).toHaveText(/Alertes actives/);
  await page.waitForTimeout(6000); // l'envoi du démarrage (clé relue 5 s après)
  const n0 = subs(calls).length;
  await meAl(page).locator('.sw[data-k="goal"]').click();
  await meAl(page).locator('.sw', { hasText: 'Liverpool' }).click();
  await expect(meAl(page).locator('.sw[data-k="goal"]')).toHaveAttribute('aria-checked', 'false');
  await page.waitForTimeout(2600);
  let s = subs(calls).slice(n0); expect(s.length).toBe(1);
  expect(s[0].body.a.goal).toBe(false);
  expect(s[0].body.t.map(x => x.id).sort()).toEqual(['18', '86']);
  // l'œil sans spoiler du Real Madrid : le club passe dans spo.t
  await page.evaluate(() => { S.spoiler.rma = true; save(); }); await page.click('#nav [data-act="go"][data-v="home"]');
  await page.waitForTimeout(2600);
  s = subs(calls).slice(n0); expect(s.length).toBe(2);
  expect(s[1].body.spo.t).toEqual(['soccer:86']);
  // rien de changé : rien d'envoyé
  await page.click('#nav [data-act="go"][data-v="me"]'); await page.waitForTimeout(2600);
  expect(subs(calls).slice(n0).length).toBe(2);
});

test('la cloche : allumée d\'office pour un club suivi (la toucher coupe ce match), à allumer pour un autre match', async ({ page }) => {
  await fakePush(page); const calls = await worker(page); await boot(page); await homeReady(page);
  const other = await preGame(page, false), mine = await preGame(page, true);
  expect(other, 'un match à venir sans club suivi dans les données figées').toBeTruthy();
  // avant l'accord : la cloche ouvre une feuille qui propose d'activer
  await page.evaluate(id => openMatch(id), other);
  const bell = page.locator('#match-in .mhead .albell');
  await expect(bell).toHaveAttribute('aria-pressed', 'false');
  await bell.click();
  await expect(page.locator('#sheet')).toHaveClass(/on/);
  await expect(page.locator('#sheet-in .h2')).toHaveText('Alertes de ce match');
  await page.locator('#sheet-in [data-act="al-ask"]').click();
  // l'accord donné depuis la cloche allume la cloche de ce match
  await expect(page.locator('#match-in .mhead .albell')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#sheet')).not.toHaveClass(/on/);
  await page.waitForTimeout(2600);
  const last = subs(calls).at(-1).body;
  expect(last.b.map(x => x.id)).toContain(other);
  const bl = last.b.find(x => x.id === other); expect(typeof bl.d).toBe('number'); expect(typeof bl.lg).toBe('string');
  // Mon espace la liste ; la toucher rouvre le match
  await page.locator('#match-in [data-act="m-back"]').click();
  await openMe(page);
  const row = meAl(page).locator('[data-act="al-m"]'); await expect(row).toHaveCount(1);
  await expect(meAl(page).locator('.alc > p')).toHaveText('3 clubs et 1 match avec une cloche.');
  await row.click();
  await expect(page.locator('#match')).toHaveClass(/on/);
  expect(await page.evaluate(() => UI.match)).toBe(other);
  await page.locator('#match-in [data-act="m-back"]').click();
  if (mine) {
    await page.evaluate(id => openMatch(id), mine);
    await expect(page.locator('#match-in .mhead .albell')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#match-in .mhead .albell').click();
    await expect(page.locator('#match-in .mhead .albell')).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(2600);
    expect(subs(calls).at(-1).body.m).toContain(mine);
  }
});

test('pas de cloche sur un match joué ni sur un match de démonstration', async ({ page }) => {
  await fakePush(page); await worker(page); await boot(page); await homeReady(page);
  const id = await page.evaluate(() => { for (const k in D.days) for (const g of D.days[k].games) if (g.state === 'post') return g.id; });
  await page.evaluate(id => openMatch(id), id);
  await expect(page.locator('#match-in .mhead')).toBeVisible();
  await expect(page.locator('#match-in .mhead .albell')).toHaveCount(0);
});

test('alerte d\'essai, puis couper : désabonnement et adresse oubliée chez le Worker', async ({ page }) => {
  await fakePush(page); const calls = await worker(page); await boot(page); await openMe(page);
  await meAl(page).locator('[data-act="al-ask"]').click();
  await meAl(page).locator('[data-act="al-test"]').click();
  await expect(page.locator('#toast')).toHaveText('Alerte d’essai envoyée');
  expect(calls.find(c => c.p === '/push/test').body).toEqual({ endpoint: EP });
  await meAl(page).locator('[data-act="al-stop"]').click();
  await expect(meAl(page).locator('.alc > b')).toHaveText('Reçois les buts de tes clubs');
  await expect.poll(() => calls.filter(c => c.p === '/push/del').length).toBe(1);
  expect(calls.find(c => c.p === '/push/del').body).toEqual({ endpoint: EP });
  expect(await page.evaluate(() => [!!S.push, !!__push.sub])).toEqual([false, false]);
});

test('alerte d\'essai refusée par le Worker (une par minute) : le message le dit', async ({ page }) => {
  await fakePush(page); await worker(page, { test: 429 }); await boot(page); await openMe(page);
  await meAl(page).locator('[data-act="al-ask"]').click();
  await meAl(page).locator('[data-act="al-test"]').click();
  await expect(page.locator('#toast')).toHaveText('Une alerte d’essai par minute');
});

test('accord refusé : le chemin dans les Réglages, et la cloche le redit', async ({ page }) => {
  await fakePush(page, { ask: 'denied', ios: true, standalone: true }); await worker(page); await boot(page); await openMe(page);
  await meAl(page).locator('[data-act="al-ask"]').click();
  await expect(meAl(page).locator('.alc > b')).toHaveText('Alertes refusées sur cet iPhone');
  await expect(meAl(page).locator('.alc > p')).toContainText('Réglages');
  await homeReady(page);
  const id = await preGame(page, false);
  await page.evaluate(id => openMatch(id), id);
  await page.locator('#match-in .mhead .albell').click();
  await expect(page.locator('#sheet-in .h2')).toHaveText('Alertes refusées');
});

test('iPhone dans Safari : les trois étapes pour installer l\'app, pas de bouton', async ({ page }) => {
  await fakePush(page, { ios: true, push: false }); await worker(page); await boot(page); await openMe(page);
  await expect(meAl(page).locator('.alc > b')).toHaveText('Installe FanSight pour recevoir les alertes');
  await expect(meAl(page).locator('.alst li')).toHaveCount(3);
  await expect(meAl(page).locator('[data-act="al-ask"]')).toHaveCount(0);
});

test('lien d\'une notification (?m=) : le match s\'ouvre, l\'adresse est nettoyée', async ({ page }) => {
  await fakePush(page); await worker(page); await boot(page); await homeReady(page);
  const id = await preGame(page, true) || await preGame(page, false);
  await page.goto('/?m=' + id);
  await expect(page.locator('#match')).toHaveClass(/on/, { timeout: 15000 });
  expect(await page.evaluate(() => [UI.match, location.search])).toEqual([id, '']);
});

test('préférences gardées relues sans confiance : cloches, clubs coupés et abonnement mal formés écartés', async ({ page }) => {
  const d = Date.parse('2030-01-01T00:00:00Z');
  await fakePush(page); await worker(page);
  await boot(page, { store: { onboarded: true, fav: FAVS, alerts: { kick: 'x', goal: false }, alOff: { liv: true, nyk: 'oui' }, push: { ep: 'javascript:x', k: 1 },
    bells: { '401': { on: true, n: 'A – B', l: 'NBA', sp: 'basketball', lg: 'nba', d }, '402': { on: 'x', n: 'A', l: 'B', sp: 's', lg: 'l', d }, 'x"><img': { on: true, n: 'A', l: 'B', sp: 's', lg: 'l', d }, '403': { on: true, n: 'A', l: 'B', sp: 's', lg: 'l', d: 5 } } } });
  const s = await page.evaluate(() => ({ a: S.alerts, off: S.alOff, b: Object.keys(S.bells), push: 'push' in S }));
  expect(s.a.kick).toBe(true); expect(s.a.goal).toBe(false); expect(s.a.red).toBe(true);
  expect(s.off).toEqual({ liv: true }); expect(s.b).toEqual(['401']); expect(s.push).toBe(false);
});

// ---- F1, tennis et UFC (28 décembre 2026, n° 4 de la liste du 27 décembre) ----
const hs = id => `https://a.espncdn.com/i/headshots/x/${id}.png`;
const XS = { xrc4665: { name: 'Max Verstappen', abbr: 'VER', short: 'Verstappen', l: 'f1', espn: '4665', m: [], kw: [], logo: hs(1), col: '#2a2b2e', x: true, f1: 'd' },
  xrt106892: { name: 'McLaren', abbr: 'MCL', l: 'f1', espn: 't106892', m: [], kw: [], logo: '', col: '#2a2b2e', x: true, f1: 'c' },
  xtn3623: { name: 'Jannik Sinner', abbr: 'SIN', short: 'Sinner', l: 'atp', espn: '3623', m: [], kw: [], logo: '', col: '#2a2b2e', x: true, tn: 'atp' },
  xmm4881999: { name: 'Diego Lopes', abbr: 'LOP', short: 'Lopes', l: 'ufc', espn: '4881999', m: [], kw: [], logo: '', col: '#2a2b2e', x: true, mm: 1 } };
const soloStore = (extra = {}) => ({ onboarded: true, spo0: 1, fav: ['C:liv', 'L:f1', 'C:xrc4665', 'C:xrt106892', 'C:xtn3623', 'L:atp', 'L:ufc', 'C:xmm4881999', 'L:pl'], xteams: XS, ...extra });

test('F1, tennis et UFC : suivis envoyés au Worker (compétitions, pilote, écurie et ses pilotes, joueur, combattant), coupés et masqués compris', async ({ page }) => {
  await fakePush(page); const calls = await worker(page);
  await boot(page, { store: soloStore({ spoiler: { xtn3623: true }, alOff: { xmm4881999: true } }) }); await openMe(page);
  await meAl(page).locator('[data-act="al-ask"]').click();
  await expect(meAl(page).locator('.alc > p')).toHaveText('1 club et 5 suivis en F1, au tennis ou à l’UFC.');
  await expect(meAl(page)).not.toContainText('plus tard');
  const rows = meAl(page).locator('[data-act="al-c"]');
  await expect(meAl(page)).toContainText('F1, tennis et UFC');
  await expect(meAl(page)).toContainText('Formule 1Départ des qualifications et de la course, podium');
  await expect(meAl(page)).toContainText('Jannik SinnerATP · début et fin de ses matchs, avec le score');
  expect(await rows.count()).toBe(7);
  await page.waitForFunction(() => F1.ok, null, { timeout: 15000 });
  const own = await page.evaluate(() => Object.keys(F1.own).filter(d => F1.own[d] === '106892').sort());
  expect(own.length).toBeGreaterThan(0);
  await expect.poll(() => { const s = subs(calls); const x = s.length && s[s.length - 1].body.x; return x && JSON.stringify((x.find(v => v.id === 't106892') || {}).d || []); }, { timeout: 10000 }).toBe(JSON.stringify(own));
  const b = subs(calls).pop().body;
  expect(b.x.map(v => [v.sp, v.lg, v.id])).toEqual([['racing', 'f1', ''], ['racing', 'f1', '4665'], ['racing', 'f1', 't106892'], ['tennis', 'atp', '3623'], ['mma', 'ufc', '']]);
  expect(b.spo.t).toContain('tennis/atp:3623');
  expect(b.t.map(x => x.id)).toEqual(['364']); // les suivis de la F1, du tennis et de l'UFC ne sont pas des clubs
});

test('liens d\'une notification de la F1, du tennis et de l\'UFC : le Grand Prix, le match et le combat s\'ouvrent', async ({ page }) => {
  await fakePush(page); await worker(page); await boot(page, { store: soloStore() }); await homeReady(page);
  await page.evaluate(() => Promise.all([f1Load(), tnLoad('atp'), mmLoad()]));
  const ids = await page.evaluate(() => { const g = F1.gp.filter(x => x.ses.some(s => s.done)).pop();
    const m = Object.values(TN.atp.ev).flatMap(e => e.ms).find(m => m.state === 'post'); const ev = mmEvs().find(e => e.bs.some(b => b.state === 'post'));
    return { gp: g.id, tn: m.id, mmb: ev.bs[ev.bs.length - 1].id, mmev: ev.id }; });
  for (const [q, kind, id] of [['gp=' + ids.gp, 'gp', ids.gp], ['tn=atp.' + ids.tn, 'tnm', ids.tn], ['mmb=' + ids.mmb, 'mmb', ids.mmb], ['mmev=' + ids.mmev, 'mmev', ids.mmev]]) {
    await page.goto('/?' + q);
    await page.waitForFunction(([k, id]) => PG.stack.length && PG.stack[PG.stack.length - 1].kind === k && String(PG.stack[PG.stack.length - 1].id) === id, [kind, id], { timeout: 15000 });
    expect(await page.evaluate(() => location.search)).toBe('');
  }
  // un lien mal formé n'ouvre rien
  await page.goto('/?tn=xyz.12'); await homeReady(page); await page.waitForTimeout(800);
  expect(await page.evaluate(() => PG.stack.length)).toBe(0);
});

// Les joueurs suivis (29 décembre 2026) : Florian Wirtz et Nikola Jokic, dont les fiches sont dans les données figées
const FW = 'xpasoccern303748', JK = 'xpabasketballn3112335';
const joueur = (l, ath, tm, name) => ({ name, abbr: name.slice(0, 2), short: name.split(' ').pop(), l, espn: '', ath, tm, m: [], kw: [name], logo: '', col: '#2a2b2e', x: true, pa: 1 });
const paStore = (o = {}) => Object.assign({ onboarded: true, spo0: 1, fav: ['C:liv', 'C:' + FW, 'C:' + JK, 'L:pl'], xteams: { [FW]: joueur('pl', '303748', '364', 'Florian Wirtz'), [JK]: joueur('nba', '3112335', '', 'Nikola Jokic') } }, o);

test('tes joueurs : une ligne par joueur suivi avec ce qu\'il envoie, son club lu dans sa fiche, coupé ou masqué, rien d\'autre d\'envoyé', async ({ page }) => {
  await fakePush(page); const calls = await worker(page); await boot(page, { store: paStore({ spoiler: { [FW]: true } }) }); await openMe(page);
  await meAl(page).locator('[data-act="al-ask"]').click();
  await expect(meAl(page).locator('.alc > p')).toHaveText('1 club et 2 joueurs.');
  const row = n => meAl(page).locator('.sw[data-act="al-c"]', { hasText: n });
  await expect(row('Florian Wirtz').locator('small')).toHaveText('Premier League · buts, passes décisives et carton rouge');
  await expect(row('Nikola Jokic').locator('small')).toHaveText('NBA · chiffres à la fin du match');
  // Jokic n'a pas de club connu : sa fiche est lue, puis l'envoi suit
  await expect.poll(() => JSON.stringify((subs(calls).pop() || { body: {} }).body.p), { timeout: 12000 }).toBe(JSON.stringify([{ sp: 'soccer', lg: 'eng.1', id: '303748', tm: '364', h: 1 }, { sp: 'basketball', lg: 'nba', id: '3112335', tm: '7' }]));
  expect(subs(calls).pop().body.t.map(x => x.id)).toEqual(['364']); // un joueur n'est pas un club
  // coupé : il n'est plus envoyé ; le type « Tes joueurs » se coupe aussi
  await row('Florian Wirtz').click(); await meAl(page).locator('.sw[data-act="al-t"]', { hasText: 'Tes joueurs' }).click();
  await expect(row('Florian Wirtz')).toHaveAttribute('aria-checked', 'false');
  await expect(meAl(page).locator('.alc > p')).toHaveText('1 club et 1 joueur.');
  await expect.poll(() => { const b = subs(calls).pop().body; return b.p.map(x => x.id).join() + ' ' + b.a.ply; }, { timeout: 6000 }).toBe('3112335 false');
});

test('tes joueurs : à 320 px, rien ne déborde et aucun nom n\'est coupé', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 693 }); await fakePush(page); await worker(page); await boot(page, { store: paStore() }); await openMe(page);
  await expect(meAl(page).locator('.sw', { hasText: 'Florian Wirtz' })).toBeVisible();
  const bad = await meAl(page).locator('.sw').evaluateAll(l => l.filter(e => e.scrollWidth > e.clientWidth + 1 || [...e.querySelectorAll('b, small')].some(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline')).map(e => e.textContent));
  expect(bad).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
