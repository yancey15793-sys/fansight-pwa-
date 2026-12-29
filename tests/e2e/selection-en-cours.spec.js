import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Demande du 29 décembre 2026 : la page d'une sélection suit sa compétition en cours, plus la dernière Coupe du monde (module `NT`, fonctions `nt…`).
// Données d'ESPN du 29 décembre 2026, allégées : France (478), Brésil (205), Japon (627), leurs trois classements et une partie de l'effectif français.
const FX = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'selections.json'), 'utf8'));
const API = 'https://site.api.espn.com/apis/';
const txt = l => l.innerText().then(t => t.replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' | '));
const start = async (page, o = {}) => {
  const seen = []; const data = JSON.parse(JSON.stringify(FX)); if (o.data) o.data(data);
  await page.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/all\/teams\/(478|205|627)(\/schedule)?(\?.*)?$/, r => {
    const u = r.request().url(), m = /teams\/(\d+)(\/schedule)?(\?.*)?$/.exec(u), t = data.teams[m[1]]; seen.push(u.replace(API, ''));
    if (o.down) return r.fulfill({ status: 500, body: '' }); if (/season=/.test(m[3] || '')) return r.fulfill({ json: { events: [] } });
    return r.fulfill({ json: m[2] ? { events: /fixture=true/.test(m[3] || '') ? t.b : t.a } : { team: t.t } }); });
  await page.route(/apis\/v2\/sports\/soccer\/(uefa\.nations|fifa\.world|afc\.asian\.cup)\/standings/, r => r.fulfill({ json: data.stand[/soccer\/([a-z.]+)\//.exec(r.request().url())[1]] }));
  await page.route(/\/soccer\/[a-z._]+\/teams\/(478|205|627)\/roster/, r => { const u = r.request().url(); seen.push(u.replace(API, '')); const j = data.roster[/soccer\/([a-z._]+)\//.exec(u)[1] + '/' + /teams\/(\d+)/.exec(u)[1]]; return j ? r.fulfill({ json: j }) : r.fulfill({ status: 400, body: '{}' }); });
  await boot(page, { store: Object.assign({ onboarded: true, spo0: 1, spoiler: {}, fav: ['L:pl'] }, o.store || {}) }); await homeReady(page); return { seen, data };
};
const open = (page, lk, id, name) => page.evaluate(([lk, id, name]) => openTeam(lk, id, { name }), [lk, id, name]);
const rows = page => page.locator('#page .ntl');
const stats = page => txt(page.locator('#page .pgstats'));

test('France ouverte depuis la Coupe du monde : la Ligue des nations d’abord, partout', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); const all = []; page.on('request', r => all.push(decodeURIComponent(r.url()))); await start(page); await open(page, 'wc', '478', 'France');
  await expect(rows(page)).toHaveCount(3, { timeout: 15000 });
  await expect(page.locator('#page .pglink')).toHaveText('Ligue des nations'); expect(await stats(page)).toBe('1er | du groupe | 4-1-1 | V-N-D | 13 | points');
  expect(await txt(rows(page).nth(0))).toBe('Ligue des nations 2026-27 | Quart de finale · prochain match le 25 mars | 1er | Groupe A1');
  expect(await txt(rows(page).nth(1))).toBe('Coupe du monde 2026 | Match pour la 3e place · dernier match le 18 juillet | 1er | Groupe I');
  expect(await txt(rows(page).nth(2))).toBe('Matchs amicaux | 4 matchs sur un an · dernier match le 8 juin | 3-0-1 | V-N-D');
  // juste après le prochain match, lui aussi en français
  expect(await page.locator('#page .pgc1 .bxh h2').evaluateAll(l => l.slice(0, 2).map(x => x.textContent))).toEqual(['Prochain match', 'Ses compétitions']);
  await expect(page.locator('#page .pgc1')).toContainText('Espagne');
  const right = (await txt(page.locator('#page .pgc2'))).split(/Dernières actus/i)[0]; expect(right).toContain('Belgique'); expect(right).not.toMatch(/Norvège|Coupe du monde|Stade|Ville|SIGNAL/); expect(right).toMatch(/Confédération \| UEFA \(Europe\)/i);
  // le calendrier « toutes compétitions » suffit : aucune lecture compétition par compétition (sauf celle d'ouverture, déjà faite par la fiche)
  expect(all.filter(u => /soccer\/(?!all|fifa\.world\/)[a-z._]+\/teams\/478\/schedule/.test(u))).toEqual([]); expect(errs).toEqual([]);
});

test('Classement : la compétition en cours, les autres sous des puces ; une ligne de l’Aperçu ouvre la sienne', async ({ page }) => {
  await start(page); await open(page, 'wc', '478', 'France'); await expect(rows(page)).toHaveCount(3, { timeout: 15000 });
  await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="table"]').click(); const b = page.locator('#page .pgbody');
  await expect(b.locator('.ntch button')).toHaveText(['Ligue des nations 2026-27', 'Coupe du monde 2026']); await expect(b.locator('.ntch .on')).toHaveText('Ligue des nations 2026-27');
  await expect(b).toContainText('Belgique'); await expect(b).not.toContainText('Norvège'); await expect(b).toContainText('D’après le classement actuel');
  await b.locator('.ntch button').nth(1).click(); await expect(b).toContainText('Norvège'); await expect(b).not.toContainText('Belgique'); await expect(b).not.toContainText('D’après le classement actuel');
  await expect(b.locator('.more')).toHaveAttribute('data-k', 'wc');
  await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="res"]').click(); await rows(page).nth(0).click(); await expect(page.locator('#page .ntch .on')).toHaveText('Ligue des nations 2026-27');
});

test('toujours à jour : un nouveau tour annoncé change la page restée ouverte, sans rien toucher', async ({ page }) => {
  const { data } = await start(page); await open(page, 'wc', '478', 'France'); await expect(page.locator('#page .pglink')).toHaveText('Ligue des nations', { timeout: 15000 });
  // ESPN annonce un premier match d'éliminatoires de l'EURO avant le quart de finale
  const e = JSON.parse(JSON.stringify(data.teams['478'].b[0])); Object.assign(e, { id: '990001', date: '2027-02-10T19:45Z', season: { year: 2028, displayName: '2028 UEFA European Championship Qualifying' }, seasonType: { name: 'Group Stage' }, league: { id: '1', slug: 'uefa.euroq', name: 'UEFA European Championship Qualifying' } });
  e.competitions[0].id = '990001'; e.competitions[0].date = e.date; data.teams['478'].b.unshift(e);
  await page.clock.setFixedTime(new Date('2026-12-17T22:24:30Z')); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#page .pglink')).toHaveText('Éliminatoires de l’EURO', { timeout: 15000 }); expect(await stats(page)).toBe('10 février | premier match');
  expect(await txt(rows(page).nth(0))).toMatch(/^Éliminatoires de l’EURO 2028 \| Premier match le 10 février/); expect(await txt(rows(page).nth(1))).toMatch(/^Ligue des nations 2026-27/);
});

test('un match officiel en direct passe en tête', async ({ page }) => {
  await start(page, { data: d => { const c = d.teams['478'].b[0]; c.date = c.competitions[0].date = '2026-12-17T21:30Z'; Object.assign(c.competitions[0].status.type, { state: 'in', completed: false, name: 'STATUS_SECOND_HALF' }); c.competitions[0].competitors.forEach(x => { x.score = { value: 1, displayValue: '1' }; }); } });
  await open(page, 'wc', '478', 'France'); await expect(rows(page).first()).toContainText('match en cours', { timeout: 15000 }); await expect(rows(page).first()).toContainText('Ligue des nations 2026-27');
});

test('Brésil : seulement des amicaux, le bilan sur un an et aucun faux classement en cours', async ({ page }) => {
  await start(page); await open(page, 'wc', '205', 'Brésil'); await expect(page.locator('#page .pglink')).toHaveText('Matchs amicaux', { timeout: 15000 });
  expect(await stats(page)).toMatch(/^\d+-\d+-\d+ \| V-N-D en amical, sur un an$/); await expect(page.locator('#page .pgc2')).not.toContainText('Coupe du monde');
  await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="table"]').click(); await expect(page.locator('#page .ntno')).toHaveText('Pas de classement en ce moment : seulement des matchs amicaux. Voici sa dernière compétition.');
  expect(await txt(page.locator('#page .pgsec').first())).toMatch(/^COUPE DU MONDE 2026 · GROUPE C/i);
});

test('Japon : la Coupe d’Asie pas encore commencée, son groupe du tirage', async ({ page }) => {
  await start(page); await open(page, 'wc', '627', 'Japon'); await expect(page.locator('#page .pglink')).toHaveText('Coupe d’Asie des nations', { timeout: 15000 });
  expect(await stats(page)).toBe('Groupe F | pas encore commencée'); expect(await txt(rows(page).nth(0))).toBe('Coupe d’Asie des nations 2027 | Pas encore commencée | Groupe F');
  await expect(page.locator('#page .pgc2')).toContainText('Son groupe'); await expect(page.locator('#page .pgc2')).toContainText('Qatar');
});

test('effectif : la liste de la compétition du dernier match, dite en légende', async ({ page }) => {
  const { seen } = await start(page); await open(page, 'wc', '478', 'France'); await expect(rows(page)).toHaveCount(3, { timeout: 15000 });
  await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="squad"]').click(); await expect(page.locator('#page .ntno')).toHaveText('Liste la plus récente d’ESPN : Ligue des nations 2026-27.', { timeout: 15000 });
  await expect(page.locator('#page .pgbody')).toContainText(FX.roster['uefa.nations/478'].athletes[0].displayName); expect(seen.some(u => /uefa\.nations\/teams\/478\/roster/.test(u))).toBe(true);
});

test('mode sans spoiler : ni rang ni bilan dans « Ses compétitions »', async ({ page }) => {
  await start(page); await open(page, 'wc', '478', 'France'); await expect(rows(page)).toHaveCount(3, { timeout: 15000 });
  await page.locator('#page button', { hasText: /^Suivre$/ }).first().click(); await expect(page.locator('#page')).toContainText('Suivi');
  await page.evaluate(() => { S.spoiler[pgTop().ck] = true; renderPage(); });
  await expect(page.locator('#page .ntr b')).toHaveCount(0); await expect(rows(page).first()).toContainText('prochain match');
});

test('ESPN ne répond pas : la page garde sa compétition d’ouverture, sans erreur', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); await start(page, { down: true }); await open(page, 'wc', '478', 'France');
  await expect(page.locator('#page .pglink')).toHaveText('Coupe du monde', { timeout: 20000 }); await expect(rows(page)).toHaveCount(0); expect(await stats(page)).toMatch(/du groupe/); expect(errs).toEqual([]);
});

test('comparateur : deux sélections sur leurs douze derniers mois, toutes compétitions', async ({ page }) => {
  await start(page); await page.evaluate(() => { UI.du = { w: 't', lk: 'wc', id: '478' }; duGo('wc', '205'); });
  await expect(page.locator('#page .duhd .eyebrow')).toHaveText('Sur un an, toutes compétitions', { timeout: 20000 }); await expect(page.locator('#page')).toContainText('Les douze derniers mois', { timeout: 20000 });
  const n = await page.evaluate(() => ['478', '205'].map(id => NT.s[id].xs.filter(x => x.g.state === 'post' && x.g.date > now() - 366 * DAY).length)); const t = await txt(page.locator('#page .duw')); expect(n[0]).toBeGreaterThan(10); expect(t).toContain(`${n[0]} | Matchs joués | ${n[1]}`);
});

for (const w of [320, 390]) test(`à ${w} px : aucun nom coupé, rien ne déborde`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 800 }); await start(page); await open(page, 'wc', '478', 'France'); await expect(rows(page)).toHaveCount(3, { timeout: 15000 });
  const cut = () => page.evaluate(() => [...document.querySelectorAll('#page .ntl, #page .ntt *, #page .ntr *, #page .ntch, #page .ntch button, #page .ntno')].filter(e => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || e.getBoundingClientRect().right > innerWidth + 1)).map(e => e.textContent));
  await expect.poll(cut, { timeout: 5000 }).toEqual([]); await page.locator('#page nav.tabs [data-act="pg-tab"][data-k="table"]').click(); await expect(page.locator('#page .ntch')).toBeVisible(); expect(await cut()).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
});
