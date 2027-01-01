/* FanSight · partie 1 : vérifications de base, sans dépendance.
   - JS : node --check sur le JS en ligne d'index.html, sur sw.js et sur worker.js.
   - HTML : équilibre des balises (hors <script>, <style> et commentaires).
   - Manifeste : JSON valide, champs attendus, icônes présentes à la racine.
   - Service worker : chaque fichier de EXTRA_FILES existe à la racine (le piège du dossier icons/).
   - index.html : chaque icône et le manifeste qu'il cite existent ; pas de dossier pour les icônes. */
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { hashes, policy } from './csp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(ROOT, f), 'utf8');
const fails = [];
const ok = (cond, label, detail = '') => { console.log((cond ? 'OK    ' : 'ÉCHEC ') + label + (cond || !detail ? '' : ' : ' + detail)); if (!cond) fails.push(label); };
const tmp = mkdtempSync(join(tmpdir(), 'fs-static-'));

function nodeCheck(code, name) {
  const f = join(tmp, name); writeFileSync(f, code);
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); return ''; }
  catch (e) { return String(e.stderr || e.message).split('\n').slice(0, 6).join('\n'); }
}

/* ---- index.html : JS ---- */
const html = read('index.html');
// chaque bloc <script> est vérifié seul, et l'erreur renvoie à la bonne ligne d'index.html
const scripts = [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter(m => !/\bsrc=/.test(m[1] || ''));
ok(scripts.length > 0, 'index.html contient du JS en ligne');
let errJs = '';
for (const m of scripts) {
  const first = html.slice(0, m.index + m[0].indexOf('>') + 1).split('\n').length - 1; // ligne où le code commence, moins 1
  const e = nodeCheck(m[2], 'bloc.js');
  if (e) { errJs = e.replace(/^\S*bloc\.js:(\d+)/m, (_, n) => 'index.html, ligne ' + (first + +n)); break; }
}
ok(!errJs, 'node --check sur le JS d\'index.html', errJs);
const errSw = nodeCheck(read('sw.js'), 'sw.js');
ok(!errSw, 'node --check sur sw.js', errSw);
const errW = nodeCheck(read('worker.js'), 'worker.mjs');
ok(!errW, 'node --check sur worker.js', errW);

/* ---- politique de sécurité (CSP) ---- */
{
  const p = policy(html) || {}, scr = p['script-src'] || [], con = p['connect-src'] || [], has = h => con.includes('https://' + h);
  ok(!!scr.length && html.indexOf('http-equiv="Content-Security-Policy"') < html.indexOf('<script'), 'politique de sécurité présente, avant le premier script');
  const want = hashes(html), got = scr.filter(x => /^'sha256-/.test(x));
  ok(want.length === got.length && want.every(h => got.includes(h)), 'empreintes des scripts à jour', 'lancer « node tests/csp.mjs » : avec une empreinte fausse, l\'app ne démarre pas');
  ok(!scr.some(x => /unsafe|^\*$|^https?:$|^'self'$/.test(x)), 'aucun script en ligne ni aucun site entier autorisés');
  const libs = [...html.matchAll(/\['(https:\/\/cdn\.jsdelivr\.net\/[^']+)', '(sha384-[^']+)'\]/g)].map(m => m[1]);
  ok(libs.length === 2 && libs.every(u => scr.includes(u)) && scr.filter(x => /^https:/.test(x)).length === 2, 'les deux scripts du lecteur, et eux seuls, sont autorisés chez jsdelivr');
  const js = scripts.map(m => m[2]).join('\n'), on = [...html.matchAll(/\son[a-z]+=(\\?["'])/g)];
  ok(!on.length, 'aucun code écrit dans une balise (onerror="…", onclick="…")', on.slice(0, 3).map(m => 'ligne ' + html.slice(0, m.index).split('\n').length).join(', ') + ' : le navigateur le refuserait');
  ok(!/\beval\(|new Function\(/.test(js), 'aucun code fabriqué à la volée (eval, new Function)');
  const sites = [...(/const SITES = \[([\s\S]*?)\];/.exec(read('worker.js')) || ['', ''])[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  const miss = sites.filter(s => !has(s) || !has('*.' + s)); ok(sites.length > 10 && !miss.length, 'les sites du Worker sont tous autorisés', miss.join(', '));
  // chaque adresse appelée par l'app : flux, relais, services
  const called = [...js.matchAll(/(?:=>|url:|alt:|OWN_PROXY =|WD_API =|const W =|\b(?:fetchT?|getText|getJSON)\()\s*[`']https?:\/\/([\w.-]+)/g)].map(m => m[1]);
  const okH = h => has(h) || con.some(c => c.startsWith('https://*.') && h.endsWith(c.slice(9)));
  const no = [...new Set(called)].filter(h => !okH(h)); ok(called.length > 20 && !no.length, 'toute adresse appelée par l\'app est autorisée', no.join(', '));
}

/* ---- index.html : balises ---- */
const VOID = new Set(['meta', 'link', 'br', 'img', 'input', 'hr', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);
const body = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script(\s[^>]*)?>[\s\S]*?<\/script>/g, '').replace(/<style(\s[^>]*)?>[\s\S]*?<\/style>/g, '');
const stack = [], bad = [];
for (const m of body.matchAll(/<(\/?)([a-zA-Z][\w-]*)\b[^>]*?(\/?)>/g)) {
  const [, close, t0, self] = m; const t = t0.toLowerCase();
  if (VOID.has(t) || self) continue;
  if (!close) stack.push(t);
  else if (stack[stack.length - 1] === t) stack.pop();
  else bad.push(`</${t}> alors que <${stack[stack.length - 1] || '—'}> est ouverte`);
}
ok(!stack.length && !bad.length, 'balises HTML équilibrées', [...bad.slice(0, 3), stack.length ? 'non fermées : ' + stack.join(', ') : ''].filter(Boolean).join(' ; '));

/* ---- manifeste ---- */
let man = null;
try { man = JSON.parse(read('manifest.webmanifest')); } catch (e) { }
ok(!!man, 'manifest.webmanifest est un JSON valide');
if (man) {
  ok(man.name === 'FANSIGHT' && man.short_name === 'FanSight', 'nom du manifeste (FANSIGHT, FanSight)', `${man.name} / ${man.short_name}`);
  ok(man.display === 'standalone' && man.start_url === './' && man.scope === './', 'manifeste : standalone, start_url et scope à ./');
  const icons = man.icons || [];
  ok(icons.some(i => i.sizes === '192x192') && icons.some(i => i.sizes === '512x512') && icons.some(i => /maskable/.test(i.purpose || '')), 'manifeste : icônes 192, 512 et maskable');
  for (const i of icons) {
    ok(!i.src.includes('/'), `icône du manifeste à la racine (${i.src})`, 'pas de dossier : l\'envoi depuis l\'iPad ne les crée pas');
    ok(existsSync(join(ROOT, i.src)), `icône du manifeste présente (${i.src})`);
  }
}

/* ---- index.html : liens vers le manifeste et les icônes ---- */
for (const m of html.matchAll(/<link[^>]+rel="(manifest|apple-touch-icon|icon)"[^>]*href="([^"]+)"/g)) {
  ok(existsSync(join(ROOT, m[2])), `fichier cité par index.html présent (${m[2]})`);
}

/* ---- service worker ---- */
const sw = read('sw.js');
const ex = /EXTRA_FILES\s*=\s*\[([^\]]*)\]/.exec(sw);
ok(!!ex, 'sw.js déclare EXTRA_FILES');
if (ex) for (const f of [...ex[1].matchAll(/'([^']+)'/g)].map(m => m[1])) ok(existsSync(join(ROOT, f)), `fichier gardé par sw.js présent (${f})`);
ok(/const V = '\d+\.\d+\.\d+'/.test(sw), 'sw.js a un numéro de version');

/* ---- règles du projet ---- */
const own = /const OWN_PROXY = '([^']*)'/.exec(html);
ok(!!own && /^https:\/\/[^/]+$/.test(own[1]), 'OWN_PROXY est une adresse https sans « / » final', own ? own[1] : 'absent');
ok(!/localStorage\.(?:get|set)Item\(\s*'fansight\./.test(html), 'les clés de stockage gardent le préfixe sifflet.');
ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(html.replace(/<script[\s\S]*?<\/script>/g, m => m.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''))), 'aucun emoji dans l\'app (icônes SVG uniquement)');
// une accolade de trop annule la règle qui suit, sans aucun message
const nivCss = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => { let n = 0; for (const c of m[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"]*"|'[^']*'/g, '')) { if (c === '{') n++; else if (c === '}' && --n < 0) return n; } return n; });
ok(nivCss.length > 0 && nivCss.every(n => n === 0), 'accolades des styles équilibrées', nivCss.join(', '));
const wr = read('wrangler.toml');
ok(/^name = "fansight-pwa"$/m.test(wr) && /^main = "worker.js"$/m.test(wr) && /^\[previews\]$/m.test(wr), 'wrangler.toml : nom, point d\'entrée et bloc [previews]');

/* ---- calendrier des suivis : le Worker reprend les noms de l'app (demande n° 72, partie 2) ---- */
{
  const wk = read('worker.js');
  const obj = (src, name) => { const m = new RegExp('const ' + name + ' = (\\{[\\s\\S]*?\\});\\n').exec(src); return m ? Function('return ' + m[1])() : null; };
  const arr = (src, name) => { const m = new RegExp('const ' + name + ' = (\\[[\\s\\S]*?\\]\\]);\\n').exec(src); return m ? Function('return ' + m[1])() : null; };
  // LEAGUES cite d'autres constantes (CDN…) : seuls le nom, le sport et le code d'ESPN de chaque ligne sont lus
  const lm = /const LEAGUES = \{([\s\S]*?)\n\};\n/.exec(html), L = {};
  for (const m of (lm ? lm[1] : '').matchAll(/^\s+'?([\w.-]+)'?:\s+\{ (?:\w+: (?:'[\w.]+'|\d+), )*name: (?:'((?:[^'\\]|\\.)+)'|"([^"]+)").*?sport: '(\w+)', lg: '([\w.-]+)'/gm)) L[m[1]] = { name: (m[2] || m[3]).replace(/\\(.)/g, '$1'), sport: m[4], lg: m[5] };
  const CL = obj(wk, 'CAL_LG') || {};
  const team = Object.values(L).filter(x => ['soccer', 'basketball', 'football', 'hockey', 'baseball', 'rugby'].includes(x.sport));
  const bad = team.filter(x => CL[x.lg] !== x.name).map(x => x.lg + ' : ' + CL[x.lg] + ' ≠ ' + x.name);
  ok(team.length > 30 && !bad.length, 'CAL_LG du Worker : le nom de l\'app pour chaque compétition des sports d\'équipe', bad.join(' ; '));
  const tv = obj(html, 'TV_FR') || {}, ctv = obj(wk, 'CAL_TV') || {};
  const badTv = Object.entries(tv).filter(([k, v]) => ctv[L[k] ? (L[k].sport === 'racing' || L[k].sport === 'mma' ? k : L[k].lg) : k] !== v).map(([k]) => k);
  ok(Object.keys(tv).length > 5 && !badTv.length, 'CAL_TV du Worker : les diffuseurs de TV_FR', badTv.join(', '));
  const g1 = arr(html, 'F1_GPN'), g2 = arr(wk, 'CAL_GP');
  ok(!!g1 && !!g2 && JSON.stringify(g1.map(([r, t]) => [String(r), t])) === JSON.stringify(g2.map(([r, t]) => [String(r), t])), 'CAL_GP du Worker : les noms des Grands Prix de F1_GPN');
  // le rugby : le Worker et l'app donnent les mêmes noms courts et écartent les mêmes numéros en double d'ESPN
  const ru = obj(html, 'RU_T') || {}, run = obj(wk, 'RUG_NM') || {}, t1 = obj(html, 'RU_TWIN'), t2 = obj(wk, 'RUG_TWIN');
  const badRu = [...new Set([...Object.keys(ru), ...Object.keys(run)])].filter(k => !ru[k] || (ru[k][1] || ru[k][0]) !== run[k]);
  ok(Object.keys(ru).length > 30 && !badRu.length, 'RUG_NM du Worker : les noms courts de RU_T', badRu.join(', '));
  ok(!!t1 && !!t2 && JSON.stringify(t1) === JSON.stringify(t2), 'RUG_TWIN du Worker : les numéros en double de RU_TWIN');
}

console.log(fails.length ? `\n${fails.length} vérification(s) en échec.` : '\nToutes les vérifications passent.');
process.exit(fails.length ? 1 : 0);
