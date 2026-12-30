import { expect } from '@playwright/test';

// La page d'un match, rangée (30 décembre 2026) : ce qu'il faut toucher pour lire ce qui est replié. Une information rangée derrière
// un geste reste vérifiée : les tests font le geste, puis lisent.
export const mBox = (page, t) => page.locator('#match .amb', { has: page.locator('.bxh h2', { hasText: t }) });
// la méthode d'un calcul : « Calcul FanSight, méthode » ou « Lecture FanSight, méthode »
export async function method(b) {
  const m = b.locator('.mth button').first(); await expect(m).toHaveAttribute('aria-expanded', 'false'); await m.click(); await expect(m).toHaveAttribute('aria-expanded', 'true');
  return b.locator('.mth .bxs').first();
}
// une ligne qui se déplie sur place (« La forme », « Face-à-face », le stade…) : rend la ligne dépliée
export const mLine = (page, t) => page.locator('#match .mdl', { has: page.locator('.srt b', { hasText: t }) });
export async function unfold(page, t) {
  const l = mLine(page, t), h = l.locator('.srh').first(); await expect(h).toHaveAttribute('aria-expanded', 'false'); await h.click(); await expect(h).toHaveAttribute('aria-expanded', 'true'); await expect(l.locator('.mdin')).toBeVisible(); return l;
}
// deux courbes dans la même boîte, deux boutons
export async function curve(page, t) {
  const b = page.locator('#match .mdcv [data-act="md-c"]', { hasText: t }); await b.click(); await expect(b).toHaveAttribute('aria-pressed', 'true'); return page.locator('#match .mdcv');
}
// tous les temps forts, au-delà des buts et des tournants
export async function allEvents(b) { const m = b.locator('.ptmr'); await expect(m).toHaveAttribute('aria-expanded', 'false'); await m.click(); await expect(m).toHaveAttribute('aria-expanded', 'true'); }
// l'action par action : la dernière période est ouverte, les autres repliées avec leur score
export const periods = page => page.locator('#match .nfdv .nfdh b').allTextContents();
export async function openPeriods(page) {
  const c = page.locator('#match .nfdh[aria-expanded="false"]'); for (let n = await c.count(); n > 0; n--) await c.first().click(); await expect(c).toHaveCount(0);
}
export const period = (page, n) => page.locator('#match .nfdv', { has: page.locator(`.nfdh[data-k="pr${n}"]`) });
