# FANSIGHT — Audit technique et architectural (phase 0)

Audit du dépôt `yancey15793-sys/fansight-pwa-`, branche `main`, commit `12704ab` (fusion de la demande n° 13), le 20 décembre 2026.

Aucun fichier du dépôt n'a été modifié, ajouté ou supprimé pendant cet audit : `git status` est vide avant et après. Les essais ont tourné dans des fichiers à part, hors du dépôt.

## 0. Méthode et niveau de preuve

Chaque constat porte l'un de ces niveaux de preuve :

- **Exécuté :** reproduit en vrai, dans Chromium ou en ligne de commande, le 20 décembre 2026. Le résultat est donné tel quel.
- **Lu :** déduit de la lecture du code, sans exécution. C'est probable, mais pas démontré.
- **Non vérifié :** impossible à contrôler ici (Safari iOS, iPad réel, comptes Cloudflare). Il faudra le confirmer sur appareil.

Ce qui a été exécuté :

| Vérification | Commande | Résultat réel |
|---|---|---|
| Vérifications de base | `node tests/static.mjs` | 30 contrôles OK, « Toutes les vérifications passent » |
| Règles du Worker | `node tests/worker.test.mjs` | 25 contrôles OK |
| App dans Chromium (données figées) | `npx playwright test --trace off`, sortie hors du dépôt | 43 tests passés en 1,3 min, 0 échec |
| Veille quotidienne en ligne | API GitHub, 3 dernières exécutions de `canary.yml` | 18, 19 et 20 décembre : succès |
| Protection de `main` | `gh api …/rulesets` et `…/branches/main/protection` | `[]`, puis « Branch not protected » (404) |
| Injection par `strip()` | copie exacte de la fonction dans Chromium, avec un titre RSS piégé | le gestionnaire `onerror` s'est exécuté (`hitAfterStrip: 1`) |
| Lien `javascript:` | même méthode | gardé tel quel par `https()`. Avec `target=_blank`, aucun effet sur la page (`0`) ; sans `target`, il s'exécute (`2`) |
| Contrastes | calcul WCAG sur les jetons de couleur | voir F-09 |

Ce qui n'a pas été fait :

- `canary.mjs` n'a pas été relancé en local : le proxy de cet environnement refuse une partie des sites des flux. Les trois exécutions sur GitHub suffisent comme preuve de disponibilité.
- Aucun test sur WebKit ni sur un vrai iPhone.
- Le nombre exact de requêtes d'images que provoque `strip()` pendant une synchronisation n'a pas été compté. Seule la tentative de chargement est démontrée.
- Le module des premiers pas (`OB`) et le moteur de glisser (`DRAG`) ont été parcourus, mais pas relus ligne à ligne. Leurs comportements visibles sont couverts par `premiers-pas.spec.js`.

---

## 1. Carte de l'architecture actuelle

```
Dépôt (racine, aucun dossier côté app)
├── index.html              215 238 octets, 2 266 lignes : toute l'app
│   ├── <head>              méta Apple, manifeste, Google Fonts (Anton, Inter, Newsreader), pas de CSP
│   ├── <style> 19–597      jetons --bg/--s1/--s2/--tx/--mu/--ac/--red, vues, Liquid Glass (--lg-*, 13 backdrop-filter)
│   ├── HTML 598–624        conteneurs #app, #nav, #match, #page, #reader, #onb, #upd, feuille
│   └── <script> 625–2264   1 640 lignes, script classique, aucun module
│       ├── noyau           $, $$, esc 636, svg 669, catalogue LEAGUES 673 / TEAMS 685, sources 722–736
│       ├── stockage        KEY/DEF/S 744–758, sifflet.news, sifflet.proxy, sifflet.lteams
│       ├── réseau          OWN_PROXY/PROXIES 789, fetchT 799, getText 808, getJSON 823
│       ├── données ESPN    normTeam 850, normGame 862, loadDay 882, dayRetry 917, loadSummary 922, demoGames 930
│       ├── suivis          clubOf 954, masked 965
│       ├── actus           strip/https 972, parseFeed 975, parseEspnNews 997, syncNews 1005, demoNews 1038,
│       │                   newsFor 1054, TYPES 1060, stories 1070
│       ├── interface       UI 1092, renderNav, go, gStatus, mrow, briefLines, affiche, renderHome 1250
│       ├── catalogue dyn.  teamEntry 1308, ltStore 1325, loadLeagueTeams 1369
│       ├── coque           WIDE, fixLayout, homeSide, renderNews 1454, renderDisc 1484, renderMe 1509, openSheet 1525
│       ├── centre de match openMatch 1539, statsHTML, eventsHTML, leadersHTML, lineupHTML, playersHTML, renderMatch 1630
│       ├── lecteur         loadLibs 1667 (jsdelivr), openReader 1674
│       ├── premiers pas    OB 1707 et suivants
│       ├── pages           PG 1802, pgLoad 1837, teamPage 1911, leaguePage 1936, teamOverview 1954, seaInit 1997, renderPage 2070
│       ├── favoris         setFav 2075, moteur de glisser dragStart 2081
│       ├── événements      changeDay 2120, écoute unique des clics data-act 2124–2190
│       ├── mise à jour     codeSig/APP_SIG, checkUpdate 2210, applyUpdate 2229
│       └── démarrage       fonction auto-appelée 2241, minuteries 2252–2256
├── sw.js                   88 lignes, V = 0.3.2, caches fs-shell-0.3.2, fs-espn-v1, fs-static-v1
├── manifest.webmanifest    standalone, id/start_url/scope ./, 4 icônes
├── *.png                   5 icônes (1,4 à 6,3 Ko)
├── worker.js               69 lignes, proxy Cloudflare (liste ORIGINS et SITES)
├── wrangler.toml           nom fansight-pwa, [previews] vide
├── CLAUDE.md               49 962 octets, passation (en partie périmée, voir F-24)
├── DESIGN.md               17 586 octets
├── README.md               13 octets (« # Sifflet-pwa »)
├── .github/workflows       tests.yml (envoi sur main et demandes de fusion), canary.yml (cron 10:17 UTC)
└── tests/                  Playwright 1.63 (seule dépendance), 15 specs, support/, fixtures/net (106 fichiers, 11 Mo),
                            static.mjs, worker.test.mjs, canary.mjs
```

Services extérieurs :

| Service | Rôle | Passe par |
|---|---|---|
| GitHub Pages | hébergement de l'app | — |
| `site.api.espn.com` | scores, résumé de match, classements, calendriers, effectifs, ESPN News | en direct (CORS ouvert), sauf `teams` et `teams/{id}`, qui passent par les proxies |
| `a.espncdn.com` | logos et photos | en direct, gardé par le SW |
| 12 flux RSS (L'Équipe ×2, RMC, Foot Mercato, Basket USA, Basket Session, BBC, Guardian, The Athletic ×2, ESPN ×2), plus les flux BBC par club | actus | en direct, sinon le Worker, sinon 4 proxies gratuits |
| Worker Cloudflare `fansight-pwa` | proxy CORS limité à `SITES` | — |
| corsproxy.io, allorigins, codetabs, cors.eu.org | proxies de secours | — |
| jsdelivr | Readability 0.5.0 et DOMPurify 3.1.6, à la demande | — |
| Google Fonts | polices | — |

## 2. Inventaire des fonctionnalités

Légende :

- **Réelle, testée :** données réelles en production, et un test automatique la couvre sur données figées dans Chromium.
- **Réelle, non testée :** pas de test automatique.
- **Simulée :** données de démonstration.
- **Incomplète :** préparée, mais pas branchée.
- **Non vérifiée :** comportement propre à iOS, jamais contrôlé par un outil.

Les tests tournent sur Chromium seulement. « Testée » ne veut donc jamais dire « vérifiée sur Safari iOS ».

| Fonctionnalité | Statut | Preuve ou remarque |
|---|---|---|
| Scores du jour, 10 ligues ESPN | Réelle, testée | `tes-matchs`, `tous-les-matchs`, `scores` ; veille en ligne OK sur 3 jours |
| Direct rafraîchi toutes les 30 s (accueil, centre de match) | Réelle, non testée | minuteries 1547 et 2252 ; l'horloge des tests est figée |
| Barre des jours, préchargement J−1 et J+1 | Réelle, testée en partie | `demarrage` |
| Repli de démonstration avec badge « Démo » | Simulée, étiquetée | `demoGames`, `demoNews` ; `hors-ligne.spec` |
| Écran « Hors ligne » | Réelle, testée | `hors-ligne.spec` ; sur un Wi-Fi sans Internet, la démo s'affiche (limite connue) |
| Ligne grise « mis à jour il y a… » | Réelle, non testée de bout en bout | `staleLine`, `SWAT` |
| Tes matchs (un bloc, ordre des favoris) | Réelle, testée | `tes-matchs.spec` |
| Tous les matchs (compétitions repliées) | Réelle, testée | `tous-les-matchs.spec` |
| Briefing, À la une (`affiche`) | Réelle, non testée en détail | `demarrage` vérifie l'affichage seulement |
| Recherche de l'accueil | Réelle, non testée | re-rendu complet à chaque frappe (F-15) |
| Centre de match : foot (Résumé, Stats, Compos, Classement) et US (Résumé, Équipes, Joueurs NBA, Classement) | Réelle, testée en partie | `pages.spec`, `photos.spec` ; la compo de foot n'est pas vérifiée case par case |
| Mode sans spoiler, révéler | Réelle, testée | `scores.spec` |
| Actus : Pour toi, Récents, Ligues | Réelle, testée | `actus-vignettes`, `cartes-liste` |
| Types d'actus (Blessure, Transfert…) | Réelle, non testée | expressions régulières, aucun test de classement |
| Découvrir (`stories`, Jaccard 0,28) | Réelle, testée pour l'affichage | la qualité du regroupement n'est pas mesurée |
| Lecteur (Readability et DOMPurify) | Réelle, testée en partie | `cartes-liste` (bouton lisible) ; l'extraction réelle dépend des sites (captcha chez The Athletic) |
| Premiers pas (3 écrans, bac numéroté) | Réelle, testée | `premiers-pas.spec` |
| Favoris dans un ordre libre, glisser sur le rail et dans Mon espace | Réelle, non testée pour le glisser | aucun test du geste ; l'appui long de 450 ms n'est pas couvert |
| Pages club (Aperçu, Matchs, Classement, Effectif, Actus) | Réelle, testée | `pages.spec`, `photos.spec` |
| Pages ligue (calendrier au défilement, Classement, Actus, Équipes) | Réelle, testée en partie | `pages.spec` ; numérotation des journées reconstituée (voir CLAUDE.md) |
| Catalogue dynamique de tout club ESPN | Réelle, testée en partie | dépend des proxies pour `teams` |
| Historique des 3 saisons | Réelle, non testée | `pgHist` |
| Format 12 h / 24 h | Réelle, testée | `preferences.spec` |
| Alertes | Incomplète | interrupteurs grisés « Bientôt », aucune notification (il faudrait un serveur de push) |
| Sources activables dans Mon espace | Réelle, non testée | `S.off` |
| Remise à zéro | Réelle, incomplète | F-11 |
| Installation sur l'écran d'accueil (manifeste, icônes) | Réelle, non vérifiée sur iOS | `static.mjs` vérifie les fichiers, pas l'installation |
| Service worker, ouverture hors ligne | Réelle, testée dans Chromium | `service-worker.spec` ; sur iOS, non vérifiée |
| Barre « Nouvelle version disponible » | Réelle, testée | `mise-a-jour.spec` |
| Glisser du bord gauche (mode installé) | Non vérifiée | `edgeSwipe` actif seulement en `STANDALONE` |
| Geste retour, couches (`history.pushState`) | Réelle, non testée de façon systématique | `UI.skipPop` |
| Mise en page iPad 1 024 px, navigation verticale | Réelle, testée | `mise-en-page.spec` |
| Profil, synchronisation entre appareils | Absente | tout reste sur l'appareil |
| Formule 1, calendrier du mois, recherche dans Actus | Absentes | feuille de route |

## 3. Schéma des dépendances

```mermaid
graph TD
  subgraph Navigateur
    HTML[index.html : style + script unique]
    SW[sw.js]
    LS[(localStorage : sifflet.v1, sifflet.news, sifflet.proxy, sifflet.lteams)]
    CS[(Cache Storage : fs-shell, fs-espn, fs-static)]
  end
  HTML -->|enregistre| SW
  HTML <--> LS
  SW <--> CS
  HTML -->|fetch| ESPN[site.api.espn.com - API non officielle]
  HTML -->|getText| RSS[12 flux RSS + BBC par club]
  HTML -->|teams, teams/id, RSS en repli| WK[Worker Cloudflare fansight-pwa]
  HTML -->|dernier recours| FP[4 proxies gratuits]
  HTML -->|lecteur, à la demande, sans SRI| JSD[jsdelivr : Readability, DOMPurify]
  HTML --> GF[Google Fonts]
  HTML --> CDN[a.espncdn.com : logos, photos]
  WK --> RSS
  WK --> ESPN
  FP --> RSS
  FP --> ESPN
  CI[GitHub Actions : tests.yml, canary.yml] -->|Playwright 1.63| HTML
  CI --> WK
  CF[Workers Builds] -->|déploie à chaque envoi sur main| WK
  GP[GitHub Pages] -->|sert| HTML
  CARNET[Carnet, même origine yancey15793-sys.github.io] <-->|partage| LS
```

Dépendances qui comptent pour la sécurité et la régression :

- **Origine partagée.** FanSight, Carnet et les autres apps de `yancey15793-sys.github.io` partagent le même `localStorage`, le même Cache Storage et les mêmes droits. Carnet y range `carnet.groqKey`.
- **Tout passe par `index.html`.** Chaque vue relit les objets globaux `S`, `D`, `UI`, `PG`, `OB` et `DRAG`, sans interface entre eux.
- **`APP_SIG` dépend de la forme du fichier.** Il hache le texte des `<style>` et `<script>` en ligne. Tout découpage en fichiers externes casserait la détection de nouvelle version (F-22).

## 4. Carte des flux de données

```mermaid
sequenceDiagram
  participant B as Démarrage
  participant N as getText / getJSON
  participant E as ESPN
  participant P as Worker puis proxies gratuits
  participant D as D (mémoire)
  participant S as localStorage
  participant V as Vues (innerHTML)
  B->>S: lit sifflet.v1 dans S (Object.assign), sifflet.news dans D.news
  B->>V: renderNav, renderHome (cache des actus)
  B->>N: loadDay(aujourd'hui), puis J-1 et J+1
  N->>E: scoreboard x10 ligues (direct, SW réseau d'abord 5 s)
  E-->>D: normGame dans D.days[jour]
  D-->>V: renderHome
  B->>N: syncNews (4 en parallèle)
  N->>P: flux RSS (direct 9 s, Worker, 4 proxies)
  P-->>D: parseFeed (strip, https), dédoublonnage, 4 jours, 400 au plus
  D-->>S: sifflet.news (300 au plus)
  D-->>V: renderAll
  Note over V: un clic data-act ouvre match, page ou lecteur
  V->>N: loadSummary, pgLoad (teams/id par proxy), standings, schedule
  N-->>D: D.summary, D.team, D.stand, D.extra, D.lteams
  D-->>S: sifflet.lteams (7 jours), S.xteams (clubs hors catalogue)
```

Chemins par lesquels un contenu tiers arrive dans le DOM :

1. **Flux RSS.** `getText`, puis `parseFeed`, puis `strip()` (affectation `innerHTML` sur un élément détaché, F-01), puis `esc()` à l'affichage.
2. **Listes de clubs ESPN, via les proxies.** `teamEntry`, puis `col: '#' + t.color` sans contrôle, gardé dans `S.xteams`, puis inséré dans un `style="background:…"` sans échappement (F-02).
3. **Fiche d'un club ESPN, via les proxies.** `info.color` devient `'#' + info.color`, inséré dans `pgHeader` sans échappement (F-02).
4. **Articles.** `getText`, puis `DOMParser` (inerte), Readability et DOMPurify. Ce chemin est sain.
5. **Liens d'actus.** `n.link` passe par `https()` (seul le schéma `http` est réécrit), puis par `esc()`, puis dans `href` (F-03).
6. **Scores et matchs ESPN en direct.** `normTeam` contrôle la couleur avec `/^[0-9a-f]{6}$/i` (ligne 859), et le texte passe par `esc()`. Ce chemin est sain, à un détail près : `g.id` entre brut dans `data-id` (F-26).

## 5. Modèle de données actuel

### Catalogue (constantes, lignes 673 à 720)

- **`LEAGUES[k]`** : `{ name, col, abbr, sport, lg, sub, kw[], logo }`.
  - `k` vaut `pl`, `ll`, `l1`, `ucl`, `sa`, `bl`, `nba`, `nfl`, `mlb` ou `nhl`.
  - `sport` est le segment ESPN, `lg` son slug.
- **`TEAMS[k]`** : `{ name, fd, col, pc?, short?, abbr, l, espn, m[], kw[], logo, bbc?, thin?, x? }`.
  - 29 clubs de base, plus ceux de `S.xteams` réinjectés au chargement.
  - **Ids qui se répètent selon le sport :** `espn` n'est unique qu'à sport égal. Par exemple, `sas` (NBA) et `sf` (NFL) ont tous deux `25`, `bos` (NBA) et `bsx` (MLB) ont `2`, `mtl` et `nyy` ont `10`. `catClub` filtre bien par sport, mais tout nouveau code qui chercherait par `espn` seul se tromperait.
  - **Abréviation en double :** `bos` et `bsx` ont la même, `BOS`.
  - **Année de fondation :** `fd` a été écrite de mémoire et n'a pas été vérifiée (CLAUDE.md).
- **`SPORT_FR`, `SPORT_ORDER`, `LEAGUE_ORDER`, `awayFirst(g)`.**

### Préférences (`S`, `sifflet.v1`)

```
{ onboarded, fav: ['C:liv','L:nba',…],     // source de vérité de l'ordre
  clubs[], leagues[],                       // déduits de fav
  xteams{ cle: entrée TEAMS avec x:true },  // clubs hors catalogue (ex. xso367)
  spoiler{ cle: bool }, spo0, alerts{}, h12,
  read{ idActu: ts },                       // grossit sans fin (F-10)
  off{ idSource: bool }, lastVisit, briefRead }
```

Le chargement fait `Object.assign({}, DEF, parsed)`. Cette fusion est superficielle : pas de numéro de schéma, pas de contrôle de type (F-12).

### Données en mémoire (`D`, ligne 846)

`days{ymd: {games[], ko[], lAt{}, at, off}}`, `loading`, `news[]`, `src{}`, `newsAt`, `syncing`, `newsDemo`, `newsOff`, `summary{id: {j}}` (JSON ESPN brut), `extra{id: match}`, `team{lk:id: {at, info, games, roster, fail}}`, `stand{lk}`, `standY{lk:année}`, `lteams`, `lteamsErr`, `sea{lk}`.

### Match (`normGame`)

```
{ id, lk, sport, date (ms), state: 'pre'|'in'|'post', stName, short, clock, period,
  home, away: { id, name, short, abbr, logo, score (chaîne, '' si absent), winner, rec,
                lines[], lead{points,rebounds,assists}, col (hex sans '#') },
  venue, details[{kind, clock, team, who}], tv, demo? }
```

### Actu (`parseFeed` et `parseEspnNews`)

`{ id (hash djb2 sur 32 bits), src, title, desc, link, img, date (ms ou absente), lg?, sport?, demo? }`

### Incohérences relevées

1. **Couleur : quatre formats.**
   - Catalogue : `'#rrggbb'`.
   - `normTeam` : `rrggbb` sans dièse, contrôlé.
   - `teamEntry` : `'#' + t.color`, non contrôlé.
   - `teamPage` : `'#' + info.color`, non contrôlé.
2. **Score : texte, pas nombre.** Il est gardé en chaîne, puis comparé avec `+a.score`. Un score vide donne `0`, et la garde `a.score !== ''` est répétée à chaque endroit.
3. **Identité d'un club : trois façons de la déterminer.**
   - Clé de catalogue (`liv`).
   - Clé fabriquée `x` + sport + id (`xso367`).
   - Morceaux de nom (`m[]`) pour reconnaître les matchs.
4. **Pas de modèles propres aux tableaux du centre de match.** Le centre de match et les pages lisent directement le JSON ESPN brut (`D.summary[id].j`, `D.team[..].roster`). Le décodage est donc éparpillé dans chaque fonction de rendu.
5. **Pas de modèle de compétition ni de saison.** La saison est lue à la volée dans `standings.season`, le calendrier dans `leagues[0].calendar`. Il n'existe pas non plus de modèle d'athlète : les joueurs sont lus dans `roster`, `boxscore`, `leaders` et `rosters`, avec des champs différents à chaque fois.
6. **Pas de date pour certaines actus.** Ces actus n'expirent jamais (F-13).

---

## 6. Problèmes techniques

Gravité : Critique, Élevé, Modéré ou Faible. La preuve est notée Exécuté, Lu ou Non vérifié (section 0).

### Sécurité

**F-01 — Injection de code par les flux RSS dans `strip()`**

- **Fichier et emplacement :** `index.html:972` (`strip`), appelée par `parseFeed` (975) sur le titre et la description de chaque actu.
- **Problème :** `d.innerHTML = …` sur un `div` détaché. Le navigateur crée les éléments, et une `<img src=x onerror=…>` exécute son gestionnaire même si l'élément n'est jamais affiché. Le filtre ne retire que `<script>` et `<style>`. Preuve : exécuté. Un titre RSS en CDATA qui contient `<img src=x onerror=…>` a exécuté le code (`hitAfterStrip: 1`).
- **Conséquence :**
  - **Qui peut injecter :** n'importe quel flux parmi les 12, s'il est compromis. N'importe lequel des 4 proxies gratuits, qui peut réécrire la réponse à sa guise. Ou une interception réseau sur une source servie en `http:`.
  - **Ce que le code injecté peut faire :** tout ce que fait FanSight, sur l'origine `yancey15793-sys.github.io`. Il peut lire et modifier le `localStorage` de FanSight et celui de Carnet (`carnet.groqKey`, une clé d'API), réécrire les caches du service worker (persistance après rechargement) et afficher de faux contenus.
  - **Quand :** à chaque synchronisation, sans aucune action de l'utilisateur.
- **Gravité :** Critique.
- **Correction recommandée :**
  - Extraire le texte sans jamais créer d'éléments actifs : `new DOMParser().parseFromString(h, 'text/html').body.textContent`. Le document produit par `DOMParser` est inerte : pas d'exécution, pas de chargement.
  - Ou bien retirer les balises par expression régulière, puis décoder les entités.
  - Ajouter un test avec un flux piégé dans les données figées.

**F-02 — Couleurs ESPN non contrôlées insérées dans des attributs `style`, et gardées sur l'appareil**

- **Fichier et emplacement :** `index.html:1316` (`teamEntry` : `col: t.color ? '#' + t.color : …`). L'insertion se fait à 1200 (tuile du rail, `background:${X.col}`), 1863 et 1864 (`pgHeader`, `background:${o.hc}`, où `hc = '#' + info.color` à la ligne 1916, dans `teamPage`) et 1950 (`lrow`, `background:${col}`).
- **Problème :** `normTeam` (859) contrôle la couleur, mais pas ces trois chemins. Leurs sources (`teams?limit=200` et `teams/{id}`) n'ont pas de CORS : elles passent toujours par le Worker ou par les proxies gratuits. Une valeur du type `000"><img src=x onerror=…>` ferme l'attribut. Preuve : lu, pas exécuté.
- **Conséquence :** même portée que F-01, en pire. La valeur est gardée dans `S.xteams` et `sifflet.lteams`, donc le code se ré-exécute à chaque lancement, dès le rail de l'accueil, même une fois le proxy redevenu honnête.
- **Gravité :** Élevé. Il faut un proxy malveillant ou ESPN compromis, mais l'effet est persistant.
- **Correction recommandée :**
  - Une seule fonction `hexColor(v)`, qui applique la règle de la ligne 859, pour tous les chemins.
  - Contrôler aussi les entrées déjà gardées au chargement de `S.xteams` et `ltStore`.
  - Ajouter un test avec une couleur piégée.

**F-03 — Liens d'actus sans contrôle du schéma**

- **Fichier et emplacement :** `index.html:973` (`https`), et les insertions de `n.link` dans `href` (cartes, lecteur).
- **Problème :** `https()` ne fait que réécrire `http://`. Un lien `javascript:…` est gardé tel quel (exécuté). `esc()` ne protège pas un schéma. Dans Chromium, le lien ouvert avec `target=_blank rel=noopener` s'ouvre dans une page vierge sans accès à l'app (exécuté). Le même lien dans l'onglet courant s'exécute (exécuté). En mode installé sur iOS, le comportement n'a pas été vérifié.
- **Conséquence :** la portée est la même que F-01 si un lien finit par s'ouvrir dans la page. Aujourd'hui, ce risque est faible dans Chromium.
- **Gravité :** Modéré.
- **Correction recommandée :** analyser le lien avec `new URL()` et n'accepter que `https:` et `http:` (réécrit en `https:`). Sinon, pas de lien.

**F-04 — Proxies gratuits : contenu et confidentialité confiés à des tiers**

- **Fichier et emplacement :** `index.html:789–795` (`PROXIES`), `getText` 808.
- **Problème :** corsproxy.io, allorigins, codetabs et cors.eu.org n'ont ni contrat ni garantie. Ils voient les adresses demandées et peuvent modifier les réponses. `bestProxy` est gardé dans `sifflet.proxy` : un proxy gratuit peut devenir le chemin préféré.
- **Conséquence :** ils sont le vecteur principal de F-01 et F-02. Leur disponibilité est aléatoire.
- **Gravité :** Élevé, tant que F-01 et F-02 ne sont pas corrigés. Ensuite, Modéré.
- **Correction recommandée :**
  - Le Worker d'abord, pour tout ce que `SITES` couvre.
  - Les proxies gratuits seulement en dernier recours, et jamais pour `teams` et `teams/{id}`, que le Worker sert déjà.
  - Ne plus garder un proxy gratuit comme préféré.
  - Le retrait complet est une décision du propriétaire (règle 3 de la mission).

**F-05 — Origine partagée avec Carnet et les autres apps**

- **Fichier et emplacement :** hébergement (`yancey15793-sys.github.io/<dépôt>/`).
- **Problème :** toutes les apps du compte GitHub Pages partagent l'origine, donc le `localStorage`, le Cache Storage et les droits. C'est vérifié : Carnet répond en ligne et range `carnet.groqKey` dans `localStorage`.
- **Conséquence :** une faille dans une seule app expose toutes les autres. Une app peut aussi effacer ou écraser par erreur les clés d'une autre.
- **Gravité :** Élevé.
- **Correction recommandée :**
  - À court terme : corriger F-01 et F-02.
  - À moyen terme : un domaine propre (par exemple `fansight.fr`, qui semblait libre) en domaine personnalisé GitHub Pages. L'origine serait alors isolée.
  - Une migration de l'origine fait perdre le `localStorage`. Il faudra prévoir un export et un import des suivis (voir la proposition).

**F-06 — Scripts du lecteur chargés sans contrôle d'intégrité**

- **Fichier et emplacement :** `index.html:1667` (`loadLibs`, balise `<script>` créée vers jsdelivr).
- **Problème :** les versions sont fixées (0.5.0, 3.1.6), mais il n'y a pas d'attribut `integrity`. Preuve : lu.
- **Conséquence :** si jsdelivr est compromis, ou si le paquet est republié, le code s'exécute avec tous les droits de l'origine, et la protection du lecteur (DOMPurify) peut tomber.
- **Gravité :** Modéré.
- **Correction recommandée :** `s.integrity = 'sha384-…'` et `s.crossOrigin = 'anonymous'`, avec les empreintes calculées une fois.

**F-07 — Aucune politique de sécurité du contenu (CSP)**

- **Fichier et emplacement :** `<head>` d'`index.html`.
- **Problème :** aucune balise `Content-Security-Policy`. Preuve : lu.
- **Conséquence :** rien ne limite l'effet d'une injection (F-01, F-02) : pas de blocage des gestionnaires en ligne ni de l'exfiltration.
- **Gravité :** Modéré.
- **Correction recommandée :** une CSP en `<meta>`, ajoutée après F-01 et F-02 :
  - `script-src` avec l'empreinte du script en ligne et jsdelivr ;
  - `connect-src` limité aux hôtes connus ;
  - `img-src https: data:` ;
  - `object-src 'none'` ;
  - `base-uri 'none'`.
  Attention : l'empreinte du script change à chaque modification, ce qui impose une étape de calcul (voir la proposition, phase 4).

**F-08 — Worker : contrôle d'origine contournable, et limites absentes**

- **Fichier et emplacement :** `worker.js`, liste `ORIGINS`, motif `localhost`, absence de plafond de taille.
- **Problème :** l'en-tête `Origin` n'est contrôlé que par les navigateurs. Un script (curl) peut l'imiter et utiliser le Worker comme proxy ouvert vers `SITES`. `localhost` est accepté en production. Aucune taille maximale de réponse. Les cibles `http:` sont acceptées. Preuve : lu. Les 25 tests du Worker vérifient les règles écrites, pas ces abus.
- **Conséquence :**
  - Le quota gratuit (100 000 requêtes par jour) peut être consommé par un tiers, et l'app perd alors son proxy.
  - Une page servie en `http:` peut être modifiée en route.
- **Gravité :** Modéré.
- **Correction recommandée :**
  - Une règle de limitation de débit Cloudflare (réglage du compte, à faire par Yancey).
  - Un plafond de taille, par exemple 3 Mo.
  - `https:` seulement, sauf exception justifiée.
  - `localhost` réservé aux aperçus, par variable d'environnement.

### Fiabilité et données

**F-09 — Contraste du gris secondaire sur la surface haute**

- **Fichier et emplacement :** jetons `--mu: #8e8e92` sur `--s2: #2a2b2e` (`<style>`).
- **Problème :** contraste calculé : 4,34:1. C'est sous le seuil WCAG AA de 4,5:1 pour le texte courant. Sur `--bg`, c'est 6,07:1, et sur `--s1`, 5,23:1. Preuve : exécuté (calcul). Les endroits précis où `--mu` est posé sur `--s2` n'ont pas été recensés.
- **Conséquence :** lisibilité réduite pour les petits textes gris sur les surfaces hautes.
- **Gravité :** Faible.
- **Correction recommandée :** recenser ces endroits. Toute nouvelle valeur demande la permission de Yancey (règle de CLAUDE.md).

**F-10 — `S.read` grossit sans fin**

- **Fichier et emplacement :** `index.html:1676`, `2172` (ajouts seulement).
- **Problème :** chaque actu lue ajoute une entrée, jamais retirée. Preuve : lu.
- **Conséquence :** `sifflet.v1` grossit pendant des mois. Chaque `save()` sérialise l'objet entier. À terme, on risque le quota du `localStorage` (environ 5 Mo par origine, partagés avec Carnet, F-05). `save()` avale l'erreur, donc les préférences cesseraient d'être enregistrées sans aucun signal.
- **Gravité :** Modéré.
- **Correction recommandée :** au chargement, retirer les entrées de plus de 7 jours (les actus n'en vivent que 4).

**F-11 — Remise à zéro incomplète**

- **Fichier et emplacement :** action `reset` (`index.html:2196`).
- **Problème :** elle n'efface que `sifflet.v1` et `sifflet.news`, et laisse `sifflet.proxy`, `sifflet.lteams` et les caches du service worker. Preuve : lu.
- **Conséquence :** après une remise à zéro, l'app garde un proxy préféré et des listes de clubs qui peuvent être périmées, voire piégées (F-02).
- **Gravité :** Faible.
- **Correction recommandée :** effacer toutes les clés `sifflet.*` (et seulement elles, à cause de F-05) et les caches `fs-*`.

**F-12 — Préférences chargées sans schéma ni contrôle de type**

- **Fichier et emplacement :** `index.html:750`.
- **Problème :** `Object.assign({}, DEF, v)` est une fusion superficielle, sans numéro de version. Une valeur d'un mauvais type (par exemple `fav` qui n'est pas un tableau, à la suite d'un ancien format ou d'une écriture par une autre app de l'origine) passe telle quelle. Preuve : lu.
- **Conséquence :** une exception au démarrage peut laisser un écran vide, que seule une remise à zéro manuelle répare, et l'utilisateur n'y a pas accès si le rendu plante.
- **Gravité :** Modéré.
- **Correction recommandée :** une fonction `normalizePrefs(v)` qui contrôle chaque champ et ajoute `v: 1`, plus un test avec un stockage corrompu.

**F-13 — Actus sans date jamais expirées, et identifiants à collision possible**

- **Fichier et emplacement :** `index.html:1030` (filtre `!n.date || …`) et `hash` 971.
- **Problème :**
  - Une actu sans date échappe au filtre des 4 jours et se classe en dernier.
  - L'identifiant est un hachage sur 32 bits : deux actus différentes peuvent recevoir le même, et la seconde est alors écartée au dédoublonnage.
  - Preuve : lu.
- **Conséquence :** des actus anciennes peuvent rester affichées. Une perte d'actu reste rare mais silencieuse.
- **Gravité :** Faible.
- **Correction recommandée :** dater ces actus au moment de leur première réception, et construire l'identifiant à partir du lien normalisé.

**F-14 — Latence au pire de `getText`, et synchronisation qui peut rester bloquée**

- **Fichier et emplacement :** `index.html:808` (`getText`) et `syncNews` 1005–1034.
- **Problème :**
  - Six tentatives en série (direct, Worker, 4 proxies), avec 8 à 9 s de délai chacune : environ 50 s au pire par adresse. Avec 4 requêtes en parallèle et 12 à 20 sources, une synchronisation sur un mauvais réseau peut durer plusieurs minutes.
  - `D.syncing = false` n'est pas dans un `finally`. Une exception dans le dédoublonnage (un titre absent, par exemple) bloquerait toute synchronisation jusqu'au prochain lancement.
  - Preuve : lu.
- **Conséquence :** la ligne « Synchronisation… » reste longtemps affichée, la batterie et les données mobiles s'usent. Dans le cas rare d'une exception, plus aucune actu n'arrive.
- **Gravité :** Modéré.
- **Correction recommandée :**
  - Un budget global par synchronisation, par exemple 25 s, avec `AbortController`.
  - Pas de proxy gratuit quand le Worker a répondu par une erreur réelle (4xx).
  - `try/finally` autour du corps de `syncNews`.

**F-15 — Chargement d'images à chaque synchronisation par `strip()`**

- **Fichier et emplacement :** `index.html:972`.
- **Problème :** c'est le même mécanisme que F-01. Chaque `<img>` présente dans une description est téléchargée. Les données figées en contiennent 50, 50, 48 et 30 dans quatre flux. Preuve : la tentative de chargement est exécutée (l'`onerror` a tiré), le nombre de requêtes n'est pas mesuré.
- **Conséquence :** environ 180 téléchargements d'images toutes les 10 minutes, en arrière-plan, que l'app n'affiche jamais. Données mobiles et vie privée : les hôtes des images voient l'adresse IP.
- **Gravité :** Modéré.
- **Correction recommandée :** elle est réglée par la correction de F-01.

**F-16 — Dépendance à l'API non officielle d'ESPN**

- **Fichier et emplacement :** `index.html` (`loadDay`, `loadSummary`, `pgLoad`, `seaInit`), `canary.mjs`.
- **Problème :** il n'y a ni contrat ni version, et le format peut changer sans prévenir. ESPN refuse déjà l'agent « HeadlessChrome ». Les logos et les photos posent aussi une question de licence pour un lancement public. Preuve : la veille a réussi les 18, 19 et 20 décembre (exécuté).
- **Conséquence :** une panne totale des scores est possible. La démo étiquetée prend alors le relais.
- **Gravité :** Élevé pour la pérennité du produit, Faible pour le code (le repli existe déjà).
- **Correction recommandée :**
  - Isoler tout le décodage ESPN dans des adaptateurs (voir la proposition), pour qu'un changement de format ou de fournisseur ne touche qu'eux.
  - Garder la veille.
  - Le choix d'un fournisseur sous licence avant le lancement est une décision du propriétaire.

### PWA

**F-17 — Manifeste et icônes jamais rafraîchis**

- **Fichier et emplacement :** `sw.js`, branche des requêtes de même origine hors navigation (copie gardée d'abord, `ignoreSearch`).
- **Problème :** `manifest.webmanifest` et les icônes ne sont rechargés que si `V` change. Preuve : lu.
- **Conséquence :** si l'on modifie le manifeste ou une icône sans changer `V`, aucun appareil déjà installé ne voit le changement.
- **Gravité :** Faible.
- **Correction recommandée :** servir la copie gardée, puis la mettre à jour en arrière-plan, pour ces fichiers. Ou faire vérifier par `static.mjs` que `V` change quand ces fichiers changent.

**F-18 — Comportement iOS non vérifié**

- **Fichier et emplacement :** l'ensemble (`sw.js`, `edgeSwipe`, `STANDALONE`, stockage).
- **Problème :** les tests tournent sur Chromium seulement. Plusieurs comportements n'ont jamais été contrôlés par un outil :
  - Safari efface le stockage d'un site non installé après 7 jours sans visite.
  - Le service worker n'y est pas toujours réveillé de la même façon.
  - Le geste du bord, le clavier, la zone sûre en mode installé.
  - Le lien `javascript:` en mode installé (F-03).
  - Preuve : non vérifié.
- **Conséquence :** les régressions propres à Safari, l'appareil principal de Yancey, ne sont découvertes qu'à la main.
- **Gravité :** Modéré.
- **Correction recommandée :**
  - Ajouter un projet WebKit à Playwright. WebKit est fourni par Playwright, sans nouvelle dépendance npm, mais il faut l'installer et l'accord de Yancey.
  - Une liste de contrôle manuelle sur iPhone et iPad (proposition, section 11).

**F-19 — Wi-Fi sans accès à Internet**

- **Fichier et emplacement :** `loadDay`, `syncNews` (`navigator.onLine`).
- **Problème :** limite connue, notée dans CLAUDE.md. Sur un réseau captif, le téléphone se croit en ligne et la démo s'affiche.
- **Gravité :** Faible.
- **Correction recommandée :** après un échec, afficher « Hors ligne » quand toutes les requêtes ont échoué par délai dépassé plutôt que par une réponse.

### Architecture, performance, accessibilité, documentation

**F-20 — Un seul fichier de 215 Ko et 6 objets d'état globaux**

- **Fichier et emplacement :** `index.html` (script de 1 640 lignes, lignes très longues : jusqu'à plus de 300 caractères).
- **Problème :** aucune frontière entre les couches. Le rendu lit le JSON ESPN brut, et la même fonction décode, filtre et produit du HTML. `S`, `D`, `UI`, `PG`, `OB` et `DRAG` sont modifiés de partout. Les sources `src/` et `build.py` décrites dans CLAUDE.md n'existent plus.
- **Conséquence :**
  - Chaque modification peut toucher une vue éloignée. Les 43 tests limitent ce risque, mais les relectures sont difficiles.
  - Un correctif de sécurité doit être répété à chaque endroit, comme le montre F-02 : un même contrôle existe à un endroit et manque à trois autres.
- **Gravité :** Modéré.
- **Correction recommandée :** découper par couches, progressivement, sans changer de technologie (proposition, sections 9 et 10).

**F-21 — Rendu complet en `innerHTML` à chaque changement**

- **Fichier et emplacement :** `renderHome`, `renderNews`, `renderDisc`, `renderPage`, `renderMatch`. L'accueil est entièrement redessiné à chaque frappe dans la recherche, et toutes les 30 s pendant un direct.
- **Problème :** chaque mise à jour recrée tout le DOM d'une vue. Preuve : lu. Le coût sur un vieil iPhone n'est pas mesuré.
- **Conséquence :** saccades possibles, perte de l'état local (focus, sélection) et travail inutile pour la batterie.
- **Gravité :** Modéré.
- **Correction recommandée :**
  - Mesurer d'abord (budget de temps de rendu dans un test).
  - Puis un délai de 150 ms sur la recherche, et des mises à jour ciblées des scores en direct (remplacer le texte d'un score plutôt que toute la vue).

**F-22 — Détection de nouvelle version liée au code en ligne**

- **Fichier et emplacement :** `codeSig`, `APP_SIG`, `checkUpdate` 2210.
- **Problème :** l'empreinte ne couvre que les `<style>` et `<script>` en ligne. Tout code déplacé dans un fichier externe sortirait de la détection. Preuve : lu.
- **Conséquence :** c'est un piège pour toute modularisation (F-20) : sans adaptation, les utilisateurs ne seraient plus prévenus des nouvelles versions.
- **Gravité :** Modéré, en tant que risque de régression.
- **Correction recommandée :** si le code est découpé, une empreinte de version écrite dans `index.html` et vérifiée par `static.mjs`.

**F-23 — Accessibilité : focus, imbrication, annonces**

- **Fichier et emplacement :** `openMatch` 1539, `pgPush`, `openReader` 1674, `openSheet` 1525, `obRender`, ainsi que `mrow` (« Révéler ») et `outline:0` à la ligne 131 du CSS.
- **Problème :**
  - Il n'y a qu'un seul appel à `focus()` dans tout le fichier. À l'ouverture d'une couche (match, page, lecteur, feuille), le focus reste derrière, rien ne le retient dans la couche, et il ne revient pas au déclencheur à la fermeture.
  - Un `<span role="button">` « Révéler » est imbriqué dans un `<button class="mrow">` (imbrication interdite d'éléments interactifs), et des `div` sont placés dans des `button`.
  - Les scores en direct ne sont pas annoncés (aucune région `aria-live` sur les scores ; un seul `role="status"`).
  - Points positifs : `lang="fr"`, environ 70 attributs `aria-*`, et une règle `:focus-visible` à la ligne 36.
  - Preuve : lu. Aucun test VoiceOver.
- **Conséquence :** navigation au clavier et avec VoiceOver difficile ou impossible dans les couches. Le bouton imbriqué a un comportement imprévisible selon le lecteur d'écran.
- **Gravité :** Modéré.
- **Correction recommandée :**
  - Une fonction commune de couche, qui pose `inert` sur l'arrière-plan, place le focus sur le titre et le rend au déclencheur.
  - Sortir « Révéler » du bouton de ligne.
  - Tester ensuite avec VoiceOver sur iPhone.

**F-24 — Documentation périmée ou fausse**

- **Fichier et emplacement :**
  - `README.md` : « # Sifflet-pwa ».
  - `CLAUDE.md` §6 : le titre parle de `sifflet.html` en version 0.1, de `src/` et de `build.py`, et `loadDay` y est décrite « pour les 7 ligues » au lieu de 10.
  - `CLAUDE.md` §8 : « une règle du dépôt l'exige avant toute fusion dans `main` ».
- **Problème :** la dernière affirmation est fausse. `gh api …/rulesets` renvoie `[]`, et `main` répond « Branch not protected » (exécuté).
- **Conséquence :**
  - Une fusion avec des tests en échec est possible aujourd'hui, alors que la passation affirme le contraire.
  - Toute personne (ou tout agent) qui lit CLAUDE.md part d'une architecture fausse.
- **Gravité :** Modéré pour la règle de fusion, Faible pour le reste.
- **Correction recommandée :**
  - Yancey crée la règle dans Settings, Rules (travail `tests` obligatoire). Claude n'a pas ce droit.
  - Mettre à jour CLAUDE.md §6 et §8, et le README.

**F-25 — Tests : Chromium seulement, et aucun test unitaire des fonctions de données**

- **Fichier et emplacement :** `tests/playwright.config.js`, `tests/e2e/*`.
- **Problème :**
  - Pas de projet WebKit.
  - Aucun test direct de `parseFeed`, `normGame`, `stories`, `typeOf`, `masked`, `clubOf` ou de la numérotation des journées.
  - Aucun test de sécurité (contenus piégés), du glisser, des minuteries ou d'un stockage corrompu.
  - `retries: 0` : bien, car pas de tests masqués.
  - Les données figées pèsent 11 Mo.
  - Preuve : lu.
- **Conséquence :** les régressions de décodage ne sont vues qu'à travers l'affichage, et celles de Safari pas du tout.
- **Gravité :** Modéré.
- **Correction recommandée :** des tests unitaires sans nouvelle dépendance. Les `const` de premier niveau d'un script classique sont visibles depuis `page.evaluate`, donc on peut appeler `parseFeed(xml, src)` directement dans la page de test. Ajouter WebKit avec l'accord de Yancey.

**F-26 — Identifiants ESPN insérés sans échappement**

- **Fichier et emplacement :** `data-id="${g.id}"` (`mrow`, `teamMatchRow`, le bouton « Révéler » de `renderMatch`).
- **Problème :** l'identifiant vient d'ESPN (scoreboard en direct, mais calendrier via `normGame`, éventuellement par proxy). Il n'est pas passé dans `esc()`. Preuve : lu.
- **Conséquence :** faible, car un identifiant numérique est attendu. C'est toutefois le même défaut que F-02 si une réponse est falsifiée.
- **Gravité :** Faible.
- **Correction recommandée :** `esc(g.id)`, ou contrôler `/^\d+$/` dans `normGame`.

**F-27 — Google Fonts et contenus tiers : vie privée et licence**

- **Fichier et emplacement :** `<head>` (Google Fonts), le lecteur (texte intégral des articles des médias), les photos et logos ESPN.
- **Problème :**
  - Le chargement des polices depuis Google transmet l'adresse IP. En Allemagne, un tribunal l'a jugé contraire au RGPD en 2022.
  - Le lecteur reproduit des articles entiers, protégés par le droit d'auteur.
  - Preuve : lu. Ce n'est pas un avis juridique.
- **Conséquence :** risque juridique au lancement public dans l'Union européenne (la Guadeloupe en fait partie).
- **Gravité :** Modéré, pour le lancement.
- **Correction recommandée :**
  - Héberger les polices avec l'app (c'est le même fournisseur, sans changer de technologie).
  - Une décision produit sur le lecteur (résumé et lien plutôt que texte intégral), à prendre avec un juriste.

**F-28 — Liquid Glass : coût de rendu non mesuré**

- **Fichier et emplacement :** bloc Liquid Glass à la fin du `<style>`, 13 `backdrop-filter`, dont les en-têtes fixes et la capsule, présents en permanence.
- **Problème :** un flou d'arrière-plan sur des éléments fixes est recalculé à chaque image du défilement. Preuve : non mesuré.
- **Conséquence :** saccades possibles sur les iPhone anciens.
- **Gravité :** Faible.
- **Correction recommandée :** mesurer sur un appareil ancien ; prévoir un repli `@media (prefers-reduced-transparency)` quand Safari le gère. Toute modification de valeur demande l'accord de Yancey.

## 7. Dette technique priorisée

L'ordre combine la gravité, le coût et le risque de régression. La taille est estimée en patchs ciblés.

| Rang | Dette | Constats | Gravité | Taille | Risque de régression |
|---|---|---|---|---|---|
| 1 | Contenu tiers dans le DOM : `strip()`, couleurs, liens, ids | F-01, F-02, F-03, F-15, F-26 | Critique | petite (4 fonctions, environ 30 lignes) | faible, si les tests de rendu des actus et du rail passent |
| 2 | Règle de fusion absente, passation fausse | F-24 | Modéré | réglage du dépôt et texte | nul |
| 3 | Stockage : schéma, élagage de `read`, remise à zéro | F-10, F-11, F-12 | Modéré | petite | moyen : les suivis des utilisateurs sont en jeu, il faut un test de migration |
| 4 | Réseau : budget de synchronisation, `finally`, place des proxies gratuits | F-04, F-14 | Élevé, puis Modéré | moyenne | moyen : les sources qui ne passent que par un proxy gratuit pourraient disparaître (à mesurer avec la veille) |
| 5 | Tests : unitaires dans la page, contenus piégés, WebKit | F-25, F-18 | Modéré | moyenne | nul pour l'app |
| 6 | Intégrité et CSP | F-06, F-07 | Modéré | petite pour l'intégrité, moyenne pour la CSP | moyen pour la CSP (une ressource oubliée est bloquée) |
| 7 | Worker : débit, taille, https, localhost | F-08 | Modéré | petite, plus un réglage Cloudflare | faible (25 tests existants) |
| 8 | Accessibilité des couches | F-23 | Modéré | moyenne | moyen (retour iOS, `UI.skipPop`) |
| 9 | Couche d'adaptateurs ESPN et RSS, modèles canoniques | F-16, F-20, section 5 | Modéré | grande, progressive | élevé si c'est fait d'un bloc, faible fonction par fonction |
| 10 | Rendu ciblé et recherche différée | F-21 | Modéré | moyenne | moyen |
| 11 | Origine propre (domaine) | F-05 | Élevé | réglage, plus export et import des suivis | élevé (perte du stockage sans migration) |
| 12 | Polices hébergées, décision sur le lecteur et la licence ESPN | F-27, F-16 | Modéré | petite pour les polices, décision produit pour le reste | faible |
| 13 | Petits défauts : actus sans date, `V` du SW, contraste, Wi-Fi captif, coût du verre | F-09, F-13, F-17, F-19, F-28 | Faible | petite | faible |

## 8. Risques de régression

Zones fragiles, ce qui les protège aujourd'hui, et ce qui manque :

| Zone | Pourquoi elle est fragile | Protection actuelle | Ce qui manque |
|---|---|---|---|
| Clés `sifflet.*` et forme de `S` | les suivis de chaque utilisateur, sans serveur de secours | `static.mjs` vérifie le préfixe | un test de chargement d'anciens formats et d'un stockage corrompu |
| `fav` et l'ordre libre (`setFav`, rail, Mon espace, premiers pas) | trois interfaces écrivent le même ordre | `premiers-pas.spec`, `tes-matchs.spec` | un test du glisser |
| Couches et retour (`UI.layers`, `UI.skipPop`, `history`) | course entre `popstate` et fermeture manuelle ; geste iOS | partiel (`pages.spec`) | WebKit et une liste manuelle sur iPhone |
| Décodage ESPN (classement, calendrier, journées) | format variable selon les ligues, champs optionnels | données figées, veille quotidienne | tests unitaires par ligue |
| `getText` et le choix du proxy | ordre des tentatives, `bestProxy` gardé | aucun test de la cascade dans l'app | un test qui coupe le direct, le Worker, puis chaque proxy |
| Service worker (version `V`, liste des fichiers) | une erreur de version garde une ancienne coque | `service-worker.spec`, `static.mjs` | un test de passage d'une version à l'autre |
| Détection de nouvelle version (`APP_SIG`) | liée au code en ligne (F-22) | `mise-a-jour.spec` | rien tant que le fichier reste unique |
| Mise en page de 320 à 1 024 px, noms jamais rognés | règle de CLAUDE.md ; noms ESPN longs | `mise-en-page.spec` (12 noms les plus longs) | le chevauchement nom et bilan à 320 px, connu et non corrigé |
| Worker en production | redéployé à chaque envoi sur `main` | 25 tests, aperçu par demande de fusion | un test de bout en bout sur l'aperçu dans le travail CI |
| Fusion dans `main` | aucune règle ne bloque (F-24) | discipline seulement | la règle du dépôt |

Ce qu'il ne faut pas toucher sans une étape dédiée et un test préalable :

- les noms des clés de stockage ;
- `OWN_PROXY` ;
- le nom du Worker ;
- `start_url`, `scope` et `id` du manifeste ;
- le préfixe des caches du SW ;
- la structure `.vfix`, `.vin` et `.vspace` ;
- l'écoute unique `data-act`.
