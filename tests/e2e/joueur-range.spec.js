import { test, expect, boot, homeReady, clubTab, method, fiche } from '../support/fixtures.js';

// La page d'un joueur, rangée (audit du 29 décembre 2026, prototype validé le 30, « Oui, intègre-la à FanSight ») : fonctions `paKn…`, `paOver`,
// `paCar`, `paMore`. L'Aperçu dit le présent ; « Carrière » (« Stats » en football) reçoit les analyses ; la fiche se déplie sur place.
// Horloge : jeudi 17 décembre 2026. La fiche et l'aperçu de Jokic sont les réponses enregistrées ; calendrier du club, carnets de
// matchs et totaux en carrière sont fabriqués ici, au format d'ESPN. Le calcul de chaque boîte est vérifié dans son propre fichier.
const box = (page, id) => page.locator(`#page section[aria-labelledby="${id}"]`);
const line = (page, b) => box(page, 'knb').locator(`[data-act="kn"][data-v="${b}"]`);
const heads = page => page.locator('#page .lbx h2').allTextContents();
const texte = page => box(page, 'knb').locator('.srh').evaluateAll(l => l.map(b => [(b.querySelector('.srn').textContent || 'icône'), b.querySelector('.srt b').textContent, b.querySelector('.srt small').textContent].join(' | ').replace(/[\u00a0\u202f]/g, ' ')));
const state = page => page.evaluate(() => { const p = pgTop(), el = document.querySelector('#page'); return { tab: p.tab || 'res', y: Math.round(el.scrollTop), layers: UI.layers.length, focus: (document.activeElement.dataset || {}).v || document.activeElement.id }; });
const under = (page, b) => page.evaluate(b => { const el = document.querySelector('#page'), r = document.querySelector(`#page section[aria-labelledby="${b}"]`).getBoundingClientRect(), g = r.top - document.querySelector('#page-in nav.tabs').getBoundingClientRect().bottom;
  return g >= 0 && (g <= 24 || (el.scrollTop + el.clientHeight >= el.scrollHeight - 24 && r.bottom <= innerHeight)) ? 'sous la barre' : `écart ${Math.round(g)}`; }, b);

const JOK = '3112335', DEN = { id: '7', displayName: 'Denver Nuggets', shortDisplayName: 'Nuggets', abbreviation: 'DEN' }, BOS = { id: '2', displayName: 'Boston Celtics', shortDisplayName: 'Celtics', abbreviation: 'BOS' };
const day = i => new Date(Date.UTC(2026, 9, 25 + i * 3, 19)).toISOString().replace('.000', ''); // du 25 octobre au 12 décembre
// dix-sept matchs, tous à Denver contre Boston : gagnés sauf les 4, 9 et 14 ; Jokic a manqué les 3, 9 et 14 ; `last` : ses points au dernier
const PERDUS = [4, 9, 14], ABSENT = [3, 9, 14], N = 17;
const cal = perdus => ({ events: Array.from({ length: N }, (_, i) => { const w = !perdus.includes(i), c = (T, h, x, win) => ({ homeAway: h, winner: win, team: { ...T, logos: [] }, score: { value: x, displayValue: String(x) } });
  return { id: String(9001 + i), date: day(i), name: 'x', season: { year: 2027 }, competitions: [{ id: String(9001 + i), date: day(i), status: { type: { name: 'STATUS_FINAL', state: 'post', completed: true } }, competitors: [c(DEN, 'home', w ? 110 : 100, w), c(BOS, 'away', w ? 100 : 110, !w)] }] }; }) });
const carnet = (absent, last) => { const L = Array.from({ length: N }, (_, i) => i).filter(i => !absent.includes(i)), id = i => String(9001 + i);
  return { filters: [{ name: 'league', value: 'nba', options: [] }, { name: 'season', value: '2027', options: [{ value: '2027' }] }], names: ['minutes', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'totalRebounds', 'assists', 'points'], labels: ['MIN', '3PT', 'REB', 'AST', 'PTS'],
    events: Object.fromEntries(L.map(i => [id(i), { id: id(i), atVs: 'vs', gameDate: day(i), score: '110-100', homeTeamId: '7', awayTeamId: '2', homeTeamScore: '110', awayTeamScore: '100', gameResult: 'W', team: { ...DEN, logo: '' }, opponent: { ...BOS, logo: '' } }])),
    seasonTypes: [{ displayName: '2026-27 Regular Season', categories: [{ type: 'event', events: L.map(i => ({ eventId: id(i), stats: ['34', '1-3', '9', '8', String(i === N - 1 ? last : i === 5 ? 35 : 24)] })) }] }] }; };
const TOT = { categories: [{ name: 'totals', labels: ['GP', 'PTS', 'REB'], totals: ['760', '16,900', '8,100'] }] };
async function jokic(page, { absent = ABSENT, perdus = PERDUS, last = 24, store = {}, onglet, ouvre = true } = {}) {
  await page.route(/basketball\/nba\/teams\/7\/schedule/, r => r.fulfill({ json: /seasontype=3/.test(r.request().url()) ? { events: [] } : cal(perdus) }));
  await page.route(/athletes\/3112335\/gamelog/, r => r.fulfill({ json: carnet(absent, last) })); await page.route(/athletes\/3112335\/stats/, r => r.fulfill({ json: TOT }));
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['L:nba'], ...store } }); await homeReady(page); if (!ouvre) return;
  await page.evaluate(id => openAth('nba', id), JOK); await expect(box(page, 'plb')).toBeVisible({ timeout: 15000 }); if (onglet) return clubTab(page, onglet);
  await expect(box(page, 'knb').locator('.knr')).toHaveCount(3, { timeout: 15000 }); await expect(box(page, 'knb').locator('.knw')).toHaveCount(0);
}

test('l’Aperçu dit le présent, trois conclusions au plus ; Carrière garde les boîtes entières', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); await jokic(page);
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Aperçu', 'Matchs', 'Carrière', 'Actus']);
  expect((await heads(page)).filter(t => t !== 'Dernières actus')).toEqual(['Saison', 'Prochain match', 'Ses derniers matchs', 'À savoir', 'Pour aller plus loin']);
  await expect.poll(() => texte(page)).toEqual(['93 % | de victoires avec lui | 33 % sans lui, sur 3 matchs', '35 | points, record de la saison | Contre Boston, 9 nov.', '100 | points avant les 17 000 | 16 900 en carrière']);
  await clubTab(page, 'car'); expect(await heads(page)).toEqual(['Ses records', 'Ses prochains caps', 'Avec ou sans lui', 'Statistiques', 'Distinctions']);
  // la conclusion de l'Aperçu est celle de la boîte, et la méthode n'est qu'à un toucher
  await expect(box(page, 'slb').locator('.slc b')).toHaveText(['93\u00a0%', '33\u00a0%']); await expect(box(page, 'slb').locator('.bxs')).toHaveCount(0); await method(box(page, 'slb')); expect(await page.evaluate(() => document.activeElement.dataset.act)).toBe('mth');
  await expect(box(page, 'pamq').locator('.mqb').first()).toContainText('35'); await expect(box(page, 'pacb').locator('.cat b').first()).toHaveText('17\u202f000 points'); expect(errs).toEqual([]);
});

for (const b of ['slb', 'pamq', 'pacb']) test(`« À savoir » mène à la boîte entière, le retour ramène à la ligne : ${b}`, async ({ page }) => {
  await jokic(page); const l = line(page, b); await l.scrollIntoViewIfNeeded(); const s0 = await state(page); await l.click();
  await expect(page.locator('#page nav.tabs [data-k="car"]')).toHaveAttribute('aria-pressed', 'true'); await expect(box(page, b)).toBeVisible(); await expect.poll(() => under(page, b), { timeout: 8000 }).toBe('sous la barre');
  expect((await state(page)).focus).toBe(b); await page.goBack(); await expect.poll(() => state(page)).toEqual({ ...s0, focus: b });
});

test('une marque battue au dernier match passe devant ; un bilan moins bon avec lui se voit', async ({ page }) => {
  // battu à tous les matchs qu'il joue sauf un, gagnants quand il manque
  await jokic(page, { last: 41, perdus: Array.from({ length: N }, (_, i) => i).filter(i => i && !ABSENT.includes(i)) });
  await expect.poll(async () => (await texte(page)).slice(0, 2)).toEqual(['7 % | de victoires avec lui | 100 % sans lui, sur 3 matchs', '41 | points, record de la saison | Battu le 12 déc., 35 jusque-là']);
  await expect(box(page, 'knb').locator('.knr').first()).toHaveClass(/\bbad\b/); await expect(box(page, 'knb').locator('.knr').nth(1)).not.toHaveClass(/\bbad\b/);
});

test('« Pour aller plus loin » : la fiche se déplie sur place et reste ouverte, le comparateur est juste au-dessus', async ({ page }) => {
  await jokic(page); await expect(box(page, 'plb').locator('.srt')).toHaveText(['Le comparerAvec un autre joueur', 'Fiche du joueurNé le 19 février 1995']); await expect(box(page, 'plb').locator('.frow2')).toHaveCount(0);
  const f = await fiche(page); await expect(f.locator('.frow2').first()).toHaveText('PostePivot'); expect(await page.evaluate(() => document.activeElement.dataset.k)).toBe('fp:nba:' + JOK);
  await page.evaluate(() => renderPage()); await expect(f.locator('.frow2').first()).toBeVisible(); // une donnée qui arrive ne la referme pas
  await page.keyboard.press('Enter'); await expect(f.locator('.frow2')).toHaveCount(0); await page.keyboard.press('Enter'); await expect(f.locator('.frow2').first()).toBeVisible(); // au clavier, le bouton garde le focus
  await box(page, 'plb').locator('[data-act="du-pick"]').click(); await expect(page.locator('#sheet')).toContainText('Choisis son club, puis le joueur.');
});

test('football : l’onglet s’appelle Stats ; demander la comparaison donne toujours une réponse', async ({ page }) => {
  const LIV = { id: '364', displayName: 'Liverpool', shortDisplayName: 'Liverpool', abbreviation: 'LIV' }, OP = { id: '331', displayName: 'Rivaux', shortDisplayName: 'Rivaux', abbreviation: 'RIV' }, compo = ['T', 'T', 'T', '-', 'T', 'T', 'T', 'T'];
  await page.route(/soccer\/all\/teams\/364\/schedule/, r => r.fulfill({ json: { events: /fixture=true/.test(r.request().url()) ? [] : compo.map((_, i) => ({ id: String(9001 + i), date: day(i), name: 'x', league: { slug: 'eng.1' }, season: { year: 2027 }, competitions: [{ id: String(9001 + i), date: day(i), status: { type: { name: 'STATUS_FINAL', state: 'post', completed: true } },
    competitors: [{ homeAway: 'home', winner: true, team: { ...LIV, logos: [] }, score: { value: 1, displayValue: '1' } }, { homeAway: 'away', winner: false, team: { ...OP, logos: [] }, score: { value: 0, displayValue: '0' } }] }] })) } }));
  await page.route(/summary\?event=90\d\d/, r => { const c = compo[+/event=(\d+)/.exec(r.request().url())[1] - 9001], l = Array.from({ length: c === 'T' ? 10 : 11 }, (_, n) => ({ starter: true, subbedIn: false, athlete: { id: String(500 + n), displayName: 'J' + n } })); if (c === 'T') l.push({ starter: true, subbedIn: false, athlete: { id: '303748', displayName: 'Wirtz' } });
    return r.fulfill({ json: { rosters: [{ team: { id: '331' }, roster: [] }, { team: { id: '364' }, roster: l }] } }); });
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['L:nba'] } }); await homeReady(page); await page.evaluate(() => openAth('pl', '303748'));
  await expect(page.locator('#page nav.tabs [data-act="pg-tab"]')).toHaveText(['Aperçu', 'Matchs', 'Stats', 'Actus']); await expect(line(page, 'slb')).toContainText('Avec ou sans luiÀ calculer, 8 compositions à lire', { timeout: 15000 });
  await line(page, 'slb').click(); await expect.poll(() => under(page, 'slb'), { timeout: 8000 }).toBe('sous la barre'); expect(await heads(page)).toEqual(['Statistiques', 'Avec ou sans lui']);
  await box(page, 'slb').locator('.slgo').click(); await expect(box(page, 'slb').locator('.bxs')).toHaveText('Compositions lues : 1 match sans lui, 7 matchs avec. Il en faut au moins 3 de chaque pour comparer.', { timeout: 15000 });
  await clubTab(page, 'res'); await expect(line(page, 'slb')).toHaveCount(0); // rien à conclure : pas de ligne
});

test('WNBA : la page parle d’une joueuse', async ({ page }) => {
  await page.route(/basketball\/wnba\/athletes\/77(\?|$|\/)/, r => r.fulfill(/overview/.test(r.request().url()) ? { json: {} } : /gamelog|stats/.test(r.request().url()) ? { status: 404, json: {} } : { json: { athlete: { id: '77', displayName: 'Ana Costa', jersey: '9', displayDOB: '3/5/1998', displayHeight: `6' 1"`, team: { id: '9', displayName: 'New York Liberty' }, position: { abbreviation: 'G' }, age: 28 } } }));
  await boot(page, { store: { onboarded: true, spo0: 1, fav: ['L:nba'] } }); await homeReady(page); await page.evaluate(() => openAth('wnba', '77'));
  await expect(box(page, 'plb').locator('.srt')).toHaveText(['La comparerAvec une autre joueuse', 'Fiche de la joueuseNée le 3 mai 1998'], { timeout: 15000 }); await expect((await fiche(page)).locator('.frow2 span')).toContainText(['Née le']);
});

test('mode sans spoiler : aucune conclusion ne donne un résultat, « Révéler » rend les trois', async ({ page }) => {
  await jokic(page, { last: 41, store: { spoiler: { nba: true } } });
  // le record d'un match de plus de sept jours reste dit ; celui du 12 décembre, masqué, n'est pas compté
  await expect.poll(() => texte(page)).toEqual(['icône | Avec ou sans lui | Bilan masqué, mode sans spoiler', '35 | points, record de la saison | Contre Boston, 9 nov.', 'icône | Ses prochains caps | Chiffres masqués, mode sans spoiler']);
  await line(page, 'slb').click(); await box(page, 'slb').locator('[data-act="sr-rev"]').click(); await expect(box(page, 'slb').locator('.slc b')).toHaveCount(2); await expect(box(page, 'pacb').locator('.car')).toHaveCount(2);
  await page.goBack(); await expect.poll(async () => (await texte(page)).map(t => t.split(' | ')[0])).toEqual(['93 %', '35', '100']);
});

test('« Je le regarde plus tard » : ni l’Aperçu ni Carrière ne donnent le résultat', async ({ page }) => {
  const at = Date.UTC(2026, 11, 17, 1), eq = T => ({ i: T.id, n: T.shortDisplayName, f: T.displayName, b: T.abbreviation, l: '' });
  await jokic(page, { ouvre: false, store: { later: { 9900: { d: at, at: at - 36e5, lk: 'nba', h: eq(DEN), a: eq(BOS) } } } }); await page.evaluate(id => openAth('nba', id), JOK); await expect(box(page, 'plb')).toBeVisible({ timeout: 15000 });
  const garde = await heads(page); expect(garde).toContain('Chiffres masqués'); for (const t of ['Saison', 'À savoir', 'Ses derniers matchs']) expect(garde).not.toContain(t);
  await clubTab(page, 'car'); expect(await heads(page)).toEqual(['Chiffres masqués']); await expect(box(page, 'rgg')).toContainText('Celtics');
});

for (const suite of [true, false]) test(`iPad : deux colonnes qui partent et finissent ensemble, ${suite ? 'avec' : 'sans'} prochain match`, async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 }); await jokic(page); if (!suite) await page.evaluate(id => { delete PA[paK('nba', id)].ov.nextGame; renderPage(); }, JOK);
  const col = () => page.evaluate(() => { const c = [...document.querySelectorAll('#page .pgcols > div')].map(d => [...d.querySelectorAll('.lbx')]); return { t: c.map(l => l.map(s => s.querySelector('h2').textContent)), haut: Math.round(Math.abs(c[0][0].getBoundingClientRect().top - c[1][0].getBoundingClientRect().top)), bas: Math.round(Math.abs(c[0].at(-1).getBoundingClientRect().bottom - c[1].at(-1).getBoundingClientRect().bottom)) }; });
  const c = await col(); expect(c.t).toEqual([suite ? ['Saison', 'Prochain match', 'Ses derniers matchs'] : ['Saison', 'Ses derniers matchs'], ['Dernières actus', 'À savoir']]); await expect(box(page, 'plb')).toBeVisible(); expect(c.haut).toBeLessThan(2); expect(c.bas).toBeLessThan(260);
  await clubTab(page, 'car'); const k = await col(); expect(k.t).toEqual([['Ses records', 'Avec ou sans lui'], ['Ses prochains caps', 'Distinctions']]); expect(k.haut).toBeLessThan(2); await expect(box(page, 'pasp')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const [w, theme] of [[320, 'light'], [390, 'dark']]) test(`${w} px, thème ${theme} : rien de coupé, 44 px au moins à toucher`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 }); await jokic(page, { store: { theme } }); await fiche(page);
  const mal = () => page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('#page .knr button, #page .knf button, #page nav.tabs button, #page .mth > button')].filter(e => e.getBoundingClientRect().height < 43.5).map(e => e.innerText),
    [...document.querySelectorAll('#page .srt b, #page .srt small, #page .frow2 *, #page .pasts *, #page .paaw *, #page nav.tabs button')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.innerText)]);
  expect(await mal()).toEqual([true, [], []]); await clubTab(page, 'car'); await expect(box(page, 'paaw')).toBeVisible(); expect(await mal()).toEqual([true, [], []]);
});
