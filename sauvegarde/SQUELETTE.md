# FanSight, le squelette du 29 décembre 2026

Ce document décrit l’app telle qu’elle est avant tout changement d’organisation : ses fichiers, ses pages, et chaque boîte dans son ordre. Il a été relevé en ouvrant l’app elle-même (iPhone de 390 px de large, puis iPad de 1180 px), le 29 décembre 2026, avec Liverpool, les Knicks et le PSG en favoris. Les captures du dossier `captures/` montrent chaque page de haut en bas.

Une boîte sans contenu ne s’affiche pas : selon le jour, le sport et le club, certaines peuvent manquer ici. Le jour du relevé, l’onglet Palmarès d’un club ne s’est pas ouvert (il se lit sur Wikidata, hors de portée de la machine de relevé) ; il est décrit d’après le code. Aucun match n’a été relevé en direct.

## Revenir à cet état

La branche `claude/sauvegarde-2026-12-29` garde le code complet. Pour remettre l’app dans cet état :

- demander « reviens à la sauvegarde du 29 décembre » : `index.html`, `sw.js`, `worker.js`, `DESIGN.md`, `CLAUDE.md` et `tests/` sont repris de cette branche dans une nouvelle demande, sans effacer l’historique ;
- ou à la main : `git checkout origin/claude/sauvegarde-2026-12-29 -- index.html sw.js worker.js DESIGN.md CLAUDE.md tests`.

Les favoris et réglages des utilisateurs sont dans leur appareil (clés `sifflet.…`) : revenir en arrière ne les touche pas. Les secrets du Worker (clé d’API-Football, clés d’alertes) sont chez Cloudflare et ne sont pas dans cette sauvegarde.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `index.html` (20 729 lignes) | toute l’app : styles, code, icônes |
| `sw.js` (109 lignes) | hors connexion, notifications |
| `worker.js` (1 204 lignes) | le Worker Cloudflare : flux, calendriers, alertes, vidéos, API-Football |
| `wrangler.toml` (30 lignes) | réglage du Worker |
| `manifest.webmanifest` (20 lignes) | installation sur l’écran d’accueil |
| `DESIGN.md` (259 lignes) | les règles visuelles |
| `CLAUDE.md` (1 184 lignes) | les règles de travail et l’historique des demandes |
| `tests/` | vérifications, données figées, veille quotidienne |

## La navigation

Quatre vues en bas de l’écran : Pour toi, Matchs, Actus, Mon espace (`renderHome`, `renderGames`, `renderNews`, `renderMe`). En haut de Pour toi : une pastille par compétition suivie, puis le rail des clubs suivis, toujours visible. Une page (club, joueur, ligue, duel, saison) s’ouvre par-dessus et se ferme par le retour (`pgPush`, `renderPage`, `pgBack`). Un match s’ouvre encore par-dessus (`openMatch`, `renderMatch`, `closeMatch`).

Hauteur : le nombre d’écrans d’iPhone (844 px) à parcourir ce jour-là. « Code » : la fonction qui dessine la boîte. « iPad » : la colonne à 1180 px, quand la page a été relevée à cette largeur.

## Pour toi

### Pour toi

Hauteur : 7,8 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Ton année | `yrBox` | gauche |
| 2 | Ta semaine (défile de côté) | `wkBox` | gauche |
| 3 | Aujourd’hui | `ptToday` | gauche |
| 4 | Les affiches de la semaine | `lhAffiches` | gauche |
| 5 | Ce jour-là | `cjBox` | gauche |
| 6 | À la une | `ptNews` | gauche |
| 7 | Le carrousel d’actus de chaque club suivi (ici : Paris Saint-Germain) (défile de côté) | `ptCar` | gauche |
| 8 | Vidéos | `ptVids` | droite |
| 9 | Classement | `ptTable` | droite |

## Les pages de compétition (sous « Pour toi »)

### Compétition · Premier League

Hauteur : 4,8 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | 18e journée | `lhAff` | gauche |
| 2 | Les affiches de la semaine | `lhAffiches` | gauche |
| 3 | À la une | `lhNews` | gauche |
| 4 | Classement | `lhTable` | droite |
| 5 | La course | `lhRace` | gauche |
| 6 | Temps forts (défile de côté) | `lhVideo` | droite |
| 7 | Autour des matchs | `lhDossier` | gauche |
| 8 | Joueurs | `lhPlayers` | droite |
| 9 | Clubs (défile de côté) | `lhClubs` | droite |

### Compétition · NBA

Hauteur : 10,0 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Aujourd’hui | `lhAff` | gauche |
| 2 | Les stars de la nuit | `stnBox` | gauche |
| 3 | Les affiches de la semaine | `lhAffiches` | gauche |
| 4 | À la une | `lhNews` | gauche |
| 5 | Classement | `lhTable` | droite |
| 6 | La course | `lhRace` | gauche |
| 7 | Si ça s’arrêtait ce soir | `lhSoon` | gauche |
| 8 | Temps forts (défile de côté) | `lhVideo` | droite |
| 9 | Autour des matchs | `lhDossier` | gauche |
| 10 | La saison passée (défile de côté) | `lhPast` | gauche |
| 11 | Joueurs | `lhPlayers` | droite |
| 12 | Clubs (défile de côté) | `lhClubs` | droite |
| 13 | Comprendre le basket américain | `glBox` | gauche |

### Compétition · Ligue des champions

Hauteur : 5,1 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | 7e journée | `lhAff` | gauche |
| 2 | Classement | `lhTable` | droite |
| 3 | Si ça s’arrêtait ce soir | `lhSoon` | gauche |
| 4 | La saison passée (défile de côté) | `lhPast` | gauche |
| 5 | Joueurs | `lhPlayers` | droite |
| 6 | Clubs (défile de côté) | `lhClubs` | droite |

### Compétition · NFL

Hauteur : 7,1 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Semaine 16 | `lhAff` |
| 2 | Les affiches de la semaine | `lhAffiches` |
| 3 | À la une | `lhNews` |
| 4 | Classement | `lhTable` |
| 5 | La course | `lhRace` |
| 6 | Si ça s’arrêtait ce soir | `lhSoon` |
| 7 | Temps forts (défile de côté) | `lhVideo` |
| 8 | Autour des matchs | `lhDossier` |
| 9 | La saison passée (défile de côté) | `lhPast` |
| 10 | Clubs (défile de côté) | `lhClubs` |
| 11 | Comprendre la NFL | `glBox` |

### Compétition · Formule 1

Hauteur : 4,4 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Prochain Grand Prix | `f1Box` |
| 2 | Dernier Grand Prix | `f1LastBox` |
| 3 | À la une | `lhNews` |
| 4 | Pilotes | `f1Drivers` |
| 5 | Constructeurs | `f1Ctors` |
| 6 | Prochains Grands Prix | `f1Next` |
| 7 | Comprendre la F1 | `glBox` |

### Compétition · Tennis (ATP)

Hauteur : 2,9 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Prochains tournois | `tnBox` |
| 2 | Dernier vainqueur | `tnLastBox` |
| 3 | Classement | `tnRank` |
| 4 | À venir | `tnNextBox` |
| 5 | Comprendre le tennis | `glBox` |

### Compétition · UFC

Hauteur : 3,5 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Prochain gala | `mmBox` |
| 2 | Dernier gala | `mmLastBox` |
| 3 | Classement FanSight | `mrBox` |
| 4 | À la une | `lhNews` |
| 5 | Galas à venir | `mmNextBox` |
| 6 | Comprendre l’UFC | `glBox` |

### Compétition · MLB

Hauteur : 4,2 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Jeudi 18 février | `lhAff` |
| 2 | À la une | `lhNews` |
| 3 | Classement | `lhTable` |
| 4 | La course | `lhRace` |
| 5 | La saison passée (défile de côté) | `lhPast` |
| 6 | Clubs (défile de côté) | `lhClubs` |
| 7 | Comprendre la MLB | `glBox` |

## Matchs

### Matchs

Hauteur : 4,9 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Aujourd’hui : tes favoris | `renderGames` |
| 2 | Les matchs de Premier League | `renderGames` |
| 3 | Les matchs de NBA | `renderGames` |
| 4 | Les matchs de NHL | `renderGames` |

## Actus

### Actus · L’édition

Onglets, dans l’ordre : L’édition, Mercato, Le fil.

Hauteur : 5,7 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Les titres | `ED` |
| 2 | Ça brûle | `ED` |
| 3 | Le tour de tes clubs | `ED` |
| 4 | Dans le vestiaire | `ED` |
| 5 | Sur la table (défile de côté) | `ED` |
| 6 | Coup de sifflet | `ED` |

### Actus · Mercato

Hauteur : 2,2 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Le compte : signés, pistes, dossiers | `ED` |
| 2 | Chez tes clubs | `ED` |
| 3 | Partout ailleurs | `ED` |

### Actus · Le fil

Hauteur : 15,0 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Il y a moins d’une heure | `renderNews` |
| 2 | Plus tôt aujourd’hui | `renderNews` |

## Mon espace

### Mon espace

Hauteur : 1,1 écran.

| | Boîte | Code |
|---|---|---|
| 1 | Ton espace | `renderMe` |
| 2 | Mes favoris | `renderMe` |
| 3 | Préférences | `renderMe` |
| 4 | Autre appareil | `renderMe` |
| 5 | À propos | `renderMe` |

## La page d’un club

### Club de football (Liverpool) · Aperçu

Onglets, dans l’ordre : Aperçu, Actus, Matchs, Saisons, Stats, Classement, Effectif.

Hauteur : 11,1 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Prochain match | `teamNext` | gauche |
| 2 | Sa semaine | `teamWeek` | gauche |
| 3 | Le calendrier qui l’attend | `teamAhead` | gauche |
| 4 | Son année 2026 | `teamYear` | gauche |
| 5 | Le rythme de la saison | `teamRhythm` | gauche |
| 6 | La course | `teamRace` | gauche |
| 7 | Si ça s’arrêtait ce soir | `teamSoon` | gauche |
| 8 | Forme | `teamForm` | gauche |
| 9 | Les séries en cours | `teamStreaks` | gauche |
| 10 | Quand Liverpool marque | `teamGoals` | gauche |
| 11 | Résumés vidéo | `teamYt` | gauche |
| 12 | Joueurs clés de la saison | `teamKeys` | gauche |
| 13 | Dernier onze 4-3-3 | `teamXI` | gauche |
| 14 | Les matchs serrés | `teamClose` | gauche |
| 15 | Saison 2026-27 | `teamOverview` | droite |
| 16 | Classement actuel | `teamOverview` | droite |
| 17 | Historique | `teamOverview` | droite |
| 18 | Fiche du club | `teamOverview` | droite |
| 19 | Dernières actus | `teamOverview` | droite |

### Club de football (Liverpool) · Actus

Hauteur : 1,3 écran.

La liste des articles, du plus récent au plus ancien.

### Club de football (Liverpool) · Matchs

Hauteur : 1,8 écran.

Les matchs, jour par jour ou mois par mois.

### Club de football (Liverpool) · Saisons

Hauteur : 2,6 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Ce départ face aux autres | `teamDebut` | gauche |
| 2 | Les saisons | `teamSeasons` | droite |
| 3 | Sa bête noire | `teamNoir` | droite |

### Club de football (Liverpool) · Stats

Hauteur : 2,1 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | La saison en chiffres | `teamStats` | toute la largeur |
| 2 | L’évolution | `stEvo` | toute la largeur |

### Club de football (Liverpool) · Classement

Hauteur : 1,9 écran.

Le tableau du classement, avec ses vues.

### Club de football (Liverpool) · Effectif

Hauteur : 3,9 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Gardiens | `teamSquad` | toute la largeur |
| 2 | Défenseurs | `teamSquad` | toute la largeur |
| 3 | Milieux | `teamSquad` | toute la largeur |
| 4 | Attaquants | `teamSquad` | toute la largeur |

### Club de football (Liverpool) · Palmarès

Les titres du club par compétition, avec leurs saisons (`teamPalm`). L’onglet n’apparaît qu’une fois les titres lus sur Wikidata.

### Club de basket (Knicks) · Aperçu

Onglets, dans l’ordre : Aperçu, Actus, Matchs, Saisons, Stats, Classement, Effectif.

Hauteur : 10,3 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Prochain match | `teamNext` |
| 2 | Sa semaine | `teamWeek` |
| 3 | Le calendrier qui l’attend | `teamAhead` |
| 4 | Son année 2026 | `teamYear` |
| 5 | Le rythme de la saison | `teamRhythm` |
| 6 | La course | `teamRace` |
| 7 | Si ça s’arrêtait ce soir | `teamSoon` |
| 8 | Forme | `teamForm` |
| 9 | Joueurs clés de la saison | `teamKeys` |
| 10 | Caps en vue | `teamCaps` |
| 11 | Dernier cinq majeur | `teamXI` |
| 12 | Les matchs serrés | `teamClose` |
| 13 | Saison 2026-27 nba | `teamOverview` |
| 14 | Classement actuel · conférence est | `teamOverview` |
| 15 | Historique | `teamOverview` |
| 16 | Fiche du club | `teamOverview` |
| 17 | Dernières actus | `teamOverview` |

### Club de basket (Knicks) · Stats

Hauteur : 2,3 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | La saison en chiffres | `teamStats` |
| 2 | L’évolution | `stEvo` |

### Club de basket (Knicks) · Effectif

Hauteur : 2,2 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Arrières | `teamSquad` |
| 2 | Ailiers | `teamSquad` |
| 3 | Pivots | `teamSquad` |

## La page d’un joueur

### Joueur (LeBron James) · Aperçu

Onglets, dans l’ordre : Aperçu, Matchs, Actus.

Hauteur : 5,8 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Prochain match | `paNext` | toute la largeur |
| 2 | Saison | `paSum` | toute la largeur |
| 3 | Avec ou sans lui | `slBox` | toute la largeur |
| 4 | Ses records | `mqBox` | toute la largeur |
| 5 | Ses prochains caps | `paCaps` | toute la largeur |
| 6 | Derniers matchs (défile de côté) | `paLast` | toute la largeur |
| 7 | Statistiques (défile de côté) | `paSplits` | toute la largeur |
| 8 | Distinctions | `paAwards` | toute la largeur |
| 9 | Fiche | `paFiche` | toute la largeur |
| 10 | Dernières actus | `paPage` | toute la largeur |

### Joueur (LeBron James) · Matchs

Hauteur : 2,1 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Saison régulière (défile de côté) | `paGames` | toute la largeur |
| 2 | Preseason (défile de côté) | `paGames` | toute la largeur |

### Joueur (LeBron James) · Actus

Hauteur : 5,6 écrans.

La liste des articles, du plus récent au plus ancien.

## La page complète d’une ligue

### Ligue (Premier League) · Matchs

Onglets, dans l’ordre : Matchs, Actus, Classement, Équipes.

Hauteur : 1,5 écran.

Les matchs, jour par jour ou mois par mois.

### Ligue (Premier League) · Actus

Hauteur : 1,6 écran.

La liste des articles, du plus récent au plus ancien.

### Ligue (Premier League) · Classement

Hauteur : 1,8 écran.

Le tableau du classement, avec ses vues.

### Ligue (Premier League) · Équipes

Hauteur : 2,1 écrans.

La liste des équipes, avec le bouton pour suivre.

## La page d’un match

### Match de football joué · Match

Onglets, dans l’ordre : Match, Stats, Minute par minute, Compos, Classement.

Hauteur : 6,6 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Le score et l’en-tête du match | `renderMatch` | toute la largeur |
| 2 | Résumé vidéo | `ytMatch` | toute la largeur |
| 3 | Les faits du match | `fxBox` | droite |
| 4 | À voir ou pas ? | `nsBox` | gauche |
| 5 | Pression | `mxPressure` | droite |
| 6 | Lecture FanSight | `mxRead` | gauche |
| 7 | En chiffres | `mxKey` | droite |
| 8 | Temps forts | `mxTimeline` | gauche |
| 9 | Forme Hull Liverpool | `cxForm` | droite |
| 10 | Face-à-face | `amH2H` | gauche |
| 11 | Le stade | `amVenue` | droite |

### Match de football joué · Stats

Hauteur : 4,1 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Le score et l’en-tête du match | `renderMatch` | toute la largeur |
| 2 | Résumé vidéo | `ytMatch` | toute la largeur |
| 3 | Attaque | `mxStats` | gauche |
| 4 | Carte des tirs | `mxShotMap` | droite |
| 5 | Ballon | `mxStats` | gauche |
| 6 | Territoire | `mxTerr` | droite |
| 7 | Défense | `mxStats` | gauche |
| 8 | Discipline | `mxStats` | droite |

### Match de football joué · Min. par min.

Hauteur : 8,5 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Le score et l’en-tête du match | `renderMatch` | toute la largeur |
| 2 | Résumé vidéo | `ytMatch` | toute la largeur |

### Match de football joué · Compos

Hauteur : 3,3 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Le score et l’en-tête du match | `renderMatch` | toute la largeur |
| 2 | Résumé vidéo | `ytMatch` | toute la largeur |
| 3 | Compositions | `lineupHTML` | gauche |
| 4 | Remplaçants | `lineupHTML` | droite |

### Match de basket joué · Match

Onglets, dans l’ordre : Match, Stats, Joueurs, Action par action, Classement.

Hauteur : 5,1 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Le score et l’en-tête du match | `renderMatch` |
| 2 | Les faits du match | `fxBox` |
| 3 | À voir ou pas ? | `nsBox` |
| 4 | Écart au score | `bkWorm` |
| 5 | Probabilité de victoire | `bkWp` |
| 6 | Lecture FanSight | `bkRead` |
| 7 | En chiffres | `bkKey` |
| 8 | Meilleurs joueurs Nets Knicks | `bkLead` |
| 9 | Forme Nets Knicks | `cxForm` |
| 10 | Dernière confrontation | `amLast` |
| 11 | L’aréna | `amVenue` |

### Match de basket joué · Stats

Hauteur : 3,2 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Le score et l’en-tête du match | `renderMatch` |
| 2 | Carte des tirs | `bkShots` |
| 3 | Répartition des points | `bkSplit` |
| 4 | Indices du match | `bkIdx` |
| 5 | Équipes | `bkTeam` |

### Match de basket joué · Joueurs

Hauteur : 2,7 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Le score et l’en-tête du match | `renderMatch` |
| 2 | Nets (défile de côté) | `bkPlayers` |
| 3 | Knicks (défile de côté) | `bkPlayers` |

### Match de basket joué · Action par action

Hauteur : 32,6 écrans.

| | Boîte | Code |
|---|---|---|
| 1 | Le score et l’en-tête du match | `renderMatch` |
| 2 | Carte des actions (défile de côté) | `nfLv` |

### Match de basket joué · Classement

Hauteur : 1,5 écran.

| | Boîte | Code |
|---|---|---|
| 1 | Le score et l’en-tête du match | `renderMatch` |

### Match à venir (football)

Onglets, dans l’ordre : Avant-match, Classement.

Hauteur : 6,2 écrans.

| | Boîte | Code | iPad |
|---|---|---|---|
| 1 | Le score et l’en-tête du match | `renderMatch` | toute la largeur |
| 2 | Le coup d’envoi : compétition, journée, diffuseurs | `amKick` | gauche |
| 3 | L’enjeu du match | `ejBox` | droite |
| 4 | Le stade | `amVenue` | gauche |
| 5 | Forme | `amForm` | droite |
| 6 | Les séries | `amStreaks` | gauche |
| 7 | Joueurs clés | `amKeySoc` | droite |
| 8 | Face-à-face | `amH2H` | gauche |
| 9 | Résumés des dernières rencontres | `amRecaps` | droite |

## Les compétitions : l’ordre des boîtes selon le sport

L’ordre est écrit dans quatre listes du code (`LH_SPORT`, `LH_CUP`, `LH_WIN`, `LH_NCAA`) ; `LH_SIDE` dit lesquelles passent à droite sur iPad. La F1, le tennis et l’UFC ont leur propre composition (`f1Comp`, `tnComp`, `mmComp`).

- `soccer` : head, aff, week, news, table, race, soon, ko, video, dossier, past, players, clubs
- `basketball` : head, aff, stars, week, news, table, race, soon, ko, video, dossier, past, players, clubs
- `rugby` : head, aff, week, news, table, dossier, past, clubs
- `_` : head, aff, week, news, table, race, soon, ko, video, dossier, past, clubs
- `LH_CUP` : head, aff, news, alive, ko, video, dossier, past
- `LH_WIN` : head, aff, news, video, dossier
- `LH_NCAA` : head, aff, news, top25, table, video, dossier, players, clubs
- `LH_SIDE` : top25, table, alive, video, players, clubs

## Le code, section par section

Les grandes sections de `index.html`, avec leur première ligne dans cette sauvegarde.

- ligne 57 : splash
- ligne 71 : shell
- ligne 586 : premiers pas (onboarding)
- ligne 627 : coque d'application : en-têtes fixes, compactage, grand écran
- ligne 6048 : icônes (SVG uniquement)
- ligne 6352 : catalogue : équipes et ligues
- ligne 6515 : sources de lecture
- ligne 6545 : stockage local
- ligne 6617 : dates
- ligne 6641 : réseau : direct, puis notre proxy Cloudflare, puis la cascade de proxies gratuits
- ligne 6736 : toast
- ligne 6740 : logos
- ligne 6759 : ESPN : tableau des matchs
- ligne 6891 : démo étiquetée (si ESPN ne répond pas)
- ligne 6915 : correspondances suivis
- ligne 6999 : flux RSS
- ligne 7310 : rapprochements, types, histoires
- ligne 7442 : statut d'un match
- ligne 7512 : ACCUEIL
- ligne 7625 : calendrier des clubs suivis : Depuis ta visite, Prochainement et Vidéos de « Pour toi »
- ligne 7816 : onglet Matchs : tes favoris, puis chaque compétition dans sa boîte
- ligne 7896 : tous les clubs d'une ligue
- ligne 7987 : coque d'application
- ligne 8018 : pilules de suivis (Actus)
- ligne 8028 : ACTUS
- ligne 8172 : DÉCOUVRIR
- ligne 8592 : MON ESPACE
- ligne 9153 : chargements
- ligne 9301 : blocs communs
- ligne 9527 : football
- ligne 9578 : basket (NBA, WNBA)
- ligne 9614 : autres sports (NFL, MLB, NHL, et ce qui viendra)
- ligne 9685 : pression (calcul FanSight) : tirs et corners par tranche de 5 minutes
- ligne 9815 : statistiques d'équipe (ESPN) et xG (API-Football)
- ligne 9841 : lecture du match (règles fixes, chaque phrase avec son chiffre)
- ligne 9872 : meilleures notes (API-Football)
- ligne 9882 : temps forts : les repères d'ESPN (en anglais) réécrits, les autres laissés de côté
- ligne 9893 : onglet Match
- ligne 9978 : onglet Stats : groupes, carte des tirs, territoire
- ligne 10038 : onglet Joueurs : notes et chiffres d'API-Football
- ligne 10048 : onglet Minute par minute : le texte d'ESPN réécrit en français
- ligne 10130 : API-Football par notre Worker : xG, stats en plus, notes des joueurs
- ligne 10197 : plus grosse série : l'adversaire à 1 point pour 4 au plus, en 8 minutes de jeu au plus
- ligne 10213 : écart au score : le club qui reçoit au-dessus de l'axe
- ligne 10238 : probabilité de victoire : celle d'ESPN, reprise telle quelle
- ligne 10263 : lecture du match : deux phrases au plus, chacune d'après une règle fixe
- ligne 10286 : En chiffres : l'équipe qui se déplace à gauche, comme l'en-tête
- ligne 10323 : carte des tirs : demi-terrain, panier en haut, une équipe à la fois
- ligne 10358 : répartition des points : 2 points, 3 points, lancers francs, puis cinq de départ et banc
- ligne 10377 : indices du match (calcul FanSight, comme ceux de l'avant-match)
- ligne 10402 : onglet Joueurs : toute la feuille de match, cinq de départ puis banc
- ligne 10424 : action par action, réécrite en français
- ligne 10569 : l'action réécrite en français
- ligne 10641 : onglet Match
- ligne 11025 : onglet Stats
- ligne 11051 : onglet Joueurs : la feuille d'ESPN rangée par rôle
- ligne 11076 : onglet Séries : chaque série, ses actions en français
- ligne 11103 : Contexte du match pendant et après (demande n° 60) : forme, confrontations et lieu en bas de l'onglet Match
- ligne 11214 : supériorité numérique, déduite des pénalités
- ligne 11235 : les actions en français
- ligne 11272 : onglet Match
- ligne 11410 : onglet Stats
- ligne 11472 : onglet Joueurs : la feuille d'ESPN par rôle
- ligne 11499 : onglet Action par action
- ligne 11663 : onglet Match
- ligne 11774 : onglet Stats
- ligne 11850 : onglet Joueurs : la feuille d'ESPN, frappeurs puis lanceurs
- ligne 11873 : onglet Lancer par lancer : une boîte par demi-manche, qui se déplie
- ligne 12057 : Stats : celles du Tournoi (ESPN ne les donne pas pour les clubs)
- ligne 12070 : Compos : les deux quinze sur le terrain, placés par leur numéro
- ligne 12826 : Aperçu du club : joueurs clés, dernière composition, palmarès (demande n° 34)
- ligne 14221 : calendrier de la saison d'une ligue
- ligne 14832 : sélecteur
- ligne 14887 : données d'une compétition
- ligne 14994 : unité de matchs affichée (journée, semaine ou jour)
- ligne 15004 : boîtes
- ligne 15422 : la page d'une compétition dans l'accueil
- ligne 15589 : page de la compétition (accueil)
- ligne 15675 : page complète : calendrier, pilotes, écuries, actus
- ligne 15691 : un Grand Prix : le programme, puis un onglet par séance jouée
- ligne 15759 : la page d'un pilote ou d'une écurie
- ligne 15862 : Pour toi, onglet Matchs, premiers pas
- ligne 16055 : page de la compétition (accueil)
- ligne 16121 : page complète : calendrier, classement, actus
- ligne 16139 : un tournoi : le tournoi, puis un onglet par tour
- ligne 16162 : la page d'un joueur ou d'une joueuse
- ligne 16293 : Pour toi, onglet Matchs, premiers pas
- ligne 16579 : page de la compétition (accueil)
- ligne 16621 : page complète : calendrier, actus
- ligne 16638 : un gala : la carte, du combat principal au premier combat
- ligne 16660 : la page d'un combattant
- ligne 16712 : la page d'un combat (demande n° 68) : le round et le temps en direct, l'issue et les cartons des juges, le fac
- ligne 16792 : Pour toi, onglet Matchs, premiers pas
- ligne 17285 : la lecture des saisons
- ligne 17341 : les souvenirs du jour
- ligne 17367 : la boîte
- ligne 19381 : les cartes
- ligne 19444 : le lecteur
- ligne 19476 : l'image à partager (1080 × 1350, comme le partage d'un score)
- ligne 19508 : la boîte de Pour toi et celle de l'Aperçu du club
- ligne 19547 : le choix du second côté : une feuille, tes clubs d'abord, puis ceux de la ligue ; pour un joueur, un club puis
- ligne 19592 : les données : les deux clubs comme leurs pages, puis les statistiques d'équipe et les confrontations
- ligne 19627 : une ligne en miroir
- ligne 19645 : deux clubs
- ligne 19811 : les données
- ligne 19861 : les grands rendez-vous : une ligne par confrontation à élimination directe
- ligne 19878 : la frise : un trait par match, vers le haut pour le premier club, vers le bas pour l'autre, haut comme l'écart
- ligne 19903 : la page
- ligne 19961 : deux joueurs
- ligne 20540 : nouvelle version : empreinte du code (CSS et JS en ligne) comparée à celle en ligne

## Ce que l’app garde dans l’appareil

Clés à ne jamais renommer : `sifflet.archive`, `sifflet.compo`, `sifflet.duels`, `sifflet.geo`, `sifflet.histo`, `sifflet.jour`, `sifflet.lteams`, `sifflet.marques`, `sifflet.mmr`, `sifflet.ncconf`, `sifflet.news`, `sifflet.nsp`, `sifflet.og`, `sifflet.ogmiss`, `sifflet.palm`, `sifflet.proxy`, `sifflet.retro`, `sifflet.ru`, `sifflet.tl`, `sifflet.v1`, `sifflet.venue`, `sifflet.wkr`, `sifflet.yt`.

