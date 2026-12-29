/* Réseau des tests : toutes les requêtes de l'app sont servies depuis tests/fixtures/net,
   copies de vraies réponses enregistrées une fois (npm run fixtures). Aucun test ne dépend
   d'ESPN, des médias ni de l'heure : l'horloge est figée à l'heure de l'enregistrement.
   - site.api.espn.com : réponse enregistrée ; si ESPN n'envoyait pas l'autorisation CORS
     (liste des clubs, fiche d'un club), la requête directe échoue comme dans Safari.
   - Worker Cloudflare (OWN_PROXY) : réponse enregistrée pour l'adresse demandée.
   - Google Fonts : fichiers enregistrés (les mesures de mise en page en dépendent).
   - Logos ESPN : une image transparente de même usage (pas de réseau).
   - Tout le reste (proxies gratuits, médias en direct, images d'actus, lecteur) : coupé.
   Avec FS_RECORD=1, une réponse absente est demandée au vrai service puis enregistrée. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DIR = path.join(__dirname, '..', 'fixtures', 'net');
const INDEX = path.join(DIR, 'index.json');
export const META = path.join(__dirname, '..', 'fixtures', 'meta.json');
export const RECORD = process.env.FS_RECORD === '1';
const ORIGIN = 'https://yancey15793-sys.github.io';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

let index = null;
const load = () => index || (index = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, 'utf8')) : {});
const meta = () => JSON.parse(fs.readFileSync(META, 'utf8'));
const missing = new Set();

function save() {
  fs.mkdirSync(DIR, { recursive: true });
  const sorted = Object.fromEntries(Object.keys(index).sort().map(k => [k, index[k]]));
  fs.writeFileSync(INDEX, JSON.stringify(sorted, null, 1) + '\n');
}
function ext(type) { return /json/.test(type) ? '.json' : /xml|rss|atom/.test(type) ? '.xml' : /css/.test(type) ? '.css' : /font|woff/.test(type) ? '.woff2' : /html/.test(type) ? '.html' : '.bin'; }

// demande la vraie réponse avec curl (qui passe par le proxy de la machine et n'est pas refusé par ESPN)
function liveFetch(url, headers = {}) {
  const args = ['-s', '-L', '--max-time', '25', '-D', '-', '-A', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'];
  for (const [k, v] of Object.entries(headers)) args.push('-H', `${k}: ${v}`);
  let out;
  try { out = execFileSync('curl', [...args, url], { maxBuffer: 128e6 }); } catch (e) { return null; }
  // sépare les en-têtes (plusieurs blocs en cas de redirection ou de proxy) du corps
  let pos = 0, head = '';
  for (;;) {
    const i = out.indexOf('\r\n\r\n', pos); if (i < 0) break;
    const block = out.slice(pos, i).toString('latin1');
    if (!/^HTTP\//.test(block)) break;
    head = block; pos = i + 4;
    if (!/^HTTP\/\S+ (1\d\d|3\d\d)|Connection established/i.test(block)) break;
  }
  const status = +((/^HTTP\/\S+ (\d+)/.exec(head) || [])[1] || 0);
  const type = ((/^content-type:\s*(.+)$/im.exec(head) || [])[1] || '').trim();
  const cors = /^access-control-allow-origin:/im.test(head);
  return status ? { status, type, cors, body: out.slice(pos) } : null;
}

function record(key, live) {
  const f = crypto.createHash('sha1').update(key).digest('hex').slice(0, 16) + ext(live.type);
  fs.writeFileSync(path.join(DIR, f), live.body);
  index[key] = { f, status: live.status, type: live.type, cors: live.cors };
  save();
  return index[key];
}

async function serve(route, key, liveHeaders, opts = {}) {
  load();
  let e = index[key];
  if (!e && RECORD) { const live = liveFetch(opts.liveUrl || key, liveHeaders); if (live) e = record(key, live); }
  if (!e) { missing.add(key); return route.abort('failed'); }
  if (opts.needCors && !e.cors) return route.abort('failed'); // ce que voit Safari sans autorisation CORS
  const headers = { 'content-type': e.type || 'application/octet-stream', 'access-control-allow-origin': '*' };
  return route.fulfill({ status: e.status, headers, body: fs.readFileSync(path.join(DIR, e.f)) });
}

/* Installe le réseau figé et l'horloge figée sur un contexte Playwright. */
export async function setupNet(context, { offline = false } = {}) {
  const m = meta();
  await context.clock.setFixedTime(new Date(m.time));
  if (offline) {
    await context.route(/^https?:\/\/(?!localhost)/, r => r.abort('internetdisconnected'));
    return;
  }
  await context.route(/^https?:\/\/(?!localhost)/, r => r.abort('failed'));         // tout le reste : coupé
  await context.route(/^https:\/\/a\.espncdn\.com\//, r => r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: PNG }));
  await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, r => serve(r, r.request().url(), { 'User-Agent': r.request().headers()['user-agent'] || '' }));
  await context.route(/^https:\/\/site\.api\.espn\.com\//, r => serve(r, r.request().url(), {}, { needCors: true }));
  // « Ce jour-là » lit les saisons passées des clubs suivis quelques secondes après l'accueil : aucune ici, sauf dans ce-jour.spec.js
  await context.route(/^https:\/\/site\.api\.espn\.com\/.*[?&]fs-idx=1/, r => r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: '{"events":[]}' }));
  await context.route(/^https:\/\/fansight-pwa\.yancey15793\.workers\.dev\//, r => serve(r, r.request().url(), { Origin: ORIGIN }));
}
export const missingUrls = () => [...missing];
export const resetMissing = () => missing.clear();
export const fixtureTime = () => new Date(meta().time);
