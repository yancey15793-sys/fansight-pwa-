# FANSIGHT — fichier de passation (CLAUDE.md)

État au 21 décembre 2026. À lire en entier avant toute modification. Les règles de design sont dans `DESIGN.md`.

## 1. Le projet

App mobile de scores en direct et d'actualités sportives, multisport, dans l'esprit de FotMob, theScore et The Athletic. L'utilisateur choisit ses sports, ses clubs et ses ligues.

- **Noms successifs :** Sport4, puis COURTSIDE, puis SIFFLET (version 0.2), puis **FanSight** (depuis le 17 décembre 2026, version 0.3). Graphie : « FanSight » dans les textes, « FANSIGHT » en Anton (titre et splash). Le nom joue sur « fan » et « insight ».
  - Écartés avant SIFFLET : Bordo (refusé), Gradin, Vigie, Dossard, Tribun, Pulso, Élan, Fervo.
  - Écartés avant FanSight (déjà pris ou trop proches) : Lucarne, Clameur, Lanbi, Rebond, Kout, Zèbre, Volée, Grinta, Tifoz, Skora, Stadio, Kop, Tempo, Virage (média de supporters du PSG, appli, radio), Stadix (appli sortie le 4 décembre 2026), Skorix, Kopix, Golvo, Olabox, et les variantes en « sight » Courtsight, Pitchsight, Goalsight, Playsight, Matchsight, Scoresight, Sightline.
  - Méthode de vérification d'un nom : App Store (API iTunes Search), Play Store et DNS, en plus d'une recherche web, qui ne suffit pas.
- **Avant le lancement :** vérifier que la marque FANSIGHT est libre (TMview ou data.inpi.fr, classes 9 et 41) ; la recherche automatique est bloquée sur ces deux sites. Stores vérifiés : libre. Domaines : fansight.com et fansight.app sont déjà enregistrés, fansight.fr semblait libre.
- **Auteur :** Yancey, designer UX/produit et développeur front-end solo, en Guadeloupe (UTC−4). Il teste surtout sur iPhone (Safari iOS), aussi sur iPad.
- **Hébergement :** GitHub Pages, comme Carnet et Briefeed. En ligne depuis le 17 décembre 2026.

### Liens

- **Canevas Claude Design (maquettes validées) :** https://claude.ai/code/artifact/e8aa18c3-820c-406e-9bf4-507acfe88478
- **Feuille de calcul de la partie 1 (audit, stratégie, architecture) :** artifact `b55065f8-a864-41a6-9371-41585554fc3c`. Elle porte encore le nom COURTSIDE.
- **Audit technique de la phase 0 (20 décembre 2026) :** `FANSIGHT_AUDIT.md` (constats F-01 à F-28, avec fichier, gravité et correction) et `FANSIGHT_ARCHITECTURE_PROPOSAL.md` (architecture cible et plan en 7 phases), à la racine du dépôt.
- **Canevas Claude Design des premiers pas (validé) :** https://claude.ai/code/artifact/7976374b-9ee7-4e3d-8136-7f8c11f25452
- **Dépôt :** https://github.com/yancey15793-sys/fansight-pwa- (public, branche `main`, racine). Renommé le 17 décembre 2026 (anciennement `Sifflet-pwa`) ; le nom finit par un tiret. GitHub Pages ne redirige pas l'ancienne adresse, qui répond 404. Claude a l'accès en écriture depuis le 17 décembre 2026 : il envoie sur une branche, ouvre une demande de fusion et la fusionne quand Yancey le demande.
- **App en ligne :** https://yancey15793-sys.github.io/fansight-pwa-/ (vérifiée le 17 décembre 2026 : fichiers identiques, service worker 0.3.2 actif, aucune erreur JS).
- **App :** `index.html` à la racine du dépôt, en vanilla JS (version 0.3), avec ses compagnons, tous à la racine aussi : `sw.js` (service worker), `manifest.webmanifest`, les icônes `apple-touch-icon.png` (180 px), `icon-192.png`, `icon-512.png`, `icon-maskable-192.png` et `icon-maskable-512.png`, `worker.js` (code du proxy Cloudflare, il ne sert pas à la page) et `wrangler.toml` (configuration du Worker). Pas de dossier : Yancey envoie depuis l'iPad ou l'iPhone, où GitHub ne permet pas d'envoyer un dossier (le dossier `icons/` n'est jamais arrivé en ligne). Pour une mise à jour : Add file › Upload files avec les mêmes noms, puis Commit changes.
- **Proxy Cloudflare :** Worker `fansight-pwa` sur le compte Cloudflare gratuit de Yancey, relié au dépôt (Workers Builds) : chaque envoi sur `main` le redéploie. `wrangler.toml` à la racine fixe le nom (`fansight-pwa`, qui doit rester celui du Worker), le point d'entrée (`worker.js`) et un bloc `[previews]` vide, exigé par `wrangler preview` que Cloudflare lance sur les autres branches (sans lui, la construction des demandes de fusion échoue), pour que seul le proxy soit publié, jamais les fichiers de l'app. Adresse : https://fansight-pwa.yancey15793.workers.dev (constante `OWN_PROXY` d'`index.html`). Les aperçus de branche ont leur propre adresse (`<id>-fansight-pwa.yancey15793.workers.dev`, donnée par le commentaire du robot Cloudflare sur la demande de fusion). Avant `wrangler.toml`, la production du Worker servait une copie de l'app au lieu du proxy. Testé le 17 décembre 2026 sur l'aperçu : clubs NHL complets (32) et flux ESPN par le Worker avec les proxies gratuits coupés, refus des autres sites, origines et méthodes.

## 2. Mode de travail (à respecter)

- Toujours répondre en français, en prose concise avec peu de mise en forme. Aucun emoji : icônes SVG uniquement.
- Si l'intention est ambiguë, poser une question avant de construire et signaler les ambiguïtés dès le départ.
- Ordre des étapes : proposer en prose, attendre la validation, faire un prototype autonome, et seulement ensuite intégrer dans le vrai fichier.
- Faire des patchs ciblés (`str_replace`) plutôt que des réécritures complètes.
- Ne jamais modifier la structure CSS/HTML existante ni substituer des valeurs sans permission explicite.
- Livrer en parties numérotées, validées une par une, et toujours fournir le fichier final.
- Avant chaque livraison : `node --check` sur le JS et vérification de l'équilibre des balises HTML.
- Aucun nom de club ou de ligue n'est rogné (« … ») : un nom trop long passe à la ligne.
- Une ligne sans contenu est masquée sans message. Un état vide n'apparaît que quand tout un écran est vide.
- Yancey tranche vite ; une fois qu'il a validé, exécuter sans redemander.

## 3. Feuille de route

| Partie | Contenu | Statut |
|---|---|---|
| 1 | Audit, moments d'usage, espaces, centre de match, feuille de route (feuille de calcul) | Validée |
| 2 | Design system v2, dérivé des principes Nike, version sombre | Validée |
| 3 | Écrans du canevas : Accueil, Actus, Match foot, Match basket, Découvrir, Mon espace | Validée |
| 4 | App en un seul fichier avec données réelles, version 0.1 | Livrée, testée en ligne (scores ESPN réels) |
| R1 | Refonte : prototype des premiers pas (canevas, 3 écrans) | Validée |
| R2 | Refonte : catalogue NFL, MLB, NHL (10 ligues, 29 clubs) | Livrée |
| R3 | Refonte : rendu multisport (statuts, sens des équipes, filtres, centre de match) | Livrée |
| R4 | Refonte : premiers pas intégrés dans l'app, version 0.2 | Livrée, testée en ligne |
| 5 | QA et rapport final (section 7) | Faite |
| P0 | Audit technique et architectural (`FANSIGHT_AUDIT.md`, `FANSIGHT_ARCHITECTURE_PROPOSAL.md`) | Fait le 20 décembre 2026 |
| P1 | Porte `safe` pour le contenu tiers (constats F-01, F-02, F-03, F-15, F-26) | Livrée le 20 décembre 2026 (demande n° 14) |
| P2 | Garde-fous du dépôt et documentation (F-24) | Documentation à jour ; règle du dépôt pas encore posée (section 8) |
| P3 | Stockage robuste : préférences relues sans confiance, actus lues bornées, actus sans date expirées, remise à zéro complète (F-10 à F-13) | Livrée le 20 décembre 2026 (demande n° 16) |
| P4a | Réseau et intégrité, sans changer l'ordre des sources : budget de synchronisation et `finally` (F-14), empreintes des scripts du lecteur (F-06), Worker en https seulement, plafond de 3 Mo, `localhost` réservé aux aperçus (F-08) | Livrée le 20 décembre 2026 (demande n° 17) |
| S1 | Filtre des sports de l'accueil (section 4) | Le 21 décembre 2026 |
| P4b | Ordre de la cascade (Worker avant les proxies gratuits) et CSP (F-04, F-07) | À faire après quelques jours de veille au vert |

## 4. Décisions et refus (ne pas revenir dessus sans qu'il le demande)

- **Refusés :** les halos colorés et les couleurs vives. Il veut du sobre : fond noir, blanc et gris, avec le rouge réservé au direct et le citron rare. Le verre dépoli était refusé aussi, jusqu'au 19 décembre 2026 : Yancey a demandé « notre Liquid Glass » (celui de Carnet), voir plus bas.
- **Liquid Glass (validé le 19 décembre 2026, prototype) :** le verre de Carnet, en CSS (bloc « Liquid Glass » à la fin du `<style>` d'`index.html`, variables `--lg-*`) : voile sombre, flou, reflet sur le pourtour, ombres internes, sans halo coloré. Sur les en-têtes fixes des vues (`.vfix`), la barre du bas (capsule flottante à 12 px des bords, rayon 28, lentille sous l'onglet actif ; capsule verticale sur grand écran), la barre « Nouvelle version », la feuille d'ajout, la barre et les boutons du lecteur, les boutons ronds des pages club et ligue. Jamais sur les cartes d'articles, comme dans Carnet depuis sa v47. Le fichier `glass.html` fourni (un `<liquid-glass>` en WebGL) n'est pas repris : il ne déforme qu'une image fixe, pas la page. Pas de réfraction des bords (`carnet-liquid.js`, Chromium seulement) : sur iPhone et iPad, Safari n'en montre rien. Voile de la capsule à 60 % au lieu des 44 % de Carnet, pour la lisibilité sur fond noir avec des titres blancs dessous.
- **Référence de mise en page :** le squelette « Courtside » fait avec ChatGPT. Mise en page plate, en lignes façon theScore, avec un rail de suivis ronds en haut.
- **Typographie :** Anton (inspirée de l'affiche GAMEDAY) pour les titres d'affiche et les scores. Jamais pour les titres d'articles, qui sont en Newsreader.
- **Accueil :** une seule page qui réunit l'ancien Accueil et les anciens Résultats. L'onglet Résultats est remplacé par Actus.
- **« Tes matchs » (validé le 18 décembre 2026) :** les matchs des clubs suivis et tous ceux des ligues suivies, en un seul bloc comme le bloc « Suivis » de FotMob (sans les sous-titres En direct, À venir, Terminé depuis le 18 décembre 2026 ; chaque ligne garde son état), dans l'ordre des favoris ; un match de club passe juste avant ceux de sa ligue, et à rang égal le plus tôt d'abord (`followed`, `favRank` dans `renderHome`). « Tous les matchs » (« Au-delà de tes suivis ») ne garde que les ligues non suivies et disparaît quand il n'y en a aucune. Avant, « Tes matchs » ne montrait que les clubs suivis.
- **« Tous les matchs », compétitions repliées (validé le 18 décembre 2026, comme chez FotMob) :** toutes repliées à l'ouverture, plusieurs ouvertes à la fois (`UI.open{clé:bool}`), bouton « Tout afficher » / « Tout masquer » (`acc-all`) sous la liste dès deux compétitions. Ce qui est ouvert le reste d'un jour ou d'un sport à l'autre, jusqu'à la fermeture de l'app ; pendant une recherche, tout est ouvert. Avant, la première était ouverte d'office et une seule à la fois (canevas).
- **Filtre des sports de l'accueil (validé le 21 décembre 2026, prototype) :** une rangée de pilules dans l'en-tête fixe, sous la barre des jours (`sportsRow`), qui filtre toute la page. Avant, les pilules étaient au milieu de la page et ne filtraient que « Tous les matchs ».
  - **Pilules :** « Tous », puis chaque sport qui joue ce jour-là dans l'ordre `SPORT_ORDER`, avec une icône SVG (`sp_soccer`, `sp_basketball`, `sp_football`, `sp_baseball`, `sp_hockey` dans `I`), le nom et le nombre de matchs du jour. Un point rouge s'ajoute quand un match de ce sport est en direct. Le sport choisi garde sa pilule même s'il ne joue pas ce jour-là. Pendant le chargement d'un jour, la rangée garde ses pilules (`UI._spList`).
  - **Mouvement :** une lentille (`.slens`, dans l'esprit de celle de la barre du bas) glisse de l'ancienne pilule à la nouvelle (`placeSportLens`, qui garde aussi la position de défilement de la rangée et amène la pilule choisie à l'écran). Le contenu arrive en fondu de 180 ms (`.hmain.swap`). Rien de tout cela avec « Réduire les animations ». Le bord de la rangée s'estompe quand elle continue hors de l'écran (classes `fl` et `fr`). Au défilement, les pilules passent de 36 à 30 px avec le reste de l'en-tête.
  - **« Tous » :** la page de toujours. « Tous les matchs » est rangé par sport, avec un fin séparateur (`.spsep` : icône, sport, nombre de matchs) dès que deux sports s'y partagent la liste.
  - **Un sport choisi :** le briefing et l'affiche s'effacent. « Tes matchs » ne garde que ce sport, puis « Tous les matchs » le reste. Avec trois compétitions ou moins, elles sont ouvertes d'office (`UI._accAuto`). Une compétition que l'utilisateur replie le reste (`UI.open[k] === false`). Sans match suivi, « Tous les matchs » ouvre la page sans le trait blanc, avec le jour en sur-titre.
  - **Gestes :** changer de sport ramène en haut de la page. Toucher le sport déjà choisi y remonte en douceur, comme les onglets d'iOS. Le sport choisi reste d'un jour à l'autre jusqu'à la fermeture de l'app. Les points de la barre des jours marquent alors les jours (déjà chargés) où ce sport joue, au lieu des jours des suivis.
  - **Sans match ce jour-là :** « Pas de match de hockey ce jour-là », le nombre de matchs des autres sports et un bouton « Voir tous les sports ».
  - **Écarté :** le glissement horizontal du doigt sur la liste pour changer de sport (conflit avec le défilement et le geste retour sur iPhone).
  - **Prototype :** https://claude.ai/artifact/KHRPdesJHDWcLu69qCzcNT (l'app sur les tableaux des scores enregistrés du 14 au 20 décembre 2026, heure figée).
- **Mon espace, alertes et préférences (validé le 18 décembre 2026) :** la section Alertes porte un badge « Bientôt » ; ses six interrupteurs sont grisés et inactifs (`disabled`), et les choix déjà faits restent dans `S.alerts` pour les vraies notifications (recommandation 5). « Format de l'heure » est un choix 24 h (par défaut) ou 12 h (`S.h12`), appliqué par `fmtT()` à toutes les heures de l'app, y compris la date du lecteur et la ligne « Nuit calme ». La ligne « Langue » est retirée (l'app n'existe qu'en français) ; « Fuseau horaire » reste une simple info.
- **Actus :** trois onglets.
  - **Pour toi :** un bloc par club, dans l'ordre choisi par l'utilisateur.
  - **Récents :** tout, par ordre chronologique.
  - **Ligues :** une section par ligue suivie.
  - **Vignettes (validé le 18 décembre 2026) :** dans Pour toi et Ligues, chaque bloc garde son grand article ; les lignes dessous portent l'image de l'article en vignette carrée de 96 px à droite (`rowN(n, { th: true })`, classe `.nrow.th`). Récents garde ses vignettes de 84 px avec le logo. Une image qui ne se charge pas retire la classe `th` avec elle : la ligne reprend toute la largeur (avant, la colonne restait vide, aussi dans Récents).
  - **Cartes en liste (validé le 19 décembre 2026, prototype) :** comme la vue Liste de Carnet. Dans chaque section (bloc de Pour toi et Ligues, sport de Découvrir), le plus récent en grande carte (photo 16:9, rayon 14), les suivants en ligne avec une vignette carrée de 120 px (rayon 10) à droite, au lieu de 96 px. Récents a aussi des vignettes de 120 px (avant 84) avec le logo du club ; sous 360 px, une carte qui a une vignette masque ce logo (le titre n'aurait que 102 px). La colonne « Dernières actus » de l'accueil sur grand écran garde 84 px (`.hside`). Tous les titres d'actus tiennent sur trois lignes au plus (`-webkit-line-clamp: 3`, `text-wrap: pretty`) ; avant, certains en faisaient 9.
  - L'idée vient de FotMob, mais pas son squelette.
- **Découvrir :** l'éditorial, à distinguer d'Actus qui donne les faits bruts récents. « L'histoire du moment » (rayon 14, 20 px de marge), « Ce qu'il faut retenir », puis une section « À lire » par sport : une grande carte (`heroN`) et quatre cartes en ligne (`rowN(n, { th: true })`). Le carrousel horizontal (`.drail`, `.dcard`) est retiré le 19 décembre 2026 ; une grille de deux colonnes a été prototypée puis écartée.
- **Logos :** sur le canevas, ce sont des emplacements d'image, jamais redessinés. Dans l'app, ils viennent des logos ESPN, avec le sigle en repli.
- **Données fictives :** jamais de vrais noms de joueurs dans les données fictives du canevas (noms inventés). Aucune photo de vrai joueur insérée dans le canevas.
- **Photos des joueurs dans l'app (validé le 18 décembre 2026) :** elles viennent d'ESPN, comme les logos (même réserve de licence pour un lancement public). `face(h, nom, cls, pastille)` affiche la version réduite d'ESPN (`hsUrl` : `a.espncdn.com/combiner/i?img=…&w=96&h=96`, environ 16 Ko au lieu de 236), sinon les initiales (`initials`) en gris sur Surface. Onglet Effectif : rond de 40 px entre le numéro et le nom. Centre de match NBA : meilleurs joueurs avec la photo et une pastille du club (`.lg.bd`), onglet Joueurs avec un rond de 28 px. ESPN n'a presque pas de photos de footballeurs (2 sur 35 à Liverpool, 0 au PSG, le 18 décembre 2026) : en football, ce sont presque toujours les initiales. Le service worker les garde avec les logos (`fs-static-v1`).
- **Règle de la mission :** ne jamais présenter des données fictives comme du direct. Sans API, la démo est clairement étiquetée (badge « Démo »).
- **Démarrage :** splash à l'ouverture, façon The Athletic mais avec notre propre identité : le monogramme F en Anton monte, puis les lettres de FANSIGHT, le trait citron et la signature (option B, validée le 17 décembre 2026 ; l'ancien sifflet dessiné est retiré).
- **Icône d'app :** le F en Anton blanc sur noir, avec un trait citron dessous (option B, voir `DESIGN.md`).
- **Clés de stockage :** elles gardent le préfixe `sifflet.` (`sifflet.v1`, `sifflet.news`, `sifflet.proxy`, `sifflet.lteams`) pour que les suivis des utilisateurs survivent au renommage. Ne pas les renommer. Le `localStorage` est lié à l'origine (`yancey15793-sys.github.io`), pas au chemin : renommer le dépôt ne fait rien perdre.
- **Premiers pas :** affichés une seule fois, sous le splash, au premier lancement. Trois écrans, au tutoiement et en sombre :
  - **Intro « Choisis tes terrains » :** dérivée de la page claire « Premiers pas » fournie par Yancey, passée au design system. La F1 est écartée pour l'instant.
  - **« Suis tes clubs et tes ligues » :** principes de sélection inspirés de Bleacher Report (barre de progression, Passer, recherche, onglets par sport, Pour toi avec chevrons, sections Ligue et Clubs, bac des choix en bas). Rien de leur marque, de leurs textes ni de leurs visuels n'est repris. Le bac est numéroté : l'ordre des choix devient l'ordre dans l'app.
  - **« Range tes favoris » :** ordre des clubs et des ligues, et mode sans spoiler par suivi (œil barré).
  - « Plus tard », ou « Passer » sans sélection, gardent les suivis par défaut. « Revoir les premiers pas » dans Mon espace rouvre la sélection avec les suivis actuels.
- **Rails des suivis :** l'Accueil a des tuiles carrées sur la couleur du club, comme chez B/R. Actus et Découvrir ont des pilules horizontales, comme chez ESPN, qui filtrent la page. La couleur de club est la seule exception au refus des couleurs vives, et elle est limitée au rail de l'accueil.
- **Ordre libre des favoris (comme theScore) :** clubs et ligues sont mélangés dans un seul ordre, choisi par l'utilisateur. On le range de trois façons : sur le rail de l'accueil (appui long sur une tuile, puis glisser, puis « Terminé »), dans Mon espace (liste unique « Mes favoris » avec poignées et flèches), et à l'étape « Range tes favoris » des premiers pas.
- **Pages club et ligue (comme theScore, FotMob, The Athletic) :** toucher une tuile du rail ouvre la page du suivi. Le rail ne filtre plus l'accueil. On ouvre aussi une page depuis le centre de match (logos et nom de la ligue), les classements, l'accordéon « Tous les matchs », les en-têtes de bloc d'Actus et Mon espace. Tout club ESPN a sa page, et tout club peut être suivi : depuis sa page (« Suivre »), depuis l'onglet Équipes de sa ligue (un + par club), depuis les premiers pas (section « Tous les clubs » de chaque ligue du sport) et depuis « Suivre un club » dans Mon espace (qui passe par une ligue). L'œil sans spoiler apparaît dès que le club est suivi.
  - **Club :** en-tête sur la couleur principale du club, puis les onglets Aperçu, Matchs, Classement, Effectif et Actus. L'Aperçu est une fiche complète : chiffres de la saison en cours (position, points ou pourcentage, matchs, bilan, buts ou points pour et contre, différence), forme sur 5 matchs, prochain match et dernier résultat, extrait du classement (le club et ses voisins), historique des trois saisons précédentes, fiche du club (ville, stade, fondation, ligue) et dernières actus.
  - **Ligue :** en-tête sur la couleur de la ligue, puis les onglets Matchs, Classement, Actus et Équipes. L'onglet Matchs n'a pas de barre des jours : il s'ouvre sur la prochaine journée (badge « PROCHAINE »), avec les journées passées et leurs résultats au-dessus et les suivantes en dessous. Elles se chargent au fil du défilement, comme chez FotMob. Le regroupement se fait par journée en football, par semaine en NFL et par jour en NBA, MLB et NHL.
- **Comportement d'app :**
  - **Fixe :** l'en-tête de chaque vue reste en haut (Accueil : titre, rail et jours ; Actus : titre, pilules et onglets ; Découvrir : titre et pilules ; Mon espace : titre). Au défilement, il se compacte : titre réduit, tuiles du rail en petit sans nom, ligne de synchronisation masquée.
  - **Pages club et ligue :** une barre de couleur reste en haut, avec le retour, le nom (qui apparaît au défilement), l'œil et Suivi. Les onglets restent dessous.
  - **Centre de match :** l'en-tête et les onglets restent en haut.
  - **Grand écran (768 px et plus) :** la barre du bas devient une navigation verticale à gauche. L'Accueil passe sur deux colonnes (les matchs à gauche, les dernières actus des suivis à droite) et les autres vues sur 760 px. Les écrans plein écran s'ouvrent à droite de la navigation.
  - **Geste retour :** quand l'app est installée sur l'écran d'accueil, glisser depuis le bord gauche ferme la couche du dessus (page, match ou lecteur). Dans Safari, c'est le geste retour du navigateur qui s'en charge.
- **Sens des équipes :** l'équipe à l'extérieur passe en premier dans les quatre sports US (NBA, NFL, MLB, NHL). Le domicile reste en premier en football.

## 5. Écrans du canevas (fichiers du projet Claude Design)

| Fichier | Titre | Contenu |
|---|---|---|
| `DesignSystem.dc.html` | 00 Design system | 11 sections, dont la section 11 sur les logos |
| `Main.dc.html` | 01 Accueil | Fusion Accueil et Résultats. Rail filtrant, barre des jours collante, briefing, À la une, Tes matchs, Tous les matchs en accordéon (une compétition ouverte à la fois) |
| `Match.dc.html` | 02 Match en direct | Football. Onglets Résumé (élan du match, temps forts), Stats, Compos (terrain), Classement |
| `MatchNBA.dc.html` | 02b Centre de match basket | Tableau par quart-temps. Onglets Résumé, Équipes, Joueurs, Classement |
| `Actus.dc.html` | 03 Actus | Onglets Pour toi, Récents, Ligues, avec un réglage « Onglet affiché » |
| `Discover.dc.html` | 04 Découvrir | Éditorial |
| `MonEspace.dc.html` | 05 Mon espace | Clubs et ligues réordonnables, alertes, sans spoiler, préférences, encart démo |

Les maquettes sont générées par des scripts Python (`gen/*.py`, avec les utilitaires partagés dans `gen/common.py`).

## 6. Architecture d'`index.html` (version 0.3)

Un seul fichier : un `<style>`, le HTML des conteneurs, puis un seul `<script>` classique (sans module, environ 1 640 lignes). Les quatre parties ci-dessous gardent les noms des anciens blocs d'assemblage (`a_core`, `b_data`, `c_ui`, `d_app`) et se suivent dans cet ordre dans le script.

### `a_core` : utilitaires, catalogue, stockage, réseau

- **Utilitaires :** `$`, `$$`, `esc()` (échappement obligatoire de tout texte externe) et `svg(name)` (icônes dans l'objet `I`).
- **Contenu tiers (`safe`, depuis le 20 décembre 2026, phase 1 de l'audit) :** seule porte entre une donnée venue d'un flux, d'ESPN ou d'un proxy et le HTML, en plus d'`esc()`. `safe.text(html)` lit le texte dans un document inerte (`DOMParser`) : aucun script lancé, aucune image chargée (avant, `strip()` passait par `innerHTML` et exécutait un `onerror` venu d'un titre RSS, et chargeait les images des résumés à chaque synchronisation). `safe.url(u)` ne garde que https (http est réécrit), sinon rien : un lien `javascript:` est écarté, et l'actu avec lui. `safe.color(c)` rend `#rrggbb` ou rien (couleurs des listes de clubs, de la fiche d'un club et de `S.xteams`, contrôlées aussi au chargement). `safe.id(v)` ne garde que lettres, chiffres, « _ », « - » et « . » (id des matchs dans `normGame`). `strip()` et `https()` gardent leur nom et appellent `safe`. Le cache des actus est contrôlé au chargement. Toute nouvelle donnée externe insérée dans un attribut passe par `safe` ou `esc()`.
- **`LEAGUES`** : `pl`, `ll`, `l1`, `ucl`, `sa`, `bl`, `nba`, `nfl`, `mlb`, `nhl`. Chaque ligue a `sport` (le segment ESPN : `soccer`, `basketball`, `football`, `baseball`, `hockey`), `lg` (slug ESPN), `kw` (mots-clés pour les actus) et `logo`.
- **`TEAMS`** : 29 clubs (11 de football, 6 NBA, 4 NFL, 4 MLB, 4 NHL). Chaque club a `l` (sa ligue), `espn` (id d'équipe ESPN, les 29 vérifiés le 17 décembre 2026), `m` (morceaux de nom pour reconnaître les matchs), `kw` (mots-clés pour les actus), `logo` (CDN ESPN), `bbc` (slug du flux BBC par club, s'il existe) `short` (nom court du rail, si le nom est trop long) et `col` (couleur de fond de la tuile, relevée sur ESPN le 17 décembre 2026) et, si elle diffère, `pc` (couleur principale, pour l'en-tête de la page club). `fd` est l'année de fondation, écrite de mémoire (à vérifier pour les franchises US, dont la date dépend de ce qu'on compte comme création). Les ligues ont aussi un `col`, choisi d'après leur identité visuelle (pas fourni par ESPN).
- **Sports :** `SPORT_FR` (libellés), `SPORT_ORDER` (ordre d'affichage) et `awayFirst(g)` (vrai pour tout sport autre que le football). `nickOf(T)` donne le nom court d'un club (`short`, sinon le nom sans la ville).
- **`BASE_SOURCES`** : les flux RSS.
  - L'Équipe Football et Basket (`dwh.lequipe.fr`).
  - RMC Sport Football.
  - Foot Mercato, Football (`www.footmercato.net/flux-rss`, ajouté le 18 décembre 2026, vérifié : 48 actus avec image et résumé).
  - Basket USA (adresse vérifiée).
  - Basket Session, NBA (`www.basketsession.com/feed/`, ajouté le 18 décembre 2026, flux WordPress vérifié).
  - BBC Sport Football.
  - The Guardian Football.
  - The Athletic Football et NBA, en anglais (`www.nytimes.com/athletic/rss/football/` et `/nba/`, ajoutés le 18 décembre 2026). Flux vérifiés par l'aperçu du Worker (40 actus chacun, avec image et résumé). Les articles, eux, répondent par un captcha (DataDome, 403) au Worker : le lecteur affiche le résumé et le bouton vers l'article d'origine.
  - ESPN NBA et ESPN Football en RSS (adresse NBA vérifiée).
- **Sources ajoutées automatiquement par `allSources()`** :
  - ESPN News, en JSON, pour chaque ligue suivie.
  - Le flux BBC du club, pour chaque club suivi qui en a un.
- **Stockage :** `localStorage['sifflet.v1']`, qui contient l'objet `S` (avec aussi le drapeau `onboarded`) :
  - `xteams{}` : les clubs suivis hors du catalogue de base (même forme qu'une entrée de `TEAMS`, avec `x: true`). Au chargement, ils sont remis dans `TEAMS`, si bien que tout le reste du code les traite comme les 29 clubs d'origine. Un club retiré des favoris est retiré de `xteams` ;
  - `fav[]` : l'ordre libre des favoris, avec des ids `C:liv` ou `L:nba`. C'est la source de vérité, et seul `setFav()` la modifie ;
  - `clubs[]` et `leagues[]` : déduits de `fav` dans le même ordre relatif, pour le code qui a besoin de séparer clubs et ligues (Pour toi, Ligues, rapprochements). Au chargement, un ancien stockage sans `fav` est converti (clubs puis ligues) ;
  - `alerts{}` et `spoiler{clé:bool}`. Aucun score n'est masqué par défaut, quelle que soit la ligue (validé le 18 décembre 2026 ; avant, la NBA l'était). `spo0` note la remise à zéro unique du mode sans spoiler faite au premier lancement de cette version : ensuite, seuls les choix faits avec l'œil masquent des scores ;
  - `h12` : heures au format 12 h (« 8:00 PM ») au lieu de 24 h ;
  - `read{idActu:ts}` : seules les actus lues des 7 derniers jours sont gardées (élagage au chargement ; avant, la liste grossissait sans fin) ;
  - `off{idSource:bool}` (sources désactivées) ;
  - `lastVisit` et `briefRead`.
  - `v` : numéro de format (1).
  - **Relecture sans confiance (depuis le 20 décembre 2026) :** `normPrefs()` relit `sifflet.v1` champ par champ. Un stockage illisible, d'un ancien format ou aux types faux (par exemple `fav` qui n'est pas une liste, `spoiler` à `null`) reprend les valeurs par défaut champ par champ au lieu de faire planter le démarrage. Les suivis valides ne sont jamais touchés.
  - **Remise à zéro (`resetAll`, Mon espace) :** efface toutes les clés `sifflet.*` et les caches de données du service worker (`fs-espn`, `fs-static`), jamais les clés des autres apps de l'origine (Carnet) ni la coque `fs-shell-*` (l'app se rouvre même sans réseau). `RESETTING` bloque `save()` pendant ce temps : avant le 20 décembre 2026, `markVisit` réenregistrait les préférences en quittant la page, et la remise à zéro ne remettait rien à zéro.
- **Autres clés `localStorage` :** `sifflet.news` (cache des actus et de l'état des sources) et `sifflet.proxy` (indice du dernier proxy qui a fonctionné).
- **Réseau :** `getText(url)` essaie d'abord en direct, puis notre Worker Cloudflare (`OWN_PROXY + '/?url=' + adresse encodée`, s'il est renseigné), puis la cascade `PROXIES` (corsproxy.io, allorigins, codetabs, cors.eu.org), avec un délai maximal par tentative. `getJSON` repose dessus. L'option `until` (heure de fin, en `performance.now()`) borne toutes les tentatives : aucune ne commence après, et celle en cours s'arrête à ce moment (« délai dépassé »).
- **Worker Cloudflare (`worker.js`, depuis la version 0.3) :** `GET /?url=…`. Il ne répond qu'aux pages de `https://yancey15793-sys.github.io` (et à `localhost` pour les tests, mais seulement sur les aperçus de branche et en local, jamais sur le Worker de production `fansight-pwa.<compte>.workers.dev`, depuis le 20 décembre 2026), et n'accepte que les sites de `SITES` (lequipe.fr, bfmtv.com, bbci.co.uk, bbc.co.uk, bbc.com, theguardian.com, basketusa.com, basketsession.com, footmercato.net, nytimes.com, espn.com et leurs sous-domaines). Il suit lui-même au plus 3 redirections, chacune vérifiée. Il ne lit qu'en https : une adresse ou une redirection en http est lue en https (depuis le 20 décembre 2026). Il ne transmet pas plus de 3 Mo (`MAX_BODY`) : refus (502) si la taille annoncée dépasse, sinon coupure en cours de lecture (les flux font au plus 300 Ko). Il met en cache chez Cloudflare (`cf.cacheTtlByStatus`) : 24 h pour `teams` d'ESPN, 5 min pour les flux, 1 h pour le reste (articles). Il ne transmet que le `Content-Type` (jamais les cookies) et n'enregistre rien. Offre gratuite : 100 000 requêtes par jour, 10 ms de CPU par requête (l'attente du réseau ne compte pas). Testé le 17 décembre 2026 en local avec Wrangler 4 (vrai moteur workerd) : refus des sites, des origines et des méthodes, et liste des clubs NHL complète dans l'app avec les proxies gratuits coupés. Pour ajouter une source d'un nouveau site, l'ajouter aussi à `SITES` et redéployer le Worker.

### `b_data` : données (objet `D`)

- **`loadDay(ymd)`** : appelle `https://site.api.espn.com/apis/site/v2/sports/{sport}/{lg}/scoreboard?dates=AAAAMMJJ` pour les 10 ligues et normalise chaque match avec `normGame()`.
  - Le cache dure 30 s pour le jour même et 10 min pour les autres jours.
  - Si toutes les requêtes du jour échouent, l'app passe sur `demoGames()` avec le drapeau `demo`.
  - Une ligue qui échoue garde ses derniers matchs connus (`ko[]` : ligues en échec, `lAt{}` : heure des dernières données par ligue). Le jour est alors gardé 30 s seulement, et `dayRetry()` refait jusqu'à 3 essais espacés de 20 s. `staleLine()` affiche sur l'accueil une ligne grise (« NBA : mis à jour il y a 4 min. ») pour les ligues en échec qui ont des matchs à montrer.
- **Forme d'un match :**
  `{id, lk, sport, date, state:'pre'|'in'|'post', stName, short, clock, period, home, away, venue, details[], tv}`
  - `home` et `away` : `{id, name, short, abbr, logo, score, winner, rec, lines[], lead{points,rebounds,assists}}`.
  - `details` (football) : buts et cartons, chacun avec la minute, l'équipe et le joueur.
- **`loadSummary(g)`** : appelle `/summary?event=ID` pour le centre de match. On y lit :
  - `keyEvents` (événements clés) ;
  - `boxscore.teams[].statistics` (statistiques d'équipe) ;
  - `boxscore.players` (joueurs NBA) ;
  - `rosters` (compositions football) ;
  - `standings.groups` (classement).
  - Le décodage reste défensif ; une section sans données est masquée.
- **Suivis :** `clubOf()`, `gameClubs()` et `isMine()` reconnaissent les clubs suivis (par l'id ESPN ou par le nom). `masked(g)` applique le mode sans spoiler par club ou par ligue ; les scores révélés sont gardés dans `UI.revealed`.
- **`syncNews()`** : quatre requêtes en parallèle sur les sources actives.
  - Budget de 25 s par synchronisation (`SYNC_BUDGET`, depuis le 20 décembre 2026) : passé ce délai, plus aucune source n'est lancée et les requêtes en cours s'arrêtent. Avant, une synchronisation sur un mauvais réseau pouvait durer plusieurs minutes (six tentatives de 8 à 9 s par source). Le corps est dans un `try/finally` : `D.syncing` est toujours libéré, même après une erreur imprévue (une actu gardée au titre qui n'est pas du texte bloquait auparavant toutes les synchronisations suivantes ; le cache n'en garde plus).
  - Lecture avec `parseFeed()` (RSS ou Atom, image tirée de media:content, d'une pièce jointe ou de la première image du contenu) ou `parseEspnNews()`.
  - Dédoublonnage par lien puis par titre normalisé ; on garde 4 jours, 400 actus au plus. Une actu sans date est datée à sa première réception (`seen`, gardé d'une synchronisation à l'autre et posé au chargement du cache) et expire 4 jours après ; avant le 20 décembre 2026, elle restait indéfiniment.
  - Repli `demoNews()` si rien ne répond et que le cache est vide.
- **Rapprochements :** `newsFor(kind,k)` et `clubOfNews()` relient une actu à un club ou à une ligue par mots-clés. Pour un club, le mot-clé ne compte que si l'actu est du même sport (`sameSport`), pour que les « Eagles » de Crystal Palace ne remontent pas chez Philadelphie.
- **`typeOf()`** : classe les actus par expressions régulières en Blessure, Transfert, Composition, Officiel ou Résultat.
- **`stories()`** : regroupe les titres qui se ressemblent (indice de Jaccard, seuil 0,28) pour alimenter Découvrir. Le score d'une histoire compte le nombre de médias distincts.

### `c_ui` : rendu (objet `UI`)

- **État de l'interface :** `view`, `day` (décalage en jours), `filter{kind,k}` (rail de l'accueil), `pf{kind,k}` (pilules d'Actus et de Découvrir, partagées entre les deux pages), `query`, `sport` (filtre des sports de l'accueil, `all` par défaut), `open` (accordéon), `newsTab` (`pt`, `rc` ou `lg`), `expand`, `match`, `mtab`, `revealed`, `item`.
- **Fonctions de rendu :** `renderHome`, `renderNews`, `renderDisc`, `renderMe`, `openSheet` (ajout d'un suivi). `pillsRow()` dessine les pilules ; `pfPool()` donne les actus filtrées, utilisées par les trois onglets d'Actus et par `stories(pool)` dans Découvrir.
- **Briefing :** `briefLines()` produit au plus 4 lignes, construites à partir des vrais matchs (direct, terminé depuis la dernière visite, à venir) et du nombre d'actus récentes.
- **À la une :** `affiche()` choisit le match suivi en direct, sinon le prochain, sinon le dernier terminé. Le fond est la photo d'une actu du club, ou les deux logos en repli.

### `d_app` : centre de match, lecteur, premiers pas, événements, démarrage

- **Centre de match :** rafraîchi toutes les 30 s pendant un match en direct.
  - Football : Résumé, Stats, Compos, Classement.
  - NBA : Résumé (meilleurs joueurs), Équipes, Joueurs, Classement.
- **Statuts (`gStatus`) :** minute et mi-temps en football ; quart-temps en NBA et NFL (« QT3 », « Prol. ») ; manches en MLB (« Haut 5e », « Bas 7e ») ; périodes en NHL (« 2e pér. », « Pause », « Prol. », « TAB »). Le tableau par période du centre de match suit le même découpage.
- **Onglets du centre de match :** Joueurs seulement en NBA (colonnes PTS, REB, AST). NFL, MLB et NHL ont Résumé, Équipes et Classement.
- **Pages club et ligue :** pile `PG.stack` d'entrées `{kind:'team'|'league', lk, id, ck, tab, day, seed}`, rendue dans `#page` par `renderPage()` (`teamPage`, `leaguePage`). `openTeam(lk, id)` rattache un club du catalogue à sa ligue d'origine (`catClub`). `pgLoad()` charge en parallèle `teams/{id}`, `teams/{id}/schedule` (plus `?fixture=true` en football, pour les matchs à venir), `teams/{id}/roster` et le classement `apis/v2/sports/{sport}/{lg}/standings` (`standGroups` parcourt les `children`). Les matchs du calendrier passent par `normGame()` (le score peut y être un objet) et sont rangés dans `D.extra`, pour que `findGame()` et le centre de match les retrouvent. Cache : 5 min pour un club, 10 min pour un classement.
- **Calendrier de ligue :** `seaInit(lk)` lit `leagues[0].calendar` du tableau des scores ESPN : une liste de dates en football, NBA, MLB et NHL, ou de semaines avec `entries` en NFL (chargées avec `seasontype` et `week`). Sans calendrier, il prend 14 jours de part et d'autre d'aujourd'hui. `D.sea[lk]` garde les créneaux, l'index de la prochaine journée (`nx`) et la fenêtre chargée (`lo`, `hi`). `seaLoad()` charge les créneaux manquants, 4 à la fois, et un `IntersectionObserver` sur `#sea-top` et `#sea-bot` élargit la fenêtre de 6 créneaux (`SEA_STEP`) en gardant la position de lecture. ESPN ne donne pas de numéro de journée : en football, les journées sont reconstituées (un nouveau groupe commence dès qu'une équipe rejoue ou après 5 jours sans match), puis numérotées à partir du nombre médian de matchs joués au classement. Le numéro peut donc être décalé d'une journée en cas de match reporté.
- **Historique :** `pgHist(lk)` charge les classements des trois saisons précédentes (`standings?season=AAAA`, cache `D.standY`).
- **Coque d'app :** chaque vue commence par `<div class="vfix"><div class="vin">…</div></div><div class="vspace"></div>`. `.vfix` est en `position: fixed`, et `fixLayout(vue)` donne à `.vspace` la hauteur de l'en-tête déplié, mesurée sans transition (classe `nomo`). La classe `cmp` sur `body` (posée au-delà de 56 px de défilement, retirée sous 8 px) compacte l'en-tête, qui étant fixe ne décale pas le contenu. `--fixh` sert à caler la colonne latérale. Sur `#page`, la classe `cmp` (au-delà de 110 px) fait apparaître le nom dans `.pgbar`. `homeSide()` n'est rendu que si `WIDE` (768 px et plus) est vrai, et le passage d'un format à l'autre relance `renderAll()`. Le glisser du bord (`edgeSwipe`) n'est actif qu'en mode installé (`STANDALONE`), pour ne pas doubler le retour de Safari.
- **CORS d'ESPN (vérifié le 17 décembre 2026) :** `teams` (liste des clubs d'une ligue) et `teams/{id}` (fiche d'un club) n'envoient pas d'en-tête CORS : depuis le navigateur, ils ne passent que par les proxies. Tout le reste (scoreboard, summary, standings, schedule, roster, news) passe en direct. ESPN refuse aussi l'agent « HeadlessChrome » : pour les tests Playwright, servir les réponses par `curl` (voir les tests de la session du 17 décembre).
- **Catalogue dynamique (depuis le 17 décembre 2026) :** la liste des clubs d'une ligue vient d'abord du classement (`standTeams`, appel direct, complet). `ltCompose()` la fusionne par id ESPN avec la liste `teams?limit=200` (via proxy, `ltRichFetch`, au plus un essai toutes les 2 min), qui n'apporte que la couleur et `defaultLeague`. Un club venu du seul classement est marqué `thin` (tuile en Surface haute). `ltPaint()` lui donne la couleur trouvée dans les matchs déjà chargés, et `teamEntry()` le complète sur place dès que la liste ESPN arrive, y compris s'il est déjà suivi (`S.xteams`). Au démarrage, les clubs suivis encore `thin` relancent leur ligue. `pgStand()` ne garde plus un classement en échec que 30 s. Un créneau du calendrier de ligue en échec est réessayé une fois, puis laissé non chargé (plus mémorisé comme vide). La page club reprend `team` du calendrier quand `teams/{id}` ne répond pas.
- **Catalogue dynamique, détails :** `loadLeagueTeams(lk)` attend le classement, puis lit `teams?limit=200` d'une ligue (délai de 12 s) si sa copie locale a plus de 7 jours. La liste est gardée en mémoire (`D.lteams`) et sur l'appareil pendant 7 jours (`localStorage['sifflet.lteams']`, en version allégée). Un échec n'est jamais mémorisé comme une liste vide : il est noté dans `D.lteamsErr`, un bouton « Réessayer » s'affiche pendant une minute, et la dernière liste connue sert de repli et transforme chaque club avec `teamEntry()`. Un club du catalogue garde sa clé (`liv`). Les autres prennent une clé stable `x` + sport + id ESPN (`xso367` pour Tottenham, `xba11` pour Indiana), la même quelle que soit la ligue d'où on l'ajoute. Sa ligue d'origine vient de `defaultLeague` quand ESPN la donne. La tuile prend la couleur principale ESPN, `m` et `kw` reprennent le nom complet et le surnom. `XT` garde les entrées vues pendant la session ; `addXTeam` et `dropXTeam` les ajoutent ou les retirent de `TEAMS` et `S.xteams`.
- **Manifeste (depuis la version 0.3) :** nom « FANSIGHT », libellé « FanSight », `display: standalone`, aucune orientation imposée (pour l'iPad), `background_color` `#000` (le noir du splash), `theme_color` `#090a0c` (comme la balise `theme-color`, validé le 17 décembre 2026). `start_url`, `scope` et `id` valent `./`, pour que l'app suive le dépôt quand il sera renommé.
- **Service worker (`sw.js`, depuis la version 0.3) :** enregistré au démarrage seulement en http(s), donc jamais en `file://`. Trois caches :
  - `fs-shell-0.3.2` : l'app. Réseau d'abord avec 2,5 s de délai, sinon la copie gardée. Le numéro de version est dans le nom : en changer à chaque envoi de `sw.js` qui modifie la liste des fichiers ; les anciennes coques sont supprimées à l'activation. Seule l'app (`./`) est indispensable à l'installation : le manifeste et les icônes sont ajoutés un par un, et une icône absente ne la fait plus échouer (c'était le cas en 0.3.0, quand `icons/` manquait sur GitHub).
  - Les requêtes qui portent `?fs-check` ne passent jamais par le service worker (vérification de nouvelle version).
  - `fs-espn-v1` : les réponses de `site.api.espn.com`, sauf `/news`. Réseau d'abord avec 5 s de délai, sinon la dernière réponse gardée (150 au plus). Une réponse servie depuis le cache porte l'en-tête `x-fs-cache` (heure de la réponse, en ms). `fetchT()` la note dans `SWAT[url]`, et `loadDay()` traite alors la ligue comme en échec (`ko`), avec `lAt` à cette heure : la ligne grise affiche « mis à jour il y a 3 h ». Les autres appels (classement, calendrier, centre de match) reçoivent la copie sans mention.
  - `fs-static-v1` : logos `a.espncdn.com`, Google Fonts et jsdelivr (lecteur). Copie gardée d'abord, 400 fichiers au plus. Le service worker les recharge en mode CORS (ces serveurs envoient `Access-Control-Allow-Origin: *`) pour ne garder aucune réponse opaque.
  - Les actus et les proxies ne passent pas par le service worker : l'app a déjà son cache d'actus.
- **Nouvelle version (depuis la version 0.3) :** `APP_SIG` est l'empreinte (djb2, `hashS`) du texte des balises `<style>` et `<script>` en ligne, calculée au démarrage par `codeSig(document)`. `checkUpdate()` lit `index.html?fs-check=…` en `no-store`, l'analyse avec `DOMParser` et compare son empreinte. Elle tourne 15 s après le démarrage, toutes les 30 min tant que l'app est affichée, et au retour au premier plan (au plus une fois toutes les 10 min). Un changement hors CSS et JS (texte du HTML, CLAUDE.md, DESIGN.md) ne déclenche rien, et aucun numéro n'est à changer à la main. Si l'empreinte diffère, `showUpdate()` affiche la barre `#upd` (« Nouvelle version disponible », « Plus tard », « Mettre à jour ») et demande au service worker de se mettre à jour. « Plus tard » la masque jusqu'à la vérification suivante. « Mettre à jour » (`applyUpdate`) écrit la nouvelle page dans la copie gardée du service worker, puis recharge sur l'Accueil (`location.replace('./')`). Rien ne se recharge jamais tout seul.
- **En-tête du centre de match (`.score .g`, depuis le 18 décembre 2026, prototype validé) :** deux lignes. En haut, les logos calés sur les bords (`.tl`, 64 px, 56 px quand l'en-tête fait moins de 320 px de large, soit un écran de moins de 360 px) et le score au centre. Dessous (`.nms`), le nom et le bilan de chaque équipe (`.nm`), à gauche sous le premier logo et à droite sous le second, chacun sur la moitié de la largeur. Logos et noms ouvrent la page du club (`tmBtn`, désactivés en démo). Le score garde 84 px s'il tient, sinon il réduit selon la place et la largeur de ses chiffres, jamais selon les noms : `.score` est un conteneur (`container-type: inline-size`) et la taille vaut `min(84px, (100cqi - 2 logos - 48px) / (--n × 0,5 + 0,143))`, où `--n` vient de `scoreW()` (un « 1 » en Anton compte pour 0,67 chiffre). Tailles obtenues : football 84 px partout ; NBA à trois chiffres 69 px à 390 px et 48 px à 320 px. Le tiret suit (0,48 em). Sans requêtes de conteneur (Safari antérieur à 16), le score reste à 84 px. Avant, les noms étaient sous les logos, dans la même colonne étroite, et les scores passaient sur les logos à 320 px.
- **Meilleurs joueurs du centre de match (`.ev.ld`) :** colonne des libellés de 72 px (le mot le plus long, « Réception », fait 68 px en Inter 14 px semi-gras). Une valeur de plus de 7 caractères (les stats NFL du type « 206/328, 2,312 YDS, 11 TD ») passe sous le nom du joueur, en petit gris, au lieu de la colonne de droite. Avant, « Rebonds » débordait sur le logo, et les valeurs NFL recouvraient les noms.
- **Couches et retour iOS :** `UI.layers` empile `match`, `reader` et `page`, et chaque ouverture prend un `z-index` croissant (`layerOpen`, `layerClose`). Le retour iOS et Échap ferment la couche du dessus.
- **Rangement au doigt :** un moteur commun (`dragStart`, `dragEnd`, objet `DRAG`) déplace les éléments marqués `data-fi` par translation, puis appelle un rappel avec les rangs de départ et d'arrivée (`moveIn`). Il sert à l'horizontale pour le rail et à la verticale pour les poignées `data-drag` (`me` pour Mon espace, `ob` pour les premiers pas). L'appui long sur le rail dure 450 ms et s'annule si le doigt bouge de plus de 8 px. Pendant un glisser, `touchmove` est bloqué pour qu'iOS ne fasse pas défiler la page, et le clic qui suit est ignoré (`UI.noClick`). `UI.railEdit` garde le rail en mode rangement.
- **Premiers pas :** objet `OB` (`step`, `tab`, `q`, `sel`, `spo`, `fromMe`), rendu dans `#onb` par `obRender()` ; `obUpdate()` redessine la liste et le bac sans toucher au champ de recherche. `obFinish(true)` enregistre `S.clubs`, `S.leagues` et `S.spoiler` dans l'ordre du bac, puis synchronise les actus. Les actions passent par `data-act="ob-…"`.
- **Lecteur :** Readability 0.5.0 et DOMPurify 3.1.6, chargés à la demande depuis jsdelivr. Depuis le 20 décembre 2026, chaque script porte son empreinte (`READER_LIBS`, attribut `integrity` en sha384, `crossOrigin` anonyme) : un fichier modifié chez jsdelivr n'est pas exécuté et le lecteur affiche le résumé. Les empreintes sont celles des fichiers des paquets npm, copiés dans `tests/fixtures/lib`, et la veille vérifie chaque jour que jsdelivr sert toujours les mêmes. Pour changer de version : recalculer l'empreinte (`openssl dgst -sha384 -binary fichier | base64`), remplacer le fichier de `tests/fixtures/lib`. Si l'extraction échoue, il affiche le résumé de l'actu et un bouton vers l'article d'origine. Ce bouton était blanc sur blanc jusqu'au 19 décembre 2026 (la couleur des liens du texte, `#reader .body a`, l'emportait) : `#reader .body a.btn` lui rend son texte noir.
- **Événements :** une seule écoute des clics sur le document, avec l'attribut `data-act`.
- **Retour arrière :** `history.pushState` pour le match et le lecteur, ce qui fait marcher le geste retour d'iOS. `UI.skipPop` évite la course entre deux retours.
- **Démarrage :** le splash dure au moins 1,7 s et au plus 3,2 s ; un toucher le passe.
  - Les matchs de la veille et du lendemain sont préchargés.
  - Actus synchronisées toutes les 10 min, scores en direct toutes les 30 s.
  - Resynchronisation quand l'app revient au premier plan.

### Ancien assemblage (version 0.1)

Jusqu'à la version 0.1, le fichier (`sifflet.html`) était assemblé par `build.py` à partir de `src/shell.html`, `src/style.css`, `src/a_core.js`, `src/b_data.js`, `src/c_ui.js` et `src/d_app.js`. Depuis la version 0.2, les patchs sont faits directement dans `index.html` : `src/` et `build.py` ne sont pas dans le dépôt et ne sont plus à jour. La référence est `index.html`.

## 7. Rapport final (partie 5, 17 décembre 2026)

### Ce qui marche, avec des données réelles

- **Scores et calendrier :** ESPN pour les 10 ligues, avec le direct rafraîchi toutes les 30 s. Testé en ligne sur iPad : scores réels, sans badge Démo, logos ESPN affichés.
- **Centre de match :** événements, statistiques, compositions et joueurs selon le sport, plus le classement.
- **Actus :** flux RSS des médias et ESPN News par ligue suivie, avec dédoublonnage, types d'actu et lecteur en mode lecture.
- **Découvrir :** histoires regroupées à partir des actus réelles, avec une section par sport (grande carte et liste).
- **Suivis :** premiers pas, rail, ordre partout, mode sans spoiler. Tout est stocké sur l'appareil.

### Ce qui est simulé ou seulement préparé

- **Données de démonstration :** elles ne s'affichent que si ESPN ou toutes les sources échouent, et toujours avec le badge « Démo ».
- **Alertes :** les réglages sont enregistrés, mais aucune notification n'est envoyée.
- **Profil :** pas de compte. Les réglages restent sur l'appareil et ne se synchronisent pas entre l'iPhone et l'iPad.

### Ce qui dépend d'API ou de services tiers

- **ESPN (`site.api.espn.com`) :** API publique mais non officielle. Elle peut changer de format ou couper l'accès sans prévenir. Le classement est le décodage le plus fragile.
- **Proxies CORS :** notre Worker Cloudflare en premier, puis corsproxy.io, allorigins, codetabs et cors.eu.org en secours. Ils servent aux flux RSS, à la liste des clubs d'ESPN et au lecteur. Les proxies gratuits n'ont aucune garantie de disponibilité.
- **jsdelivr :** Readability et DOMPurify sont chargés à la demande. Sans réseau, le lecteur affiche le résumé de l'actu.
- **Google Fonts :** Anton, Inter et Newsreader.

### Limites connues

- **Actus par sport :** pas de source française dédiée à la NFL, à la MLB ou à la NHL. Les actus de ces sports viennent d'ESPN News, en anglais, et seulement pour les ligues suivies.
- **Ligne « enjeu » :** en NFL, MLB et NHL, elle est masquée pendant et après le match (les meilleurs joueurs d'ESPN n'ont pas le même format). Elle s'affiche avant le match (stade et bilans).
- **Onglet Équipes :** en NFL, MLB et NHL, les libellés des statistiques restent ceux d'ESPN, en anglais, sauf ceux déjà traduits.
- **Classement :** format variable selon la ligue. À contrôler en NHL et en MLB, où l'app affiche V, D et % au lieu des points.
- **Adresses RSS :** celles de L'Équipe, de RMC Sport, de BBC Sport et du Guardian restent à confirmer dans Mon espace (point vert ou « Ne répond pas »).
- **Lignes de match à 320 px (relevé le 18 décembre 2026, pas encore corrigé) :** un nom long (« Blackhawks », « Timberwolves ») passe sur le bilan à sa droite, en NBA et en NHL avant le match. Défaut antérieur, indépendant du format de l'heure ; les tests vérifient les noms coupés, pas ce chevauchement.
- **Marque :** vérifier FANSIGHT auprès de l'INPI et de l'EUIPO avant tout lancement public.

### Recommandations, par ordre de priorité

1. **Manifeste PWA et icône d'écran d'accueil :** fait en version 0.3.
2. **Service worker :** fait en version 0.3 (ouverture hors ligne avec le dernier état connu, cache des logos). Écran « Hors ligne » intégré (validé le 17 décembre 2026) : sans réseau (`navigator.onLine === false`) et sans rien de gardé, l'accueil (`D.days[k].off`), Actus et Découvrir (`D.newsOff`) affichent `offEmpty()` (« Hors ligne », une phrase, « Réessayer ») au lieu de la démo, et l'événement `online` recharge tout. La démo étiquetée ne sert plus que quand ESPN ou les sources tombent alors que le réseau marche. Limite : sur un Wi-Fi sans accès à Internet, le téléphone se croit en ligne et la démo s'affiche.
3. **Pages équipe :** calendrier, résultats et actus d'un club, en partant du rail.
4. **Calendrier du mois et recherche dans Actus.**
5. **Vraies notifications :** elles demandent un serveur, car iOS n'envoie des notifications web qu'aux PWA installées, via un service de push.
6. **Formule 1 :** il faut une ligne de course à part, sans domicile ni extérieur, avant de l'ajouter au catalogue.
7. **Proxy CORS à soi :** code prêt et testé (`worker.js`, version 0.3), Worker `fansight-pwa` créé et relié au dépôt avec `wrangler.toml`. Adresse mise dans `OWN_PROXY` le 17 décembre 2026. Les huit flux RSS répondent par le Worker (veille du 17 décembre 2026) ; Basket Session, puis Foot Mercato et The Athletic (Football et NBA) depuis le 18 décembre 2026, soit douze flux.

## 8. Tests automatiques (depuis le 17 décembre 2026)

Tout est dans `tests/` (hors de la racine, pour que Cloudflare n'y installe rien) et tourne sur GitHub Actions. Lancer en local : `cd tests && npm ci && npm test`.

- **Vérifications de base (`static.mjs`, sans dépendance) :** `node --check` de chaque bloc `<script>` d'`index.html` (erreur ramenée à la ligne du fichier), de `sw.js` et de `worker.js`, équilibre des balises, manifeste, icônes à la racine, liens d'`index.html`, fichiers de `EXTRA_FILES` de `sw.js`, `OWN_PROXY`, clés de stockage en `sifflet.`, aucun emoji, `wrangler.toml`.
- **Worker (`worker.test.mjs`) :** 33 vérifications des règles du proxy, avec un faux réseau (sites, origines, méthodes, redirections, durées de cache, en-têtes transmis, lecture en https, `localhost` refusé en production et accepté sur un aperçu, plafond de 3 Mo).
- **App dans Chromium (`e2e/*.spec.js`, Playwright 1.63, écran d'iPhone de 390 px, fuseau de la Guadeloupe, français) :** démarrage et splash, premiers pas et ordre du bac, « Tes matchs » avec les ligues suivies, en un seul bloc dans l'ordre des favoris (`tes-matchs.spec.js`), compétitions repliées de « Tous les matchs » (`tous-les-matchs.spec.js`), photos des joueurs et initiales à 320 et 390 px (`photos.spec.js`), scores visibles par défaut et œil sans spoiler (`scores.spec.js`), alertes « Bientôt » et format de l'heure (`preferences.spec.js`), vignettes de Pour toi et Ligues à 320 et 390 px (`actus-vignettes.spec.js`), cartes en liste avec vignettes de 120 px et titres sur trois lignes dans Actus et Découvrir, Liquid Glass de l'en-tête et de la barre du bas, bouton lisible du lecteur (`cartes-liste.spec.js`), contenus tiers piégés (titre RSS avec `onerror`, lien `javascript:`, couleur de club qui ferme l'attribut, id de match, ancien cache d'actus) : rien ne s'exécute et aucune image n'est chargée pendant la synchronisation (`contenu-tiers.spec.js`), stockage sur l'appareil (stockage actuel gardé tel quel, ancien format sans `fav`, stockage illisible, types faux, 5 000 actus lues anciennes, actus sans date, remise à zéro qui épargne Carnet) (`stockage.spec.js`), filtre des sports de l'accueil (pilules et nombres, page filtrée sans briefing ni affiche, séparateurs par sport, compétitions ouvertes d'office et repliées par l'utilisateur, sport gardé d'un jour à l'autre et message sans match, retour en haut, rangée compacte, aucun débordement à 320 et 390 px) (`sports.spec.js`), réseau (synchronisation terminée en moins de 30 s quand toutes les sources traînent, synchronisation libérée après une erreur ou une actu au titre illisible, lecteur avec les vrais scripts vérifiés, script modifié refusé) (`reseau.spec.js`), pages club et ligue, centre de match, hors ligne, barre « Nouvelle version disponible », service worker (coque et ouverture hors ligne), mise en page à 320 et 390 px (aucun débordement, aucun nom coupé au milieu d'un mot, y compris avec les 12 noms ESPN les plus longs) et iPad à 1 024 px.
  - **Données figées :** chaque réponse réseau (ESPN, Worker, polices) vient de `tests/fixtures/net`, et l'horloge est arrêtée à l'heure de l'enregistrement (`fixtures/meta.json`). Les tests ne dépendent donc ni du réseau ni du jour. Une adresse absente des données figées est coupée et signalée dans le rapport.
  - **Réenregistrer** (après un changement qui appelle de nouvelles adresses) : `npm run fixtures`, puis relire et envoyer `tests/fixtures`. Pour compléter sans tout effacer : `FS_RECORD=1 npx playwright test e2e/pages.spec.js`.
  - **En-tête du centre de match :** vérifié à 320 et 390 px sur deux vrais matchs (NBA et NFL), puis sur le pire cas (« Diamondbacks » contre « Timberwolves », 208-209). Le défaut trouvé par ces tests le 17 décembre 2026 (scores sur les logos à 320 px) est corrigé depuis le 18 décembre 2026.
- **Blocage des fusions :** le travail `tests` (`.github/workflows/tests.yml`) tourne sur chaque envoi sur `main` et chaque demande de fusion. **Aucune règle du dépôt ne l'exige pour l'instant** (vérifié le 20 décembre 2026 : aucune protection active sur `main`). Les réglages des Rulesets n'enregistrent pas sur iPad, et la passerelle des sessions Claude refuse d'écrire ces réglages par l'API. En attendant, Claude vérifie que `tests` (et Workers Builds) est au vert sur le dernier commit avant chaque fusion. À faire depuis un ordinateur : Settings › Branches › « Add classic branch protection rule », motif `main`, cocher « Require status checks to pass before merging » et choisir `tests`. Ne pas cocher « Require a pull request before merging », pour garder les envois directs depuis l'iPad.
- **Veille quotidienne (`canary.mjs`, `.github/workflows/canary.yml`, 6 h 17 en Guadeloupe) :** vrais services, tels que l'app les utilise. Tableau des scores des 10 ligues (format et autorisation CORS), un classement et un centre de match par sport, ESPN News, liste des clubs par le Worker, refus du Worker, chaque flux de `BASE_SOURCES` par le Worker, les scripts du lecteur sur jsdelivr (empreinte identique à `READER_LIBS`), et l'app en ligne (page, manifeste, icônes, `sw.js`). Ligues, sources et scripts sont lus dans `index.html`. Chaque échec est refait une fois 20 s plus tard. En cas d'échec, un ticket « veille » s'ouvre (courriel de GitHub) ; il se ferme tout seul quand tout répond. En local : `NODE_USE_ENV_PROXY=1 npm run canary` derrière un proxy ; `FS_WORKER=<adresse>` teste un aperçu du Worker.

