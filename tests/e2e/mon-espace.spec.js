import { test, expect, boot, homeReady, meGo } from '../support/fixtures.js';

// Mon espace en lignes (demande n° 65, 25 décembre 2026) : la page tient sur un écran, une ligne par réglage avec son état,
// chaque réglage dans sa page (bouton retour, retour arrière, Échap) ; toucher Mon espace ou changer de vue ramène à la liste.
const KEYS = ['fav', 'al', 'cal', 'spo', 'pref', 'src', 'xf', 'sv', 'arc', 'info'];
const TITLES = ['Mes favoris', 'Alertes', 'Calendrier', 'Mode sans spoiler', 'Préférences', 'Sources de lecture', 'Autre appareil', 'Sauvegarde', 'Archive des actus', 'À propos'];
const BODY = { fav: '.favlist', al: '#al-sec', cal: '#cal-sec', spo: '.sw[data-act="spo"]', pref: '#ctheme', src: '.srcrow', xf: '#me-xf', sv: '#me-sv', arc: '[data-act="arc-clear"]', info: '.note' };
const list = page => page.locator('#v-me .mer');
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe('iPhone 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('la liste tient sur un écran : dix lignes en quatre boîtes (Calendrier depuis la demande n° 72, Autre appareil depuis le 29 décembre 2026), chacune avec son état', async ({ page }) => {
    await boot(page); await homeReady(page);
    await page.click('#nav [data-act="go"][data-v="me"]');
    await expect(list(page)).toHaveCount(10);
    expect(await list(page).evaluateAll(b => b.map(x => x.dataset.k))).toEqual(KEYS);
    await expect(page.locator('#v-me .mer > span')).toHaveText(TITLES);
    await expect(page.locator('#v-me .megp')).toHaveCount(4);
    await expect(page.locator('#v-me .mer[data-k="fav"] small')).toHaveText('8 suivis');
    await expect(page.locator('#v-me .mer[data-k="cal"] small')).toHaveText('3 suivis');
    await expect(page.locator('#v-me .mer[data-k="spo"] small')).toHaveText('Aucun');
    await expect(page.locator('#v-me .mer[data-k="pref"] small')).toHaveText('Automatique · 24 h');
    await expect(page.locator('#v-me .mer[data-k="src"] small')).toHaveText(/^\d+ sur \d+ actives?$/);
    await expect(page.locator('#v-me .mer[data-k="sv"] small')).toHaveText('Jamais');
    await expect(page.locator('#v-me .mer[data-k="info"] small')).toHaveText('Version 0.3');
    // sans défiler : la dernière boîte est au-dessus du bas de l'écran
    const last = await page.locator('#v-me .megp').last().boundingBox();
    expect(last.y + last.height).toBeLessThan(844);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test('chaque réglage dans sa page : titre centré, la section d\'avant sans son grand titre, retour par le bouton', async ({ page }) => {
    await boot(page); await homeReady(page);
    await page.click('#nav [data-act="go"][data-v="me"]');
    for (const [i, k] of KEYS.entries()) {
      await page.locator(`#v-me .mer[data-k="${k}"]`).click();
      await expect(page.locator('#v-me .mehd .mett')).toHaveText(TITLES[i]);
      await expect(page.locator(`#v-me .mesw ${BODY[k]}`).first()).toBeAttached();
      await expect(page.locator('#v-me .mesw .h2')).toHaveCount(0);
      await expect(list(page)).toHaveCount(0);
      await page.locator('#v-me .mehd [data-act="me-back"]').click();
      await expect(list(page)).toHaveCount(10);
    }
    expect(await page.evaluate(() => UI.layers.length)).toBe(0);
  });

  test('retour arrière et Échap ramènent à la liste ; un réglage changé se voit dans son état', async ({ page }) => {
    await boot(page); await homeReady(page);
    await meGo(page, 'pref');
    await page.locator('#v-me [data-act="h12"][data-k="12"]').click();
    await page.goBack();
    await expect(list(page)).toHaveCount(10);
    await expect(page.locator('#v-me .mer[data-k="pref"] small')).toHaveText('Automatique · 12 h');
    await page.locator('#v-me .mer[data-k="spo"]').click();
    await page.locator('#v-me .sw[data-act="spo"]').first().click();
    await page.keyboard.press('Escape');
    await expect(list(page)).toHaveCount(10);
    await expect(page.locator('#v-me .mer[data-k="spo"] small')).toHaveText('1 masqué');
    // le retour arrière ne remonte pas plus loin que Mon espace
    expect(await page.evaluate(() => UI.view)).toBe('me');
  });

  test('toucher Mon espace dans une page de réglage ramène à la liste ; changer de vue referme le réglage', async ({ page }) => {
    await boot(page); await homeReady(page);
    await meGo(page, 'src');
    await page.click('#nav [data-act="go"][data-v="me"]');
    await expect(list(page)).toHaveCount(10);
    await meGo(page, 'al');
    await page.click('#nav [data-act="go"][data-v="home"]');
    expect(await page.evaluate(() => [UI.view, UI.meP || null, UI.layers.length])).toEqual(['home', null, 0]);
    await page.click('#nav [data-act="go"][data-v="me"]');
    await expect(list(page)).toHaveCount(10);
  });
});

test.describe('iPhone 320 px', () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test('rien ne déborde, et la liste retrouve sa place au retour', async ({ page }) => {
    await boot(page); await homeReady(page);
    await page.click('#nav [data-act="go"][data-v="me"]');
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.evaluate(() => window.scrollTo(0, 180)); await page.waitForTimeout(150);
    const y = await page.evaluate(() => window.scrollY); expect(y).toBeGreaterThan(100);
    for (const k of KEYS) {
      // sans faire défiler : une ligne cachée sous l'en-tête fixe serait sinon remise en vue par Playwright (la place gardée n'aurait plus de sens)
      await page.locator(`#v-me .mer[data-k="${k}"]`).dispatchEvent('click');
      await expect(page.locator('#v-me .mehd .mett')).toBeVisible();
      expect(await overflow(page), k).toBeLessThanOrEqual(0);
      await page.goBack();
      await expect(list(page)).toHaveCount(10);
      expect(Math.abs(await page.evaluate(() => window.scrollY) - y), k).toBeLessThan(4);
    }
  });
});
