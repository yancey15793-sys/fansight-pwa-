# FANSIGHT — Proposition d'architecture cible et plan de migration

Ce document fait suite à `FANSIGHT_AUDIT.md`, au même commit : `main`, `12704ab`, le 20 décembre 2026. Les références F-xx renvoient aux constats de l'audit.

Rien n'est mis en œuvre. Chaque phase attend la validation explicite de Yancey, et suit l'ordre de CLAUDE.md : proposition, prototype quand il y a un effet visible, puis intégration par patchs ciblés.

## Contraintes retenues

Elles viennent de la mission et de CLAUDE.md :

- **Technologies inchangées :** vanilla JS, GitHub Pages, Worker Cloudflare, ESPN, flux RSS, Playwright pour les tests.
- **Dépendances :** aucune dépendance npm ajoutée sans accord. Aucune étape de construction imposée : l'app doit pouvoir rester servie telle quelle.
- **Données des utilisateurs :** les clés `sifflet.*`, `OWN_PROXY`, le nom du Worker et l'`id` du manifeste restent intacts.
- **Interface :** aucune valeur CSS ou HTML existante n'est changée sans permission. Les phases ci-dessous n'ont pas d'effet visible, sauf mention contraire.
- **Fichiers :** tout reste à la racine (Yancey envoie parfois depuis l'iPad).

## 9. Architecture cible

### Principe

Le principe est de garder un seul `index.html` aussi longtemps que c'est utile, mais d'y tracer des frontières nettes. Chaque couche ne parle qu'à celle d'en dessous, et le contenu tiers n'atteint le DOM qu'à travers une seule porte.

```
┌──────────────────────────────────────────────────────────────────┐
│ 6. Coque          nav, couches (layerOpen/Close + focus), history,│
│                   écoute data-act, minuteries, démarrage, mise à jour
├──────────────────────────────────────────────────────────────────┤
│ 5. Vues           renderHome, renderNews, renderDisc, renderMe,   │
│                   renderMatch, renderPage, OB : ne lisent que     │
│                   des modèles, jamais du JSON ESPN brut           │
├──────────────────────────────────────────────────────────────────┤
│ 4. Sélecteurs     followed, favRank, newsFor, masked, stories,    │
│                   typeOf : fonctions pures, testables             │
├──────────────────────────────────────────────────────────────────┤
│ 3. Magasins       Prefs (S, avec schéma et version), Cache (D),   │
│                   persistance sifflet.* : une seule porte d'écriture
├──────────────────────────────────────────────────────────────────┤
│ 2. Modèles        Competition, Season, Team, Athlete, Event,      │
│                   EventDetail, Standing, NewsItem, Source         │
├──────────────────────────────────────────────────────────────────┤
│ 1. Adaptateurs    espn.scoreboard, espn.summary, espn.team,       │
│                   espn.standings, espn.calendar, espn.news,       │
│                   rss.parse : JSON/XML brut vers modèles,         │
│                   avec contrôle de chaque champ                   │
├──────────────────────────────────────────────────────────────────┤
│ 0. Réseau         net.get(url, politique) : direct, Worker,       │
│                   repli, budget global, AbortController ;         │
│                   sw.js ; worker.js                               │
└──────────────────────────────────────────────────────────────────┘
Transversal : safe.* (text, url, color, id) est la seule porte entre une donnée tierce et le HTML.
```

### La porte `safe`

Quatre fonctions, utilisées partout et testées une fois :

- **`safe.text(html)`** extrait le texte par `DOMParser`, qui est inerte. Elle remplace `strip()` (F-01, F-15).
- **`safe.url(u)`** passe par `new URL()` et n'accepte que `https:`. Un lien `http:` est réécrit en `https:`, tout le reste donne `''` (F-03).
- **`safe.color(c)`** applique `/^#?[0-9a-f]{6}$/i` et renvoie `#rrggbb` ou `''`. C'est le format unique de couleur (F-02, section 5).
- **`safe.id(v)`** accepte `/^[\w.-]{1,40}$/` (F-26).

`esc()` reste la règle pour tout texte inséré.

### Modèles canoniques

Ils remplacent les formes implicites de la section 5 de l'audit, sans casser l'existant. Ces modèles sont des surensembles des objets actuels, pour que les vues migrent une par une.

```
Competition { key:'pl', provider:'espn', sport:'soccer', slug:'eng.1', name, abbr, color:'#rrggbb', logo, kw[] }
Season      { competition:'pl', year:2026, label:'2026-27', calendar:[Slot{ kind:'day'|'week', start, end, params }] }
Team        { key:'liv'|'xso367', provider:'espn', providerId:'364', sport, competition:'pl',
              name, short, abbr, color, primary, logo, founded?, aliases[], newsKw[], feeds{bbc?} }
              // identité = (provider, sport, providerId) ; jamais providerId seul
Athlete     { providerId, name, short, jersey?, position?, photo? }
Event       { id, competition, sport, start:ms, state:'pre'|'in'|'post', status{ text, clock, period },
              home:Side, away:Side, venue?, tv?, details[EventDetail], demo:boolean }
Side        { team:Team-ref, score:number|null, winner, record?, periods:number[] }
EventDetail { kind:'goal'|'red'|'yellow'|'sub'|'mark', clock, team, athletes[] }
Standing    { competition, season, groups:[{ name, rows:[{ team, rank, played, w, d, l, pts, diff, pct }] }] }
NewsItem    { id (lien normalisé, haché sur 53 bits), source, title, summary, url, image, date:ms, firstSeen:ms,
              sport?, competition?, demo:boolean }
Source      { id, kind:'rss'|'espn', url, lang, sport?, via:'direct'|'worker' }
Prefs v1    { v:1, onboarded, fav[], xteams{}, spoiler{}, alerts{}, h12, read{} (élagué à 7 jours),
              off{}, lastVisit, briefRead }   // clubs[] et leagues[] restent dérivés de fav
```

Ce qui change concrètement :

- **Score :** un nombre ou `null`, au lieu d'une chaîne vide.
- **Couleur :** toujours au format `#rrggbb`.
- **Date de première réception :** une actu sans date reçoit `firstSeen`, et c'est cette date qui la fait expirer (F-13).
- **Identité d'un club :** toujours le triplet fournisseur, sport, identifiant.
- **Champ `provider` :** il prépare un fournisseur sous licence sans toucher aux vues (F-16).

### Réseau cible

| Ressource | Politique |
|---|---|
| ESPN avec CORS (scoreboard, summary, standings, schedule, roster, news) | en direct ; le SW garde une copie, réseau d'abord, comme aujourd'hui |
| ESPN sans CORS (`teams`, `teams/{id}`) | Worker seulement. Un proxy gratuit n'est essayé que si le Worker est injoignable, jamais s'il a répondu par une erreur |
| Flux RSS | en direct si CORS, sinon le Worker. Les proxies gratuits ne sont pas gardés comme chemin préféré |
| Articles (lecteur) | Worker, puis DOMParser, Readability et DOMPurify (inchangé) |
| Budget | 25 s au plus par synchronisation des actus, et `try/finally` (F-14) |

Le retrait complet des proxies gratuits reste une décision de Yancey. La veille dira d'abord quelles sources en dépendent encore.

### Sécurité cible

- **Contenu tiers :** la porte `safe` (F-01, F-02, F-03, F-26).
- **Lecteur :** l'attribut `integrity` sur Readability et DOMPurify (F-06).
- **CSP en `<meta>` (F-07) :**
  - `default-src 'self'` ;
  - `script-src 'self' 'sha256-<script en ligne>' https://cdn.jsdelivr.net` ;
  - `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` ;
  - `img-src https: data:` ;
  - `connect-src` limité aux hôtes ESPN, au Worker, aux flux et aux proxies restants ;
  - `font-src https://fonts.gstatic.com` ;
  - `object-src 'none'` et `base-uri 'none'`.
  L'empreinte du script change à chaque modification. `static.mjs` la recalculerait et signalerait l'écart, pour qu'un oubli ne bloque pas l'app en ligne.
- **Worker :** `https:` seulement, plafond de 3 Mo, `localhost` réservé aux aperçus, et une limite de débit Cloudflare (F-08).
- **Plus tard :** une origine propre, par un domaine personnalisé, avec export et import des suivis (F-05).

### Découpage en fichiers : à ne faire qu'en dernier, et seulement si Yancey le souhaite

Des modules ES natifs (`<script type="module">`) posés à la racine, par exemple `fs-safe.js`, `fs-net.js`, `fs-espn.js`, `fs-rss.js`, `fs-store.js` et `fs-ui-*.js`, fonctionnent sans construction sur GitHub Pages.

Ils obligent pourtant à revoir trois choses :

- la détection de version (`APP_SIG` ne couvrirait plus le code, F-22) ;
- la liste `EXTRA_FILES` du SW et la version `V` ;
- l'empreinte CSP.

Les phases 1 à 5 apportent l'essentiel du bénéfice sans ce découpage. Il n'est proposé qu'en option, à la phase 6.

## 10. Plan de migration progressif

Chaque phase :

- tient en une demande de fusion en brouillon ;
- commence par des tests qui échouent sur `main`, sauf pour les phases de pure documentation ;
- ne change aucun rendu visible, sauf mention contraire ;
- peut être annulée par un simple retour arrière du commit.

### Phase 1 — Fermer les portes au contenu tiers (F-01, F-02, F-03, F-15, F-26)

- **Contenu :**
  - Ajouter `safe.text`, `safe.url`, `safe.color` et `safe.id`.
  - Remplacer le corps de `strip` et de `https` par leurs appels : mêmes noms, même signature, appels inchangés.
  - Appliquer `safe.color` dans `teamEntry`, `teamPage` et au chargement de `S.xteams` et `ltStore`.
  - Appliquer `esc` ou `safe.id` sur `g.id`.
- **Tests d'abord :**
  - un flux piégé (`<img onerror>` dans le titre et la description, lien `javascript:`) ;
  - une liste de clubs piégée (couleur `000"><img onerror>`) servie par le faux Worker ;
  - le compteur d'exécutions doit rester à 0 ;
  - aucune requête d'image pendant la synchronisation.
- **Critères d'acceptation :**
  - Les nouveaux tests échouent sur `main` et passent sur la branche.
  - Les 43 tests existants passent.
  - Le texte des titres et des résumés est identique, au caractère près, sur les données figées (comparaison automatique avant et après).
- **Risque :** faible. Le seul effet visible attendu est l'absence de défaut.

### Phase 2 — Garde-fous du dépôt et documentation (F-24)

- **Contenu :**
  - Yancey crée la règle du dépôt : travail `tests` obligatoire sur `main`. C'est un réglage GitHub, que Claude n'a pas le droit de poser.
  - Mettre à jour CLAUDE.md : §6 (architecture réelle, 10 ligues, pas de `src/`) et §8 (règle réelle).
  - Remplacer le README par une présentation courte.
- **Critères d'acceptation :**
  - `gh api …/rulesets` renvoie la règle.
  - Une demande de fusion de test, avec un test volontairement en échec, ne peut pas être fusionnée.

### Phase 3 — Stockage robuste (F-10, F-11, F-12, F-13)

- **Contenu :**
  - `normalizePrefs(v)`, avec `v: 1` et un contrôle de chaque champ.
  - Élagage de `read` au-delà de 7 jours.
  - `firstSeen` pour les actus sans date.
  - Une remise à zéro qui efface toutes les clés `sifflet.*` et les caches `fs-*`, sans toucher aux clés de Carnet.
- **Tests d'abord :**
  - le chargement de cinq stockages : actuel, ancien sans `fav`, corrompu, `fav` qui n'est pas un tableau, `read` de 5 000 entrées ;
  - la remise à zéro laisse une clé `carnet.test` intacte.
- **Critères d'acceptation :**
  - Aucun suivi perdu sur le stockage actuel, avec la comparaison de `fav`, `xteams` et `spoiler` avant et après.
  - L'app démarre sur les cinq cas.
  - `sifflet.v1` ne dépasse plus une taille plafond dans le test.
- **Risque :** moyen, car les données des utilisateurs sont en jeu. C'est pourquoi les tests de migration viennent d'abord.

### Phase 4 — Réseau et intégrité (F-04, F-06, F-07, F-08, F-14)

- **Contenu :**
  - Un budget global pour `syncNews`, et le `try/finally`.
  - L'ordre des tentatives du tableau « Réseau cible ».
  - `integrity` sur les scripts du lecteur.
  - Côté Worker : https seulement, plafond de taille, `localhost` réservé aux aperçus. La limite de débit est un réglage Cloudflare, à faire par Yancey.
  - CSP en `<meta>`, en dernier, avec le contrôle de l'empreinte dans `static.mjs`.
- **Tests d'abord :**
  - un test qui coupe chaque étage de la cascade ;
  - une synchronisation avec toutes les sources lentes, qui doit finir avant 30 s ;
  - de nouveaux cas dans `worker.test.mjs` ;
  - un test qui charge l'app avec la CSP et vérifie qu'aucune violation n'apparaît (`securitypolicyviolation`).
- **Critères d'acceptation :**
  - La veille du lendemain reste verte sur les 12 flux.
  - Le lecteur s'ouvre sur les données figées.
  - Aucune violation CSP dans les 43 scénarios existants.
- **Risque :** moyen. Il faut surveiller les sources qui ne répondaient que par un proxy gratuit.

### Phase 5 — Tests unitaires et WebKit (F-18, F-25)

Cette phase peut avancer en parallèle de la phase 3.

- **Contenu :**
  - Des tests de fonctions pures exécutés dans la page avec `page.evaluate`, sans nouvelle dépendance : `parseFeed`, `parseEspnNews`, `normGame`, `gStatus`, `masked`, `clubOf`, `typeOf`, `stories`, numérotation des journées et `standGroups`, sur les données figées.
  - Un projet WebKit dans `playwright.config.js` (avec l'accord de Yancey, car il faut installer WebKit dans la CI).
- **Critères d'acceptation :**
  - Chaque fonction a au moins un cas nominal et un cas de données manquantes.
  - La suite passe sur Chromium et WebKit, ou bien les écarts propres à WebKit sont listés et acceptés.
  - La durée de la CI est notée.

### Phase 6 — Adaptateurs et modèles, vue par vue (F-16, F-20, F-21, section 5)

- **Ordre proposé :** actus (déjà presque normalisées), puis matchs du jour, centre de match, classements, pages club, et enfin calendrier de ligue.
- **Méthode, pour chaque vue :**
  1. L'adaptateur produit le modèle à partir des mêmes données figées.
  2. Un test compare la sortie de l'ancien code et celle du nouveau.
  3. La vue passe sur le modèle.
  4. L'ancien décodage est retiré, et seulement à ce moment-là.
- **À la fin de la phase :**
  - un délai de 150 ms sur la recherche ;
  - une mise à jour ciblée des scores en direct, mesurée avant et après.
- **Option, sur décision de Yancey :** passage aux modules ES, en traitant F-22, la liste du SW et la CSP dans la même demande de fusion.
- **Critères d'acceptation :**
  - Rendu identique, par comparaison du HTML produit sur les données figées, au caractère près, hors attributs ajoutés.
  - Aucune vue ne lit plus `D.summary[..].j` ni le JSON brut.
  - Le temps de rendu de l'accueil est mesuré dans un test et ne régresse pas.

### Phase 7 — Accessibilité et produit (F-05, F-23, F-27, F-09)

- **Contenu :**
  - Une fonction commune de couche : `inert` sur l'arrière-plan, focus sur le titre, retour au déclencheur.
  - Sortir « Révéler » du bouton de ligne.
  - Héberger les polices avec l'app.
- **Décisions produit à prendre par Yancey :**
  - le domaine propre, avec un écran d'export et d'import des suivis avant la bascule ;
  - le lecteur intégral ou un simple résumé ;
  - la licence des données ESPN ;
  - le contraste de `--mu` sur `--s2`.
- **Critères d'acceptation :**
  - Un parcours au clavier dans chaque couche, par un test Playwright sur `document.activeElement`.
  - Une liste VoiceOver passée sur iPhone.
  - Aucune requête vers Google Fonts.

## 11. Stratégie de tests et critères d'acceptation

### Niveaux

| Niveau | Outil (existant) | Ce qu'il couvre | Quand |
|---|---|---|---|
| Statique | `static.mjs` | syntaxe, balises, manifeste, icônes, clés `sifflet.`, emoji, `wrangler.toml` ; à ajouter : empreinte CSP, cohérence `V` et fichiers, absence de `innerHTML` sur une variable non passée par `safe` (recherche par motif) | chaque envoi |
| Worker | `worker.test.mjs` | règles du proxy ; à ajouter : https seulement, taille, localhost | chaque envoi |
| Unitaire dans la page | Playwright `page.evaluate` | adaptateurs, sélecteurs, normalisation du stockage | chaque envoi |
| Sécurité | Playwright avec données piégées | flux, couleurs, liens, ids piégés : 0 exécution, 0 requête parasite | chaque envoi |
| Bout en bout | Playwright, Chromium, puis WebKit | parcours actuels (43), cascade réseau, couches et focus | chaque envoi |
| Veille | `canary.mjs` | vrais services, chaque jour | quotidien |
| Manuel | liste sur iPhone et iPad | ce qu'aucun outil ne voit | avant chaque fusion qui touche la coque, le SW ou les couches |

### Liste manuelle iOS (proposée)

1. Installer l'app sur l'écran d'accueil, puis vérifier l'icône, le splash et le mode plein écran.
2. Couper le réseau et rouvrir l'app : le dernier état doit s'afficher, avec la ligne grise.
3. Glisser depuis le bord gauche dans un match, une page et le lecteur : chacun doit se fermer.
4. Toucher un lien d'actu : l'article d'origine s'ouvre, et l'app reste intacte.
5. Révéler un score masqué.
6. Avec VoiceOver, ouvrir et fermer un match : le focus doit entrer dans la couche et en revenir.
7. Publier une nouvelle version : la barre doit apparaître, et « Mettre à jour » recharge sur l'accueil.
8. Ranger les favoris par appui long sur le rail, puis dans Mon espace.

### Règles

- Un test ne se marque jamais comme passé sans avoir tourné. Les résultats rapportés sont ceux de la sortie réelle.
- Tout correctif commence par un test qui échoue sur `main`.
- `retries: 0` reste la règle, pour que les tests instables apparaissent.
- Les données figées ne se réenregistrent que dans une demande de fusion dédiée, relue fichier par fichier.

### Critères d'acceptation communs à chaque demande de fusion

1. `static.mjs`, `worker.test.mjs` et Playwright passent en CI. La règle du dépôt l'exige, une fois la phase 2 faite.
2. Aucun changement visible non validé. Pour un changement visible : un prototype validé et des captures à 320, 390 et 1 024 px.
3. Clés de stockage, `OWN_PROXY`, nom du Worker et `id` du manifeste inchangés.
4. Aperçu du Worker vert (Workers Builds).
5. Après la fusion : la page en ligne est identique au dépôt (`diff`), et la veille du lendemain est verte.

## Recommandation pour l'étape suivante

Je recommande de commencer par la phase 1, fermer les portes au contenu tiers, accompagnée de la seule partie de la phase 2 qui revient à Yancey : créer la règle du dépôt.

Pourquoi :

1. **C'est le seul constat critique, et il est démontré.** L'exécution de code venue d'un flux RSS ne dépend pas d'un scénario théorique. Il suffit qu'un des 12 médias, ou un des 4 proxies gratuits, serve un titre piégé. Le code tourne alors sans aucun geste de l'utilisateur, à chaque synchronisation, sur une origine qui contient aussi la clé d'API de Carnet. F-02 est du même ordre et persiste sur l'appareil.
2. **C'est le meilleur rapport entre l'effet et le risque.**
   - Quatre petites fonctions, environ 30 lignes, sans changement de structure ni de rendu.
   - Les noms et les appels de `strip` et de `https` restent identiques.
   - Les 43 tests existants et une comparaison du texte avant et après encadrent la régression.
3. **C'est un préalable aux autres phases.** La CSP (phase 4) n'est utile qu'une fois les injections fermées. Les adaptateurs (phase 6) réutiliseront la porte `safe`. Les tests piégés de cette phase deviennent le premier jeu de tests de sécurité.
4. **La règle du dépôt coûte deux minutes et protège tout le reste du plan.** Aujourd'hui, une fusion avec des tests rouges est possible, alors que la passation affirme le contraire.

Ce que je ne recommande pas maintenant :

- **Découper le fichier ou passer aux modules :** risque de régression élevé (F-22, SW, CSP) pour un bénéfice que les phases 3 à 6 apportent sans cela.
- **Retirer les proxies gratuits d'un coup :** il faut d'abord savoir, par la veille, quelles sources en dépendent encore.

Aucune mise en œuvre ne commencera avant la validation explicite de Yancey.
