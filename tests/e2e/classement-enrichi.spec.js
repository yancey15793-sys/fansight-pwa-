import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Le classement enrichi (demande n° 79, 27 décembre 2026) : un seul tableau qui glisse (le rang et le club restent à gauche),
// la forme en pastilles, des en-têtes qui rangent le tableau, une capsule en verre en bas (Général, Domicile, Extérieur),
// les logos sur des tuiles à la couleur du club, et le tableau en direct partout : avec les scores en cours en football,
// avec les matchs finis du jour ailleurs. Classements de Premier League et de NBA figés (fixtures/net) ; le match en cours
// est le vrai Brighton–Ipswich arrêté à la 67e minute (2-0, fixtures/match/espn.json), comme dans classement-direct.spec.js.
// Correctif du même jour : la forme (Forme, 10 der., Série) est cachée par défaut ; le filtre « Forme » de la capsule l'affiche (S.svFo).
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const E = JSON.parse(fs.readFileSync(path.join(DIR, 'espn.json'), 'utf8'));
const BHA = '401878739';
function live67() {
  const ev = structuredClone(E.ev[BHA]); ev.id = 'live67'; const c = ev.competitions[0]; c.id = 'live67';
  const st = { clock: 4020, displayClock: "67'", period: 2, type: { id: '2', name: 'STATUS_SECOND_HALF', state: 'in', completed: false, description: 'Second Half', detail: "67'", shortDetail: "67'" } };
  ev.status = st; c.status = st; c.competitors.forEach(t => { t.score = t.homeAway === 'home' ? '2' : '0'; t.winner = false; });
  return ev;
}

const rows = page => page.locator('#page .svt .strow');
const row = (page, n) => page.locator('#page .svt .strow', { hasText: n });
// le rang, le club et les trois premières colonnes
const txt = async (page, n) => (await row(page, n).evaluate(e => [...e.children].slice(0, 5).map(c => c.innerText).join(' '))).replace(/\s+/g, ' ').trim();

async function openTable(page, lk, { width, before } = {}) {
  if (width) await page.setViewportSize({ width, height: 844 });
  await boot(page); await homeReady(page);
  if (before) await page.evaluate(before);
  await page.evaluate(lk => openLeague(lk, 'table'), lk);
  await expect(rows(page).first()).toBeVisible({ timeout: 15000 });
}
// le match en cours mis dans le tableau des scores du jour du championnat (comme s'il venait d'être relu)
async function putLive(page, ev) {
  await page.evaluate(ev => { const g = normGame(ev, 'pl'); D.extra[g.id] = g; CD.sb['pl:' + ymd(new Date(now()))] = { at: now(), games: [g], p: null }; }, ev);
}

test('Premier League : les tuiles de couleur, la capsule du bas, la forme cachée puis choisie dans la capsule', async ({ page }) => {
  await openTable(page, 'pl');
  await expect(rows(page)).toHaveCount(20);
  // la forme est cachée par défaut (correctif de la demande n° 79, 27 décembre 2026)
  await expect(page.locator('#page .svt .sthead').first()).toHaveText(/#\s*Équipe\s*J\s*Diff\.\s*Pts\s*G\s*N\s*D\s*\+\/-/);
  await expect(page.locator('#page .svt .svf')).toHaveCount(0);
  // chaque club sur sa tuile, à sa couleur (comme le rail de l'accueil)
  const tiles = await page.locator('#page .svt .strow .svtl').evaluateAll(a => a.map(e => getComputedStyle(e).backgroundColor));
  expect(tiles).toHaveLength(20);
  // la capsule : Général choisi
  const dock = page.locator('#page .svdock button');
  await expect(dock).toHaveText(['Général', 'Domicile', 'Extérieur', 'Forme']);
  await expect(dock.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(dock.last()).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#page .svn')).toContainText('ouche un en-tête souligné pour le ranger autrement');
  expect(await txt(page, 'Arsenal')).toBe('1 Arsenal 15 +13 34');
  // le filtre Forme : la colonne revient, le choix est gardé ; retouché, elle repart
  await dock.last().click();
  await expect(dock.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#page .svt .sthead').first()).toHaveText(/#\s*Équipe\s*J\s*Diff\.\s*Pts\s*Forme\s*G\s*N\s*D\s*\+\/-/);
  await expect(page.locator('#page .svt .strow .svf')).toHaveCount(20);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.v1')).svFo)).toBe(true);
  await dock.last().click();
  await expect(page.locator('#page .svt .svf')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sifflet.v1')).svFo)).toBe(false);
});

for (const w of [320, 390]) {
  test(`à ${w} px : le tableau glisse sans faire déborder la page, aucun nom coupé`, async ({ page }) => {
    await openTable(page, 'pl', { width: w, before: () => { S.svFo = true; } }); // avec la forme, le tableau dépasse
    await expect(page.locator('#page .svw').first()).toHaveClass(/\bmore\b/);
    await expect(page.locator('#page .svn')).toHaveClass(/\bslide\b/); // « Glisse le tableau pour la suite » s'affiche // le fondu du bord droit dit qu'il y a une suite
    const r = await page.evaluate(() => { const w = $('#page .svw');
      return { over: $('#page').scrollWidth - $('#page').clientWidth, slides: w.scrollWidth > w.clientWidth,
        cut: $$('#page .svt .cdnm').filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) }; });
    expect(r.over).toBeLessThanOrEqual(0);
    expect(r.slides).toBe(true);
    expect(r.cut).toEqual([]);
    // au bout, le fondu disparaît ; le club reste à gauche
    await page.evaluate(() => { const w = $('#page .svw'); w.scrollLeft = w.scrollWidth; });
    await expect(page.locator('#page .svw').first()).not.toHaveClass(/\bmore\b/);
  });
}

test('toucher un en-tête range le tableau, le retoucher rend le classement', async ({ page }) => {
  await openTable(page, 'pl');
  const head = page.locator('#page .svt .sthead .svsk', { hasText: 'Diff.' });
  await expect(head).toHaveAttribute('aria-label', 'Ranger par différence de buts');
  await head.click();
  await expect(head).toHaveClass(/\bon\b/);
  await expect(page.locator('#page .svn b')).toHaveText('Rangé par la différence de buts. Touche encore « Diff. » pour revenir au classement.');
  const df = await page.locator('#page .svt .strow').evaluateAll(a => a.map(e => parseInt(e.children[3].textContent, 10)));
  expect(df).toEqual([...df].sort((a, b) => b - a));
  expect(await page.locator('#page .svt .strow > span:first-child').allTextContents()).toEqual(Array.from({ length: 20 }, (_, i) => String(i + 1)));
  await expect(page.locator('#page .svt .strow.zk')).toHaveCount(0); // les zones ne valent que pour le classement
  await page.locator('#page .svt .sthead .svsk', { hasText: 'Diff.' }).click();
  await expect(page.locator('#page .svt .sthead .svsk.on')).toHaveCount(0);
  expect(await txt(page, 'Arsenal')).toBe('1 Arsenal 15 +13 34');
});

test('Domicile et Extérieur : un calcul FanSight sur les résultats de la saison', async ({ page }) => {
  await openTable(page, 'pl', { before: () => { S.svFo = true; } });
  // trois résultats de la saison (les vrais sont lus mois par mois chez ESPN, absents des données figées)
  const ids = await page.evaluate(() => { const en = sortEntries(D.stand.pl.groups[0].entries).map(e => String(e.team.id)); const [a, b, c] = en; const t = now() - 20 * DAY;
    SVD.pl = { at: now(), p: null, gs: [{ id: 'x1', t, done: true, h: { id: c, s: 2 }, a: { id: a, s: 0 } }, { id: 'x2', t: t + DAY, done: true, h: { id: c, s: 1 }, a: { id: b, s: 1 } }, { id: 'x3', t: t + 2 * DAY, done: true, h: { id: a, s: 3 }, a: { id: b, s: 1 } }] };
    renderPage(); return en.slice(0, 3); });
  await page.locator('#page .svdock button', { hasText: 'Domicile' }).click();
  await expect(page.locator('#page .svdock button', { hasText: 'Domicile' })).toHaveAttribute('aria-pressed', 'true');
  const first = await page.locator('#page .svt .strow').evaluateAll(a => a.slice(0, 2).map(e => [e.dataset.id, ...[...e.children].slice(2, 5).map(c => c.textContent)]));
  expect(first).toEqual([[ids[2], '2', '+2', '4'], [ids[0], '1', '+2', '3']]);
  await expect(page.locator('#page .svn')).toContainText('Calcul FanSight d’après les résultats d’ESPN : les matchs de championnat à domicile seulement');
  // la forme à domicile : V puis N
  await expect(page.locator('#page .svt .strow').first().locator('.svf i')).toHaveText(['', '', '', 'V', 'N']); // les cases vides d'abord
  await page.locator('#page .svdock button', { hasText: 'Extérieur' }).click();
  const ext = await page.locator('#page .svt .strow').evaluateAll(a => a.slice(0, 1).map(e => [e.dataset.id, ...[...e.children].slice(2, 5).map(c => c.textContent)]));
  expect(ext).toEqual([[ids[1], '2', '-2', '1']]);
});

test('en direct sur la page de la ligue : les scores en cours, les flèches depuis le coup d’envoi, la méthode', async ({ page }) => {
  await openTable(page, 'pl', { before: () => { S.svFo = true; } });
  await putLive(page, live67()); await page.evaluate(() => renderPage());
  await expect(page.locator('#page .cdh')).toHaveText('En direct · 1 match en cours');
  // Brighton (27 pts, 3e) mène 2-0 : 30 pts, 2e ; Manchester City recule d'une place
  expect(await txt(page, 'Brighton')).toBe("2 ▲1 Brighton & Hove Albion 2-0 · 67' 16 +19 30");
  await expect(row(page, 'Brighton').locator('.cdmv')).toHaveAttribute('aria-label', 'gagne 1 place depuis le coup d’envoi');
  expect(await txt(page, 'Manchester City')).toBe('3 ▼1 Manchester City 15 +10 28');
  expect(await txt(page, 'Ipswich')).toBe("18 Ipswich Town 0-2 · 67' 16 -15 12");
  // la forme compte le match en cours, cerclé
  await expect(row(page, 'Brighton').locator('.svf i').last()).toHaveClass(/\bV\b.*\blv\b|\blv\b.*\bV\b/);
  await expect(page.locator('#page .svn')).toContainText('Calcul FanSight d’après ESPN : le classement avec les scores en cours');
  await expect(page.locator('#page .svn')).toContainText('(cerclé : le match en cours)');
  // à domicile aussi : Brighton reçoit
  await page.locator('#page .svdock button', { hasText: 'Domicile' }).click();
  await expect(row(page, 'Brighton').locator('.cdsc')).toHaveText("2-0 · 67'");
  await expect(row(page, 'Ipswich').locator('.cdsc')).toHaveCount(0);
  await expect(page.locator('#page .svn')).toContainText('à domicile seulement, avec les scores en cours');
});

test('en direct : le match fini compte jusqu’à la mise à jour d’ESPN, une seule fois', async ({ page }) => {
  await openTable(page, 'pl');
  await putLive(page, live67()); await page.evaluate(() => renderPage());
  await expect(page.locator('#page .cdh')).toBeVisible();
  await page.evaluate(() => { const g = D.extra.live67; g.state = 'post'; g.stName = 'STATUS_FULL_TIME'; renderPage(); });
  await expect(page.locator('#page .cdh')).toHaveCount(0);
  expect(await txt(page, 'Brighton')).toBe('2 Brighton & Hove Albion 16 +19 30');
  await expect(page.locator('#page .svn')).toContainText('le classement avec le match fini du jour, en attendant la mise à jour d’ESPN');
  await page.evaluate(() => { const e = D.stand.pl.groups[0].entries.find(x => x.team.id === '331'); e.stats.forEach(x => { if (x.name === 'gamesPlayed') x.value = 16, x.displayValue = '16'; }); renderPage(); });
  await expect(page.locator('#page .svn')).not.toContainText('en attendant');
  expect(await txt(page, 'Brighton')).toBe('3 Brighton & Hove Albion 16 +17 27');
});

test('mode sans spoiler : ni forme, ni score en cours, Domicile masqué', async ({ page }) => {
  await openTable(page, 'pl', { before: () => { S.spoiler.pl = true; S.svFo = true; } });
  await putLive(page, live67()); await page.evaluate(() => renderPage()); await page.locator('#page [data-act="rg-std"]').click();
  await expect(page.locator('#page .cdh, #page .svt .cdsc, #page .svt .cdmv, #page .svt .svf')).toHaveCount(0);
  expect(await txt(page, 'Brighton')).toBe('3 Brighton & Hove Albion 15 +17 27');
  await expect(page.locator('#page .svmask')).toContainText('Forme masquée, mode sans spoiler.');
  await page.locator('#page .svdock button', { hasText: 'Domicile' }).click();
  await expect(page.locator('#page .empty b')).toHaveText('Résultats masqués');
});

test('NBA : les puces d’avant, la série, le détail ; en direct, le match fini s’ajoute au bilan', async ({ page }) => {
  await openTable(page, 'nba');
  await expect(page.locator('#page .stlv button')).toHaveText(['Conférence', 'Ligue', 'Division']);
  await expect(page.locator('#page .svt .sthead').first()).toHaveText(/#\s*Équipe\s*V\s*D\s*%\s*Ret\.\s*Marq\.\s*Enc\.\s*Écart/); // la forme cachée
  await page.locator('#page .svdock button', { hasText: 'Forme' }).click();
  await expect(page.locator('#page .svt .sthead').first()).toHaveText(/#\s*Équipe\s*V\s*D\s*%\s*10 der\.\s*Série\s*Ret\.\s*Marq\.\s*Enc\.\s*Écart/);
  // un match de NBA du jour, en cours : rien ne change, son score est sous le nom des deux équipes
  const g = await page.evaluate(() => { const g = Object.values(D.days).flatMap(d => d.games).find(x => x.lk === 'nba' && x.state === 'post');
    const v = { ...g, home: { ...g.home }, away: { ...g.away }, id: 'nbalive', state: 'in', stName: 'STATUS_IN_PROGRESS', period: 4, clock: '2:00' };
    D.extra[v.id] = v; CD.sb['nba:' + ymd(new Date(now()))] = { at: now(), games: [v], p: null }; renderPage();
    const w = +v.home.score > +v.away.score ? v.home : v.away; return { w: w.id, wn: w.name }; });
  await expect(page.locator('#page .cdh')).toHaveText('En direct · 1 match en cours');
  await expect(page.locator('#page .svt .cdsc')).toHaveCount(2);
  await expect(page.locator('#page .svn').first()).toContainText('Un match en cours ne compte pas');
  const v0 = await page.locator(`#page .svt .strow[data-id="${g.w}"]`).evaluate(e => +e.children[2].textContent);
  // fini : une victoire de plus pour le vainqueur, en attendant ESPN
  await page.evaluate(() => { const v = D.extra.nbalive; v.state = 'post'; v.stName = 'STATUS_FINAL'; renderPage(); });
  await expect(page.locator('#page .cdh')).toHaveCount(0);
  await expect.poll(() => page.locator(`#page .svt .strow[data-id="${g.w}"]`).evaluate(e => +e.children[2].textContent)).toBe(v0 + 1);
  await expect(page.locator('#page .svn').first()).toContainText('le match fini du jour est ajouté aux bilans en attendant la mise à jour d’ESPN');
});

test('la page d’un club : le même tableau, le club en avant', async ({ page }) => {
  await boot(page); await homeReady(page);
  await page.evaluate(() => openTeam('pl', '364'));
  await page.locator('#page [data-act="pg-tab"][data-k="table"]').first().click();
  await expect(rows(page)).toHaveCount(20, { timeout: 15000 });
  await expect(row(page, 'Liverpool')).toHaveClass(/\bme\b/);
  await expect(page.locator('#page .svdock')).toBeVisible();
});
