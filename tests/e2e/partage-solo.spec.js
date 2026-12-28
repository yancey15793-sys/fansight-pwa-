import { test, expect, boot, homeReady } from '../support/fixtures.js';

// N° 5 de la liste du 27 décembre 2026 (prototype validé le 28 décembre) : partager en image un Grand Prix, un match de
// tennis ou un combat de l'UFC. Même carte que celle d'un match (1080 × 1350), le bouton à droite de l'en-tête de la page,
// seulement une fois le résultat connu et jamais tant qu'il est masqué en mode sans spoiler. Données figées de fixtures/net.
const STORE = { onboarded: true, spo0: 1, fav: ['L:f1', 'L:atp', 'L:ufc', 'L:pl'] };

async function start(page, { share = false, store = STORE } = {}) {
  await page.addInitScript(on => {
    if (!on) { try { delete Navigator.prototype.share; delete Navigator.prototype.canShare; } catch (e) { } return; }
    window.__shared = [];
    navigator.canShare = d => !!(d && d.files && d.files.length && d.files.every(f => f instanceof File));
    navigator.share = async d => { window.__shared.push({ n: d.files.map(f => f.name), t: d.files.map(f => f.type), text: d.text }); };
  }, share);
  await boot(page, { store }); await homeReady(page);
  await page.evaluate(() => Promise.all([f1Load(), tnLoad('atp'), mmLoad()]));
  return page.evaluate(() => {
    const g = F1.gp.filter(x => x.ses.some(s => s.t === 'Race' && s.done && s.res.length >= 3)).pop();
    const ms = Object.values(TN.atp.ev).flatMap(e => e.ms.map(m => [e.id, m]));
    const tn = ms.find(([, m]) => m.done && m.p.some(x => x.w) && !m.p.some(x => x.tbd)), tp = ms.find(([, m]) => !m.done && !m.p.some(x => x.tbd));
    const ev = mmEvs().find(e => e.bs.some(b => b.done)); const bb = ev.bs.filter(b => b.done && mmRes(b) && mmRes(b).lab !== 'Annulé');
    return { gp: g && g.id, tn: tn && tn[1].id, tnp: tp && tp[1].id, mm: bb.length ? bb[bb.length - 1].id : null };
  });
}
const btn = page => page.locator('#page .pgbar [data-act="pg-share"]');
const card = page => page.evaluate(async () => { const a = shX(pgTop()); if (!a) return null; const ok = await shReadyA(a); if (!ok) return null;
  const b = await createImageBitmap(SH.blob); return { w: b.width, h: b.height, type: SH.blob.type, name: SH.file && SH.file.name, text: a.text }; });

test('Grand Prix : le bouton dans l’en-tête, la carte (1080 × 1350, PNG) et la feuille de partage du système', async ({ page }) => {
  const ids = await start(page, { share: true }); expect(ids.gp).toBeTruthy();
  await page.evaluate(id => openGP(id, 'Race'), ids.gp);
  await expect(btn(page)).toHaveAttribute('aria-label', 'Partager le résultat en image');
  const c = await card(page);
  expect(c).toMatchObject({ w: 1080, h: 1350, type: 'image/png' });
  expect(c.name).toMatch(/^FanSight-[A-Za-z0-9]+\.png$/);
  const top3 = await page.evaluate(id => F1.gp.find(x => x.id === id).ses.find(s => s.t === 'Race').res.slice(0, 3).map(r => r.name.split(' ').pop()), ids.gp);
  expect(c.text).toMatch(new RegExp(`^Grand Prix .* · 1\\. ${top3[0]}, 2\\. ${top3[1]}, 3\\. ${top3[2]} · Formule 1$`));
  await btn(page).click();
  await page.waitForFunction(() => window.__shared.length === 1);
  const sh = await page.evaluate(() => window.__shared[0]);
  expect(sh).toEqual({ n: [c.name], t: ['image/png'], text: c.text });
  await expect(page.locator('#sheet')).not.toHaveClass(/\bon\b/); // pas d'aperçu quand le système partage
});

test('Grand Prix en mode sans spoiler : pas de bouton tant que la course est masquée', async ({ page }) => {
  const ids = await start(page, { store: { ...STORE, spoiler: { f1: true } } });
  await page.evaluate(id => openGP(id, 'Race'), ids.gp);
  await expect(page.locator('#page .pgbar')).toBeVisible();
  await expect(btn(page)).toHaveCount(0);
  expect(await page.evaluate(() => shX(pgTop()))).toBeNull();
});

test('tennis : un match terminé se partage, pas un match à venir ; le mode sans spoiler le cache jusqu’à « Révéler »', async ({ page }) => {
  const ids = await start(page, { store: { ...STORE, spoiler: { atp: true } } }); expect(ids.tn).toBeTruthy();
  await page.evaluate(id => openTnM('atp', id), ids.tn);
  await expect(page.locator('#page .pgbar')).toBeVisible();
  await expect(btn(page)).toHaveCount(0);
  await page.evaluate(id => { UI.revealed['tn:' + id] = 1; renderPage(); }, ids.tn);
  await expect(btn(page)).toHaveCount(1);
  const c = await card(page);
  expect(c).toMatchObject({ w: 1080, h: 1350, type: 'image/png' });
  expect(c.text).toMatch(/ bat .+ \d-\d.* · .+ · ATP$/);
  if (ids.tnp) { await page.evaluate(() => pgBack()); await page.evaluate(id => openTnM('atp', id), ids.tnp);
    await expect(page.locator('#page .pgbar')).toBeVisible(); await expect(btn(page)).toHaveCount(0); }
});

test('UFC : la carte d’un combat terminé et, sans partage de fichier, l’aperçu avec « Enregistrer l’image »', async ({ page }) => {
  const ids = await start(page); expect(ids.mm).toBeTruthy();
  await page.evaluate(id => openMmB(id), ids.mm);
  await expect(btn(page)).toHaveCount(1);
  const c = await card(page);
  expect(c).toMatchObject({ w: 1080, h: 1350, type: 'image/png' });
  const res = await page.evaluate(id => { const [b] = mmFind(id); return mmRes(b).lab; }, ids.mm);
  expect(c.text).toContain(' · ' + res);
  await btn(page).click();
  await expect(page.locator('#sheet')).toHaveClass(/\bon\b/);
  await expect(page.locator('#sheet-in h2')).toHaveText('Partager le résultat');
  await expect(page.locator('#sheet-in .shpv img')).toHaveAttribute('width', '1080');
  await expect(page.locator('#sheet-in a[download]')).toHaveText('Enregistrer l’image');
  await expect(page.locator('#sheet-in [data-act="pg-sh-go"]')).toHaveCount(0);
  await expect(page.locator('#sheet-in .shnt')).toContainText('longuement');
});
