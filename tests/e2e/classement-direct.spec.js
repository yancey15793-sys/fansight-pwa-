import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, boot, homeReady } from '../support/fixtures.js';

// Le classement du centre de match (demande n° 75, 26 décembre 2026) : le tableau de l'app (logos, zones, les deux
// équipes du match en avant) à la place du tableau figé d'ESPN ; en football, pendant un match du championnat, le
// classement recalculé avec les scores en cours (calcul FanSight). Vrais résumés ESPN (fixtures/match/espn.json) :
// Brighton–Ipswich, et le même match arrêté à la 67e minute (2-0) ; classement de Premier League figé (fixtures/net).
// Depuis la demande n° 79, c'est le tableau de la page de la ligue (forme, détail en glissant, capsule du bas), en direct
// (classement-enrichi.spec.js) : on lit ici le rang, le club et les trois premières colonnes (J, Diff., Pts).
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'match');
const E = JSON.parse(fs.readFileSync(path.join(DIR, 'espn.json'), 'utf8'));
const AFM = JSON.parse(fs.readFileSync(path.join(DIR, 'afm-olympiakos.json'), 'utf8'));
const BHA = '401878739', OLY = '401896717', LIVE = 'live67';

// le même match arrêté à la 67e minute : minute par minute et temps forts coupés, match en cours
function live67() {
  const s = structuredClone(E.sum[BHA]), CUT = 67 * 60;
  s.commentary = s.commentary.filter(c => (c.time || {}).value <= CUT && !/^(Second Half ends|Match ends)/.test(c.text || ''));
  s.keyEvents = s.keyEvents.filter(e => (e.clock || {}).value <= CUT && (e.type || {}).text !== 'End Regular Time');
  const ev = structuredClone(E.ev[BHA]); ev.id = LIVE; const c = ev.competitions[0]; c.id = LIVE;
  const st = { clock: CUT, displayClock: "67'", period: 2, type: { id: '2', name: 'STATUS_SECOND_HALF', state: 'in', completed: false, description: 'Second Half', detail: "67'", shortDetail: "67'" } };
  ev.status = st; c.status = st; c.competitors.forEach(t => { t.score = t.homeAway === 'home' ? '2' : '0'; t.winner = false; });
  return { ev, sum: s };
}

async function open(page, id, { af = null, width, spoil } = {}) {
  const calls = [];
  const L = live67();
  const sums = { [BHA]: E.sum[BHA], [OLY]: E.sum[OLY], [LIVE]: L.sum };
  await page.route(/\/summary\?event=/, r => { const id = new URL(r.request().url()).searchParams.get('event'); return sums[id] ? r.fulfill({ json: sums[id] }) : r.fulfill({ json: {} }); });
  await page.route(/workers\.dev\/\?afm=1/, r => { calls.push(r.request().url()); return r.fulfill({ json: af || { ok: false, why: 'hors de la fenêtre' }, headers: { 'access-control-allow-origin': '*' } }); });
  if (width) await page.setViewportSize({ width, height: 844 });
  await boot(page); await homeReady(page);
  if (spoil) await page.evaluate(() => { S.spoiler.pl = true; });
  await page.evaluate(([evs]) => {
    LEAGUES.gre = { name: 'Super League grecque', col: '#ffffff', abbr: 'SLG', sport: 'soccer', lg: 'gre.1', sub: 'Football · Grèce', kw: [], logo: '', cup: 'nat' };
    for (const [id, lk, ev] of evs) { const g = normGame(ev, lk); D.extra[g.id] = g; }
  }, [[[BHA, 'pl', E.ev[BHA]], [OLY, 'gre', E.ev[OLY]], [LIVE, 'pl', L.ev]]]);
  await page.evaluate(id => openMatch(id), id);
  await expect(page.locator('#match .mtabs')).toBeVisible();
  await expect(page.locator('#match .skel')).toHaveCount(0);
  return calls;
}
const rows = page => page.locator('#match .cdt .strow');
const row = (page, n) => page.locator('#match .cdt .strow', { hasText: n });
async function table(page) { await page.locator('#match .mtabs [data-k="table"]').click(); await expect(rows(page)).toHaveCount(20); }

const txt = async (page, n) => (await row(page, n).evaluate(e => [...e.children].slice(0, 5).map(c => c.innerText).join(' '))).replace(/\s+/g, ' ').trim();

test('match en cours : le classement avec les scores en cours, les logos, les flèches et la méthode', async ({ page }) => {
  await open(page, LIVE); await table(page);
  await expect(page.locator('#match .ptable')).toHaveCount(0); // plus le tableau figé d'ESPN, sans logos
  await expect(page.locator('#match .cdh')).toHaveText('En direct · 1 match en cours');
  await expect(page.locator('#match .cdt .strow .lg img')).toHaveCount(20); // le logo de chaque club
  // les deux équipes du match en avant (et Liverpool, suivi)
  for (const n of ['Brighton', 'Ipswich']) await expect(row(page, n)).toHaveClass(/\bme\b/);
  // Brighton (27 pts, 3e) mène 2-0 : 30 pts, 2e, une place gagnée ; Manchester City recule d'une place
  expect(await txt(page, 'Brighton')).toBe("2 ▲1 Brighton & Hove Albion 2-0 · 67' 16 +19 30");
  await expect(row(page, 'Brighton').locator('.cdmv')).toHaveAttribute('aria-label', 'gagne 1 place depuis le coup d’envoi');
  expect(await txt(page, 'Manchester City')).toBe('3 ▼1 Manchester City 15 +10 28');
  expect(await txt(page, 'Ipswich')).toBe("18 Ipswich Town 0-2 · 67' 16 -15 12");
  expect(await txt(page, 'Arsenal')).toBe('1 Arsenal 15 +13 34');
  // les zones suivent la place
  await expect(row(page, 'Brighton')).toHaveClass(/\bzk\b/);
  await expect(page.locator('#match .cdt .lhleg')).toContainText('Relégation');
  await expect(page.locator('#match .svn')).toContainText('Calcul FanSight d’après ESPN : le classement avec les scores en cours');
  await expect(page.locator('#match .svn')).toContainText('les places gagnées ou perdues depuis le coup d’envoi');
  await expect(page.locator('#match .svdock')).toBeVisible();
});

test('le match fini compte tout de suite, une seule fois, sans « En direct »', async ({ page }) => {
  await open(page, LIVE); await table(page);
  await page.evaluate(id => { const g = D.extra[id]; g.state = 'post'; g.stName = 'STATUS_FULL_TIME'; renderMatch(); }, LIVE);
  await expect(page.locator('#match .cdh')).toHaveCount(0);
  expect(await txt(page, 'Brighton')).toBe('2 Brighton & Hove Albion 16 +19 30');
  await expect(page.locator('#match .cdt .cdmv, #match .cdt .cdsc')).toHaveCount(0);
  await expect(page.locator('#match .svn')).toContainText('le classement avec le match fini du jour, en attendant la mise à jour d’ESPN');
  // ESPN a compté le match (16 matchs joués) : plus rien n'est ajouté
  await page.evaluate(() => { const gr = D.stand.pl.groups[0]; const e = gr.entries.find(x => x.team.id === '331'); e.stats.forEach(x => { if (x.name === 'gamesPlayed') x.value = 16, x.displayValue = '16'; }); renderMatch(); });
  await expect(page.locator('#match .svn')).not.toContainText('en attendant');
  expect(await txt(page, 'Brighton')).toBe('3 Brighton & Hove Albion 16 +17 27');
});

test('un match fini sans direct suivi : le classement d\'ESPN, avec les logos', async ({ page }) => {
  await open(page, BHA); await table(page);
  await expect(page.locator('#match .cdh, #match .cdm, #match .cdt .cdsc')).toHaveCount(0);
  expect(await txt(page, 'Brighton')).toBe('3 Brighton & Hove Albion 15 +17 27');
  await expect(page.locator('#match .cdt .strow .lg img')).toHaveCount(20);
});

test('mode sans spoiler : aucun score en cours dans le classement', async ({ page }) => {
  await open(page, LIVE, { spoil: true }); await page.locator('#match .mtabs [data-k="table"]').click();
  await expect(page.locator('#match .lhempty b')).toHaveText('Classement masqué'); await page.locator('#match [data-act="rg-std"]').click(); await table(page);
  await expect(page.locator('#match .cdh, #match .cdt .cdsc, #match .cdt .cdmv')).toHaveCount(0);
  expect(await txt(page, 'Brighton')).toBe('3 Brighton & Hove Albion 15 +17 27');
  await expect(page.locator('#match .cdm')).toHaveText('Mode sans spoiler : le classement avant les matchs du jour, sans les scores en cours.');
});

test('NBA : la conférence avec les logos, un match en cours ne compte pas mais son score est là', async ({ page }) => {
  await boot(page); await homeReady(page);
  const id = await page.evaluate(() => { const g = Object.values(D.days).flatMap(d => d.games).find(x => x.lk === 'nba'); g.state = 'in'; return g.id; });
  await page.evaluate(id => openMatch(id), id);
  await page.locator('#match .mtabs [data-k="table"]').click();
  await expect(page.locator('#match .cdt .strow').first()).toBeVisible();
  const n = await page.locator('#match .cdt .strow').count(); expect(n).toBeGreaterThanOrEqual(15);
  await expect(page.locator('#match .cdt .strow .lg img')).toHaveCount(n);
  await expect(page.locator('#match .cdt .strow.me')).not.toHaveCount(0);
  await expect(page.locator('#match .cdh')).toHaveText('En direct · 1 match en cours');
  await expect(page.locator('#match .cdt .cdsc')).toHaveCount(2);
  await expect(page.locator('#match .svn')).toContainText('Un match en cours ne compte pas');
  await expect(page.locator('#match .cdt .sthead').first()).toHaveText(/#\s*Équipe\s*V\s*D\s*%/);
});

for (const w of [320, 390]) {
  test(`classement en direct à ${w} px : rien ne déborde, aucun nom coupé`, async ({ page }) => {
    await open(page, LIVE, { width: w }); await table(page);
    const r = await page.evaluate(() => ({ over: $('#match').scrollWidth - $('#match').clientWidth,
      cut: $$('#match .cdt .strow > span, #match .cdnm, #match .cdsc').filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) }));
    expect(r.over).toBeLessThanOrEqual(0);
    expect(r.cut).toEqual([]);
  });
}
