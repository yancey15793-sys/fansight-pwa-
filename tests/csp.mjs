/* FanSight · empreintes de la politique de sécurité (CSP) d'index.html.
   La politique n'exécute que les scripts en ligne dont l'empreinte sha256 est écrite dans la balise
   <meta http-equiv="Content-Security-Policy">. Dès qu'un script change, son empreinte change : sans la nouvelle,
   le navigateur refuse le script et l'app ne démarre pas.
   - node tests/csp.mjs : recalcule les empreintes et les écrit dans index.html (à lancer après toute modification du JS).
   - static.mjs vérifie qu'elles sont justes, et la veille vérifie la page en ligne. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const META = /(<meta http-equiv="Content-Security-Policy" content=")([^"]*)(">)/;
// l'empreinte porte sur le texte exact entre <script> et </script> (fins de ligne lues en \n, comme le navigateur)
export const hashes = html => [...html.replace(/\r\n?/g, '\n').matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter(m => !/\bsrc=/.test(m[1] || ''))
  .map(m => `'sha256-${createHash('sha256').update(m[2], 'utf8').digest('base64')}'`);
/* la politique, directive par directive : { 'script-src': ["'sha256-…'", …], … } ; null si elle est absente */
export function policy(html) {
  const m = META.exec(html); if (!m) return null;
  return Object.fromEntries(m[2].split(';').map(d => d.trim().split(/\s+/)).filter(d => d[0]).map(([k, ...v]) => [k, v]));
}
/* la même page avec les bonnes empreintes */
export function stamp(html) {
  const p = policy(html); if (!p || !p['script-src']) throw new Error('politique de sécurité absente');
  p['script-src'] = [...hashes(html), ...p['script-src'].filter(x => !/^'sha(256|384|512)-/.test(x))];
  return html.replace(META, (_, a, b, c) => a + Object.entries(p).map(([k, v]) => [k, ...v].join(' ')).join('; ') + c);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = join(dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
  const old = readFileSync(f, 'utf8'), cur = stamp(old);
  if (cur !== old) writeFileSync(f, cur);
  console.log(cur === old ? 'Empreintes déjà justes.' : 'Empreintes mises à jour dans index.html.');
}
