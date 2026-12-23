# FANSIGHT — Design system v2 (DESIGN.md)

Ce design system reprend les principes de Nike en version sombre : la photo porte l'écran, le blanc porte l'information, et une surface grise sert de scène. Il n'y a ni ombre ni décor, à une exception près : le Liquid Glass des surfaces fixes (voir plus bas). Toute la couleur vient des photos ; le rouge et l'accent (Golden Rose en sombre, Rose Red en clair) sont des signaux, jamais un décor.

**Exceptions :** la couleur des clubs et des ligues est permise à deux endroits seulement : en fond des tuiles (rail de l'accueil, grille Équipes) et dans l'en-tête des pages club et ligue (champs `col` et `pc` du catalogue). Partout ailleurs, la règle reste la même.

## Couleurs

| Rôle | Valeur | Usage |
|---|---|---|
| Fond | `#121315` | Fond de l'app, partout (splash en `#000`). C'est aussi la couleur de thème (balise `theme-color` et manifeste). `#090a0c` jusqu'au 22 décembre 2026 : Yancey a demandé d'inverser le fond et les boîtes |
| Surface | `#1b1c1e` | Champs, boutons secondaires, encarts, emplacements d'image |
| Surface haute | `#2a2b2e` | Sigles d'équipe, interrupteurs éteints, barres vides |
| Filet | `rgba(255,255,255,.14)` | Séparateurs de lignes, contours |
| Filet doux | `rgba(255,255,255,.07)` | Ligne sous les barres collantes |
| Blanc | `#ffffff` | Titres, scores, bouton principal |
| Pierre | `#b8b9bc` | Texte secondaire |
| Gris | `#8e8e92` | Métadonnées, légendes, équipe perdante |
| Direct | `#ff5a52` | Le direct, et rien d'autre |
| Accent, Golden Rose (sombre) | `#ffcc32` | Rare (depuis le 23 décembre 2026, à la place du citron `#d9ff63`) : jour d'aujourd'hui, onglet actif (soulignement), icône de navigation active, trait du splash, barre de progression des premiers pas, badge « PROCHAINE » du calendrier de ligue |
| Carton | `#f2c94c` | Carton jaune |

Le vert `#8fd694` sert uniquement au point « source à jour » dans Mon espace.

**Boîte (depuis le 21 décembre 2026) :** noir pur `#000` depuis le 22 décembre 2026 (« un noir profond et bien profond », Yancey ; `#121315` avant, qui est devenu le fond), avec un filet intérieur de 1 px blanc à 6 %. Elle sert aux boîtes de l'accueil d'une compétition et de la page club, aux cartes des jours, au profil, aux notes et à la barre de filtre. Elle est plus discrète que Surface, qui reste pour les pilules, segments et champs posés dedans.

**Mode clair (depuis le 21 décembre 2026) :** toute l'app, au choix dans Mon espace (Automatique, qui suit l'appareil, Sombre ou Clair).

| Rôle | Sombre | Clair |
|---|---|---|
| Fond (et `theme-color`) | `#121315` | `#f4f4f5` |
| Boîte | `#000`, filet blanc à 6 % | `#ffffff`, filet noir à 6 % |
| Surface | `#1b1c1e` | `#ebebed` |
| Surface haute | `#2a2b2e` | `#dedee1` |
| Filet / filet doux | blanc à 14 % / 7 % | noir à 12 % / 6 % |
| Texte | `#ffffff` | `#0d0d0f` |
| Pierre | `#b8b9bc` | `#3d3d42` |
| Gris | `#8e8e92` | `#6b6b70` |
| Élément inversé (pastille active, bouton principal, victoire dans la forme) | blanc, texte `#111` | `#0d0d0f`, texte blanc |
| Accent, Rose Red (trait fin du jour, de l'onglet et de l'icône active, aplats) | Golden Rose `#ffcc32` | `#d8213f` |

Inchangés en clair : le rouge du direct, les couleurs des clubs (tuiles, en-têtes) et tout ce qui est posé sur une photo ou un fond noir (lecteur vidéo, splash), qui garde les couleurs du mode sombre. Les affiches de l'accueil sont sur papier clair dans les deux thèmes. Le Liquid Glass devient un voile clair (reflet blanc, ombre légère). Interrupteur éteint en clair : bouton blanc avec une ombre.

## Typographie

- **Anton** : scores et gros titres d'état uniquement. Jamais pour un titre d'article : l'exception de « Tendance actuelle » (22 décembre 2026) a disparu avec elle (demande n° 31). Dans « Pour toi », les lignes de match gardent l'Inter des pages de compétition. Score du centre de match 71 px au plus, titres de vue 26 à 29 px en capitales, numéros de liste 15 à 20 px.
- **Inter** : toute l'interface.
- **Polices réduites (21 décembre 2026, demande n° 26) :** toutes les tailles de texte de l'app, titres en Anton, scores et affiches compris, ont baissé d'environ 15 % (deux crans) : 12 et 13 px passent à 11, 14 à 12, 15 à 13, 16 à 14, 17 à 15, 18 à 15, 20 à 17, 22 à 19, 24 à 20, 34 à 29, 40 à 34, 84 à 71 ; les tailles en `cqw` des affiches (retirées depuis, demande n° 27) étaient multipliées par 0,85. Plancher de 11 px pour le texte ; les petites pastilles (moins de 11 px) ne changent pas. Seule exception : les champs de recherche gardent 16 px, sinon Safari sur iPhone zoome à la saisie. Les tailles de ce fichier sont les nouvelles.

  | Rôle | Taille et graisse |
  |---|---|
  | Titre de section | 20 px, 600, interligne 1,2, approche −0,02em |
  | Titre de ligne | 14 px, 600 |
  | Score de ligne | 16 à 17 px, 700, chiffres tabulaires |
  | Texte | 13 à 14 px, 400, interligne 1,45 à 1,5 |
  | Légende | 11 à 12 px, 500 |
  | Petite légende | 11 px (jamais moins de 11 px) |
  | Surtitre | 11 px, 600, en capitales, espacement 0,08em, gris |

- **Newsreader** : titres d'articles et corps du lecteur (titre 27 px en 600, corps 17 px avec un interligne de 1,6). Jamais Anton pour un titre d'article.
- **Exception, accueil d'une compétition et page club (validée le 21 décembre 2026) :** une seule police, Inter, comme dans l'app de la Premier League. Les titres d'actus de ces pages sont en Inter gras (19 px en 700 pour la grande carte, 17 px pour celle d'« Autour des matchs », 14 px en 600 pour les lignes). La hiérarchie vient de la graisse, pas de la taille. Anton n'y reste que pour le nom de la compétition dans l'en-tête.

## Noms

Un nom de club ou de ligue n'est jamais coupé par « … », ni au milieu d'un mot (pas de `overflow-wrap: break-word` sur les noms de clubs). S'il est trop long pour sa place, il passe à la ligne, avec un interligne de 1,25 à 1,3. Dans le rail, le nom est centré sous la tuile, sur 72 px de large, et peut tenir sur deux lignes.

## Formes et espacement

- **Rayons :**
  - 0 pour les sections et les lignes ;
  - 14 px pour les photos des actus en grand et le héros de Découvrir, 10 px pour les vignettes des actus en ligne (depuis le 19 décembre 2026 ; avant, 0) ;
  - 18 px pour les sigles carrés et les grands logos (64 px) ;
  - 24 px pour les champs, encarts et feuilles ;
  - 28 px pour la capsule de la barre du bas ;
  - 30 px pour toutes les pilules (boutons et filtres) ;
  - rond pour les boutons icône et les points.
- **Profondeur :** aucune ombre portée. La profondeur vient du filet de 1 px et des photos. Seule la capsule de verre de la barre du bas et la barre « Nouvelle version » ont une ombre douce, comme dans Carnet.
- **Grille de 8 px :** 2, 4, 8, 12, 18, 24, 30, et 48 entre sections. Marges latérales de 20 px. Largeur de l'app plafonnée à 520 px.

## Composants

- **Boutons :**
  - Une seule pilule blanche par écran (hauteur 48 px, padding 0 28 px, 14 px en 600, texte `#111`).
  - Pilule secondaire en Surface. Petit bouton de 36 px.
  - Bouton icône rond de 44 px, en Surface ; inversé en blanc quand il est actif.
- **Filtres (chips) :** hauteur 40 px, contour en filet. Le filtre actif est inversé, blanc avec texte noir.
- **Pilules d'état :** 24 px de haut, contour en filet, texte Pierre (Démo, Suivi, FR ou EN). Le direct s'écrit en rouge avec un point.
- **Rail des suivis (Accueil) :** des tuiles carrées de 48 px (rayon 14), dans des colonnes de 64 px espacées de 10 px, sur la couleur du club ou de la ligue. Le logo occupe 70 % de la tuile et le nom est en 11 px dessous.
  - Couleur : la couleur principale ESPN du club, ou sa couleur secondaire quand le logo disparaît sur son propre fond (Liverpool, Chelsea, Chiefs, Spurs, Yankees, Dodgers, Maple Leafs). Sur une tuile claire, le sigle de repli passe en `#111`.
  - Direct : anneau rouge extérieur de 2 px, séparé de la tuile par 2 px de fond, et badge « DIRECT » en dessous.
  - Histoire (21 décembre 2026, retirée le 22 décembre 2026, demande n° 31) : l'anneau blanc ou gris des histoires n'existe plus ; seul le direct garde son anneau.
  - Sans spoiler : pastille blanche de 20 px avec un œil barré, en bas à droite.
  - Touché : le rail filtre la page et un trait blanc s'affiche sous le nom.
  - « Suivre » : tuile vide avec un contour en filet et un +.
  - Ordre libre : clubs et ligues sont mélangés dans l'ordre choisi par l'utilisateur.
  - Mode rangement : un appui long sur une tuile fait légèrement osciller les tuiles (±2°, coupé si l'utilisateur a réduit les animations). La tuile prise grossit un peu (×1,1) et suit le doigt, et les autres s'écartent. « Suivre » devient une tuile blanche avec une coche, « Terminé », et une ligne d'aide en 11 px gris apparaît sous le rail.
- **Pilules de suivis (Actus) :** une rangée qui défile, avec une pilule « Tout » (icône grille), un séparateur de 1 × 24 px, puis une pilule par suivi. Chaque pilule fait 40 px de haut et a un rayon de 30 ; elle contient un logo rond de 24 px et le nom en 12 px 600, sur Surface. La pilule active est inversée en blanc. Aucune couleur de club dans les pilules.
- **Barre des jours :** collante, 7 jours. Le jour actif est en blanc avec son libellé et un trait de 2 px dans l'accent. Un point signale un jour avec un match suivi.
- **Ligne de match :** grille `1fr | 88px | 16px`.
  - Métadonnées (direct ou compétition), puis deux lignes d'équipe (logo de 30 px, nom, score), puis une ligne « enjeu » en 11 px Pierre (buteurs, meilleurs marqueurs, bilans).
  - Colonne de statut séparée par un filet : heure, minute en rouge, « Fin » ou « Final ».
  - L'équipe perdante passe en gris.
  - En basket, l'équipe à l'extérieur est en premier.
- **Ligne compacte (Tous les matchs, depuis le 17 décembre 2026) :** grille `1fr | auto | 1fr`, chaque côté au moins aussi large que son mot le plus long (`minmax(min-content, 1fr)`). Premier club aligné à droite contre son logo, centre, second club. Au centre : l'heure avant le match (13 px, semi-gras, gris clair), sinon le score (19 px) avec le statut dessous en 11 px (rouge pendant le direct, gris après). Sous 360 px de large : noms en 12 px, logos de 18 px, espacements de 6 px.
- **Barre « Nouvelle version disponible » :** fond Surface (`#1b1c1e`) avec un filet de 1 px, rayon de 18 px, au plus 480 px de large. Icône de synchronisation de 18 px, texte en 12 px semi-gras, puis « Plus tard » (bouton petit, contour) et « Mettre à jour » (bouton petit, blanc), qui passent sous le texte quand la place manque. Elle est posée à 92 px du bas, au-dessus de la navigation, et à 16 px du bas dans le centre de match, les pages club et ligue et le lecteur. Elle entre comme le toast, en glissant de 20 px avec un fondu.
- **Meilleurs joueurs (centre de match) :** libellé gris en 12 px dans une colonne de 72 px (il passe à la ligne entre deux mots), logo, nom du joueur, valeur à droite. Une valeur longue (NFL) passe sous le nom, en 11 px gris.
- **Accordéon des compétitions :** une seule ouverte à la fois. Chaque compétition affiche son logo, son nom et son nombre de matchs, en précisant combien sont en direct.
- **Mode sans spoiler :** le score est remplacé par « Score masqué » et une pilule « Révéler ». La ligne de métadonnées affiche « SANS SPOILER » avec un œil barré.
- **Onglets texte (Actus) :** 15 px en 600, gris ; actif en blanc avec un soulignement de 2 px dans l'accent. Un point blanc signale les non-lues.
- **Actu en grand :** photo en 16:9 (rayon 14), puis métadonnées (point non lu, type en capitales avec icône, heure), titre 18 px, source. C'est la première carte de chaque section (le plus récent), dans Actus comme dans Découvrir.
- **Actu en ligne :** comme la vue Liste de Carnet. Titre 14 px (en 600 si non lue, 500 en Pierre si lue), avec en option un logo de 30 px et une vignette carrée de 120 px (rayon 10) à droite (104 px dans Carnet). Sous 360 px de large, une carte avec logo et vignette masque le logo. La colonne « Dernières actus » de l'accueil sur grand écran garde des vignettes de 84 px.
- **L'édition d'Actus (23 décembre 2026) :** en-tête en Anton de 44 px en capitales (sur-titre de 11 px dans l'accent, date en 12 px, jauge de lecture de 4 px). Une : photo 4:5 (560 px de haut au plus, rayon 24), dégradé noir en bas, pastille de 22 px dans l'accent (rayon 6, texte sombre en sombre, blanc en clair), titre en Anton de 34 px en capitales (28 puis 24 px pour un titre long, 29 px sous 360 px), jauge de cinq barres (Golden Rose sur la photo). Les titres : liste sans image, puce carrée de 6 px dans l'accent, 15 px en 600. Cartes hautes (Ça brûle) : 3:4, rayon 18, 78 % de la largeur (300 px au plus), numéro en Anton de 44 px, titre en Anton de 24 px sur quatre lignes au plus (les titres en Anton posés sur une photo sont la seule exception à la règle des trois lignes). Carte d'article : photo 16:9 (rayon 14), étiquette posée sur la photo, rubrique en 11 px en 700 dans l'accent (le logo du club en 16 px), titre en Inter de 17 px en 700 (15 px dans une rangée, 13 px dans la grille de deux, aux photos carrées). Tout ce qui est posé sur une photo reste blanc sur noir dans les deux thèmes ; une carte sans photo perd son cadre (la grille garde un cadre gris avec le nom du média). Les rangées défilent à l'horizontale, aimantées, sans barre.
- **Titres d'actus :** trois lignes au plus partout (grande carte et ligne), puis « … », avec des retours à la ligne équilibrés (`text-wrap: pretty`). Cette règle ne vaut que pour les titres d'articles : un nom de club ou de ligue n'est jamais coupé.
- **Types d'actu :** Blessure (croix), Résultat (barres), Composition (cercle quadrillé), Transfert (flèches), Officiel (coche). Icônes de 12 px.
- **Affiches de tes clubs (21 décembre 2026, retirées le même jour par la demande n° 27) :** le carrousel d'affiches sous le rail, inspiré des affiches « Matchday », n'existe plus.
- **« Pour toi » en boîtes (22 décembre 2026, demande n° 31) :** Yancey trouvait la page mal construite (« Tes clubs en chiffres », histoires inutiles). Elle reprend le modèle des pages de compétition : une seule colonne de boîtes `.lbx` (`--box`, filet `--boxl`, rayon 24, 24 px dedans, 16 px entre deux boîtes, titre de 19 px 600 à gauche, pilule « Tout voir » ou « Tous les matchs » à droite), un seul défilement horizontal (le rail). Inter partout, titres d'actus compris ; noir, blanc et gris, le rouge pour le direct. Une boîte sans données disparaît.
  - **Tes clubs :** le rail, sans anneau d'histoire (le rouge du direct reste). Toucher une tuile ouvre la page du club.
  - **Aujourd'hui :** sous-titre « N matchs de tes suivis » (avec « N en direct » en rouge), cinq lignes de match au plus (`mline`, comme la boîte des matchs d'une compétition), séparées par un filet de 1 px (`--line2`, 14 px au-dessus et au-dessous). La ligne d'état dit l'état puis la compétition. Sans match des suivis : « Prochainement », avec le jour dans la ligne d'état.
  - **Pendant ta nuit (ou Depuis ta visite) :** les mêmes lignes ; en mode sans spoiler, l'œil à la place du score et une pilule « Révéler » de 32 px (Surface, rayon 16, 12 px 600) sous la ligne.
  - **À la une :** photo 16:9 (rayon 16) et titre en 19 px 700, précédé d'une pastille « N médias » (22 px, rayon 11, sur `--fg`) quand le sujet est repris ; puis trois lignes (titre en 14 px 600, vignette carrée de 88 px, rayon 12, à droite).
  - **Une boîte par club :** logo de 32 px sans pastille et nom du club en titre, « Tout voir », trois lignes d'actus (celles avec photo d'abord).
  - **Vidéos :** une vignette 16:9 (rayon 16) avec le bouton de lecture rond de 40 px en bas à gauche, le titre en 17 px 700 et « Type · Ligue · durée » ; puis trois lignes avec une vignette 16:9 de 120 × 68 px (rayon 12) et un bouton de 30 px au centre.
  - **Classement :** le tableau des pages de compétition, réduit à tes clubs et à leurs deux voisins, séparateur « ··· » entre deux blocs, la conférence en sur-titre de 11 px en capitales ; un segment par ligue de tes clubs au-dessus (ou le nom de la ligue en sous-titre s'il n'y en a qu'une).
  - **Grand écran :** comme une page de compétition (`.lh`) : Vidéos et Classement dans la colonne de droite de 380 px.
  - **Retirés :** les histoires (plein écran `#story`), les cartes à retourner de « Pendant ta nuit », les tickets « À suivre », le briefing, le carrousel de « Tendance actuelle » (et son exception Anton), le carrousel et les pilules des Vidéos, « Statistiques » (échelle et records), la colonne « Dernières actus » de l'accueil sur grand écran.
- **Direct épinglé (21 décembre 2026, retiré le 22 décembre 2026 à la demande de Yancey) :** il était dans l'en-tête fixe de « Pour toi », sous le sélecteur, une carte par match en direct de tes clubs (toute la largeur ; 36 px de moins quand il y en a plusieurs, qui défilent). Rayon 20, sur `--box`, filet rouge à 45 %. À gauche un anneau de 40 px (temps de jeu en rouge, minute ou période en 11 px 700 au centre) ; à droite les sigles en 14 px 600 avec leurs logos de 22 px autour du score en Anton 20 px, et dessous l'état et la ligue en 11 px gris. Au but : la carte rosit trois fois et le score rebondit, la ligne passe en rouge gras (« But · Joueur 67′ »). En compact : anneau de 32 px, marges réduites.
- **Avant-match (centre de match, 22 décembre 2026, demande n° 30) :** des boîtes `.lbx` (classe `amb`) dans le centre de match, 22 px dedans en haut et en bas, 20 px sur les côtés (20 et 16 px sous 360 px), 16 px entre elles, titre à gauche. Compte à rebours en Anton 48 px avec sa légende en 13 px 600 grise, puis des lignes « libellé · valeur » (`.amr`, 13 px, filet `--line`, valeur à droite en 600, précision en 11 px grise dessous). Lieu : photo 16:9 rayon 16, nom en 17 px 700, ville et pays en 13 px gris, tuiles sur Surface (rayon 16, 14 px dedans, deux par ligne au moins de 130 px), libellé en 11 px 600 gris, valeur en Anton 24 px (en Inter 15 px 600 quand c'est un mot : « Gazon hybride »), l'icône météo SVG au trait de 26 px. Forme : cases `.fc` de la page club, logo de 24 px et nom du club en 13 px 600 à gauche, total à droite (chiffre en Anton 17 px). Blessures : photo ronde de 36 px, nom en 13 px 600, poste, zone et retour en 11 px gris, pastille de 24 px (OUT plein en `--fg`, GTD en contour). Bilans et indices : le tableau des stats du centre de match (valeurs, libellé au milieu, barres), le rang en 11 px gris sous la valeur. Joueurs clés du football et des autres sports : en duel, deux cartes sur Surface (rayon 16), photo de 48 px avec la pastille du club, nom en 13 px 600, la valeur en Anton 30 px et son unité en 11 px ; la catégorie en capitales 11 px grises au-dessus. Joueurs clés du basket : segment des deux équipes, une ligne par joueur (photo de 48 px), puis cinq chiffres (PTS, REB, AST, STL, BLK) dont la stat qui lui vaut sa place en évidence. Face-à-face : trois chiffres en Anton (victoires, nuls, victoires de l'autre), une barre en deux tons, puis une ligne par rencontre (date et compétition à gauche, 76 px). Scores des confrontations et des résumés en Anton 34 et 28 px (28 px partout sous 360 px), le perdant en gris. Buts et cartons des résumés en liste : minute, ballon ou carton rouge, buteur et club en 11 px gris.
- **Onglet Matchs (depuis le 21 décembre 2026) :** titre et barre des jours fixes. Sections « Tes favoris », « Tes compétitions », « Toutes les compétitions » ; une boîte par compétition (`--box`, filet `--boxl`), en-tête cliquable (logo, nom, nombre de matchs, chevron) et des lignes de match sans métadonnées.
- **Résumés vidéo officiels (22 décembre 2026) :** le modèle de la boîte Vidéos de Pour toi partout (grande vignette 16:9 au rayon 16, bouton de lecture rond, titre en Inter 15 px 700 sur trois lignes, puis lignes avec vignette de 120 × 68 à droite), avec la chaîne en gris dessous (« YouTube · Liverpool FC »). Sur la fiche du match, la boîte « Résumé vidéo » est à 22 px sous le score, avant les onglets. Dans les Temps forts, les cartes `.lhvc` habituelles, la chaîne en 11 px gris sous le titre. Lecteur : le cadre YouTube en 16:9 au rayon 14 sur fond noir, puis le titre, la chaîne et le lien souligné « Ouvrir dans YouTube ». Un seul résumé par match : sur la fiche du match, la boîte ne montre qu'une grande vignette. Les résumés de CANAL+ Sport ont la même présentation (« YouTube · CANAL+ Sport ») mais s'ouvrent directement dans YouTube.
- **Demande n° 34 (22 décembre 2026) :** carrousel des clubs de Pour toi : la boîte garde son rayon, ses 24 px passent sur chaque panneau (20 px sous 360 px), points de 6 px (le choisi en trait de 18 px, `--fg`) à 16 px sous les actus. Zones de qualification : barre de 3 × 22 px (rayon 2) à 7 px à gauche du rang, couleurs adoucies : vert `#3fbf7f`, vert clair `#94d6b0`, bleu `#5b95ec`, turquoise `#45b6c6`, orange `#eea14e`, rouge `#e9605f` (seule exception, avec les couleurs des clubs, au refus des couleurs vives) ; légende en 11 px gris puis « D’après le classement actuel » en 10,5 px. Segment Conférence, Ligue, Division : celui des boîtes (`.lhseg`), 18 px au-dessus. Joueurs clés de la saison : lignes de 12 px de marge et filet, photo de 44 px, catégorie en capitales 10,5 px 600 grises, nom 13 px 600, valeur 22 px 700 à droite avec son unité en 10,5 px. Dernier onze et cinq majeur : terrain sur Surface (rayon 18), rond central et surface en filet `--line`, lignes espacées de 20 px, photo de 46 px (40 px sous 360 px), nom 11,5 px 600 centré qui passe à la ligne sans être coupé, pastilles des buts et passes (10 px 700 sur la couleur des boîtes) qui chevauchent le bas de la photo. Formation et nombre de titres dans une pilule 12 px 600 sur Surface. Palmarès : nombre dans une case de 40 px (rayon 12, 17 px 700), compétition 13 px 600, dernier titre 11 px gris.
- **Calendrier du club (22 décembre 2026, demande n° 33) :** onglet Matchs de la page club. Navigation de l'onglet Matchs des ligues (flèches rondes, mois en titre, nombre de matchs dessous, « Mois en cours »). Football et NFL : une boîte `.mdday.tmcal` (18 px sur les côtés), le jour ou la semaine en titre (15 px 700, la date à droite en 10,5 px gris en NFL), 20 px au-dessus et 18 px dessous ; la ligne de match en plus petit qu'ailleurs (noms 12 px, logos 26 px, score 17 px, compétition 10,5 px gris ; empilée : logos 34 px, score 19 px) ; aucun filet, 22 px d'espace blanc entre deux matchs d'un même jour, 14 px de plus avant le jour suivant. NBA, NHL et MLB : grille de sept colonnes (L à D en 11 px gris), écart de 8 px entre les semaines, cases de 64 px (rayon 12) : le jour en 10,5 px, le logo de l'adversaire en 22 px, dessous l'heure ou V/D en 9,5 px 700. À domicile sur Surface, jour choisi entouré de 2 px (`--fg`), aujourd'hui souligné, direct en rouge. Légende en 10,5 px gris, puis la boîte du jour choisi.
- **Boîte de choix des coupes (depuis le 21 décembre 2026) :** sous la bulle du championnat, en Liquid Glass, rayon 20 ; une ligne par compétition (logo, nom, « Championnat » ou « Coupe nationale », coche sur la compétition affichée). Depuis le 22 décembre 2026 (demande n° 32) : « Supercoupe » pour une supercoupe nationale, « Compétition internationale » pour la Supercoupe de l'UEFA et la Coupe intercontinentale, « Coupe d’Europe » pour la Ligue des champions. Sans logo ESPN, le sigle (TDC, CS, SCA, SCI, CI) dans le rond gris.
- **Interrupteur :** 48 × 28 px. Éteint : fond Surface haute, bouton gris. Allumé : fond blanc, bouton `#111`.
- **Navigation :** 4 entrées (Accueil, Matchs, Actus, Mon espace ; Découvrir jusqu'au 21 décembre 2026) avec des icônes au trait de 1,8. Active : texte blanc et icône dans l'accent, sur une lentille de verre (blanc à 12 %) qui glisse d'un onglet à l'autre avec un léger rebond. La barre est une capsule de verre flottante : rayon 28, à 12 px des bords, 440 px de large au plus. Sur grand écran, capsule verticale de 72 px à gauche, à la hauteur de ses quatre entrées.
- **Liquid Glass (depuis le 19 décembre 2026, repris de Carnet) :** voile sombre, flou (14 à 24 px) avec saturation, reflet en dégradé sur le pourtour et ombres internes. Voile : fond à 60 % pour la capsule, à 72 % pour les en-têtes, Surface à 78 % pour les feuilles et la barre « Nouvelle version ». Surfaces : en-têtes fixes, barre du bas, barre « Nouvelle version », feuilles, barre et boutons ronds du lecteur, boutons ronds des pages club et ligue. Jamais sur les cartes d'articles ni sur les lignes. Pas de halo coloré. Sur iPhone et iPad, flou et reflets seulement (Safari n'accepte pas la réfraction des bords). Avec « Réduire la transparence », les voiles redeviennent pleins.
- **Premiers pas :**
  - Intro : mosaïque de logos de 64 px (rayon 18) dans un encart Surface (rayon 24), titre Anton de 32 px centré, pilule blanche « Commencer » et lien gris « Plus tard ».
  - En-tête des étapes : bouton retour rond, barre de progression en deux segments de 44 × 3 px (accent quand l'étape est atteinte, Surface haute sinon), « Passer » à droite. Titre Anton de 29 px en capitales.
  - Ligne de sélection : logo carré de 52 px (rayon 18), surtitre de 11 px en capitales (ville, ou ligue en football), nom en 15 px 600, bouton rond de 44 px. Le + sur Surface devient une coche sur fond blanc.
  - Bac des choix : logos de 48 px (rayon 16) avec une pastille blanche numérotée de 20 px, puis la pilule « Continuer ». Sans choix, la pilule passe en Surface et dit « Choisis au moins un suivi ».
  - Rangement : mêmes lignes que Mon espace, avec un bouton œil barré pour le mode sans spoiler (inversé en blanc quand il est actif).
- **Liste « Mes favoris » (Mon espace, premiers pas) :** une ligne par favori : logo de 30 px, nom en 14 px 600 avec « Club · ligue » ou « Ligue · sport » en dessous, flèches haut et bas, puis une poignée à trois traits (32 × 44 px) tout à droite. La ligne prise passe sur fond Surface et suit le doigt.
- **Page club ou ligue :**
  - En-tête sur la couleur du club (sa couleur principale) ou de la ligue, avec un texte noir ou blanc selon la clarté du fond. Il contient un bouton retour rond, l'œil sans spoiler et la pilule « Suivi » (blanche, ou noire sur un fond clair ; « Suivre » sur fond translucide si le club n'est pas suivi). Viennent ensuite la tuile du logo (64 px, rayon 18, sur sa couleur de rail), le nom en Anton 29 px, la ligue soulignée (lien vers sa page) et jusqu'à trois chiffres en Anton 20 px.
  - Sous l'en-tête, les onglets texte habituels, collants sous la barre d'état. Tout le contenu est sur le fond noir.
  - Prochain match (en tête de l'Aperçu, depuis le 21 décembre 2026) : une boîte de l'accueil d'une compétition. Titre « Prochain match » (« En direct » pendant le match), la compétition et la journée en gris, le match sur une ligne, puis le stade sous un filet.
  - Forme (en tête de l'Aperçu, depuis le 21 décembre 2026, d'après l'app de la Premier League) : une boîte avec le segment Passés / À venir à droite du titre, puis 5 colonnes égales, chacune avec la journée (« J14 », ou la date hors football) en 11 px 600 gris, le logo de l'adversaire en 32 px, son sigle suivi de « (D) » (domicile) ou « (E) » (extérieur) en 11 px 600, et une case de 28 px (rayon 8) avec le score. Victoire en blanc avec le texte noir, nul en Surface haute, défaite en simple contour, direct en contour rouge ; à venir, la date (ou l'heure hors football) sur Surface haute en gris. Ni vert ni rouge pour les résultats. Une légende dessous (« Du plus ancien au plus récent · (D) domicile, (E) extérieur »). Avant : 5 pastilles de 36 px avec la lettre V, N ou D.
  - Classement : grille `28px | 1fr | 36px | 44px | 40px`, logo de 22 px. Le club de la page et les clubs suivis sont sur fond Surface, et la dernière colonne est en gras.
  - Calendrier : grille `64px | 1fr | auto` (date, affiche, score ou heure). Une défaite est en gris, le direct en rouge.
  - Effectif (depuis le 21 décembre 2026, demande n° 28, d'après l'app de la Premier League) : une boîte `.lbx` par poste (titre « Gardiens », « Défenseurs »…), les joueurs dessous espacés de 12 px. Vignette carrée de 60 px, rayon 14, sur la couleur principale du club ; la photo ESPN cadrée en haut, sinon une silhouette grise (`#c9cacd`, noir à 20 % sur une couleur claire). À droite, le nom en 15 px 700, puis en 13 px gris le numéro en 700, un point, et le drapeau (20 × 14 px, rayon 2) avec le pays en français en football, l'âge (« 24 ans ») dans les autres sports. Avant : numéro en Anton 15 px gris, rond de 40 px, nom en 13 px 600, âge en légende.
  - Actus (deuxième onglet depuis le 21 décembre 2026, demande n° 28, d'après l'app de la Premier League) : des cartes l'une sous l'autre, 20 px d'écart. Photo 16:9 à toute la largeur, rayon 16 (fond Surface haute en attendant), puis le titre en Inter 19 px 700 sur trois lignes au plus (gris `--tx2` si lu), puis en 11 px gris le point non lu, le type en 600, la source et l'heure. Les jours en titres de 15 px 700 avec le nombre d'actus à droite en 11 px gris et un filet dessous (« Aujourd’hui », « Hier », « Mardi », puis « Dimanche 6 décembre », l'année si elle diffère). En haut « N nouvelles depuis ta visite » (13 px 600, point blanc), puis un trait « Avant ta dernière visite » (11 px 600 capitales espacées entre deux filets). En bas « Remonter le temps » (pilule) et le compte des plus anciennes, ou « Tu es au début de l’archive : date. Les actus suivantes s’ajouteront ici, sans limite de durée. » Une pilule blanche fixe « Aujourd’hui » (40 px, rayon 20) ramène en haut dès qu'on a remonté le temps.
  - Aperçu du club : chiffres de la saison sur une grille de 3 colonnes (valeur en Anton 20 px, libellé en 11 px gris, filets entre les rangées). Historique et fiche en lignes `84px | 1fr | auto` (saison ou intitulé en gris, valeur en 600).
  - Calendrier de ligue : en-tête de journée collant sous les onglets, titre en 15 px 600, dates en 11 px gris, badge « PROCHAINE » dans l'accent (22 px de haut) sur la journée qui arrive. Sous-titres de jour en surtitre, puis les lignes de match complètes (buteurs, meilleurs marqueurs, bilans). Pendant un chargement, un petit indicateur rotatif s'affiche en haut ou en bas.
- **En-têtes fixes :** plaque de Liquid Glass (couleur Fond à 72 %, flou de 20 px), le contenu passe dessous, flouté. Avant le 19 décembre 2026 : fond plein, sans transparence ni flou. Un filet doux apparaît dessous au défilement. En mode compact : barre de titre de 52 px, titre de vue en Anton 19 px, boutons icône de 36 px, tuiles du rail de 36 px (rayon 11) sans nom, barre des jours de 48 px. Les transitions durent 0,22 s.
- **Barre de page (club, ligue) :** 56 px plus la zone de la barre d'état, sur la couleur de l'en-tête. Le nom en Anton 17 px apparaît en fondu au défilement.
- **Journées d'une ligue :** chaque journée est un bloc Surface (rayon 24, marges internes de 16 px, 14 px entre deux blocs). L'en-tête du bloc reste collé sous les onglets. La prochaine journée a un contour blanc de 1 px à 45 % et le badge « PROCHAINE » dans l'accent.
- **Accueil d'une compétition (version 3, validée le 21 décembre 2026, d'après l'app de la Premier League) :** fond noir, des boîtes toutes faites sur le même modèle, chacune ne fait qu'une chose.
  - Boîte : couleur Boîte (`#000` et son filet depuis le 22 décembre 2026, `#121315` de la version 4 à cette date), rayon 24, 24 px de marge interne (20 px sous 360 px), 16 px entre deux boîtes, aucun reflet ni ombre. Titre en 19 px 600 à gauche (24 px 700 jusqu'à la version 3) ; à droite, une pilule Surface de 32 px (Surface haute jusqu'à la version 3) (rayon 16, 12 px 600 blanc, chevron) : « Tout voir », « Calendrier », ou un segment. Un sous-titre éventuel en 12 px gris sous le titre.
  - En-tête : tuile blanche de 56 px (rayon 16), pays en surtitre, nom en Anton 34 px (29 px sous 360 px, 44 px sur grand écran ; un mot qui ne tient pas, « INTERCONTINENTALE » à 320 px, réduit le titre juste assez, depuis le 22 décembre 2026), saison en gris, pilule Suivie et lien « Page complète ». Plus de chiffres clés.
  - Match sur une ligne : nom, logo de 32 px, heure ou score en Inter 20 px 700 (chiffres tabulaires), logo, nom ; la date ou l'état dessous en 11 px gris (direct en rouge, avec le point). Si un nom ne tient pas, la ligne passe au format empilé (logo de 44 px au-dessus du nom, score en 24 px) ; s'il ne tient toujours pas, le score prend sa propre ligne. Le perdant est en gris. Sous le match, un filet puis « Toute la journée · 10 matchs » ouvre la liste de la journée ; les flèches rondes de 32 px (Surface haute) remplacent alors la pilule.
  - À la une : photo en 16:9 (rayon 16), titre, type, source et heure en 11 px gris ; puis trois lignes au plus, séparées par des filets, titre à gauche et vignette carrée de 88 px (rayon 12) à droite. Aucune grille.
  - Classement : lignes de 56 px, six clubs et les clubs suivis.
  - Joueurs : cinq lignes de 76 px : rang, tuile carrée de 52 px (rayon 12) sur la couleur du club avec la photo ESPN (le logo du club quand il n'y a pas de photo), nom en 14 px 700 et club en gris, valeur en Inter 19 px 700 avec l'unité en 11 px dessous. Segment Buts / Passes déc. (Points, Rebonds, Passes en NBA).
  - Coupes (version 4) : le titre de la boîte des matchs est le tour (« 32es de finale ») ou, en phase de ligue, la journée avec « Phase de ligue » dans le sous-titre. Sous un match, une ligne en 11 px Pierre (11 px gris dans la liste dépliée) : « Match aller », « Match retour · cumul 3-2 », « Lyon qualifié aux tirs au but (4-1) ». « Encore en course » remplace le classement des coupes nationales : sous-titre « Après les 32es de finale · 32 clubs », puis les clubs en tuiles de 64 px (rayon 18) sur leur couleur, sans lien ; un club sans logo montre ses initiales dans un rond gris de 40 px. Le dernier qualifié devient « Vainqueur ». Supercoupes (demande n° 32) : mêmes boîtes, la boîte des matchs s'appelle « Finale » (« Demi-finales » en Espagne) ; une boîte sans données (À la une sans actu) disparaît.
  - Intersaison (WNBA) : la boîte des matchs montre le premier jour de la saison avec « Reprise de la saison » ; le classement a le sous-titre « Saison 2026, classement final ».
  - NCAA (23 décembre 2026) : boîte « Top 25 » (sondage AP, sous-titre « Sondage AP · semaine 8 · 22 décembre ») en lignes de 56 px, grille `3px | 20px | 12px | 1fr | 46px | 40px` (zone, rang, flèche de mouvement, équipe, bilan, points) ; les dix premiers et les équipes suivies, séparés par « ··· », puis « Voir les 25 ». Le classement a une rangée de puces de conférences qui défile (`.lhseg.ncs`, sans barre de défilement, les conférences des équipes suivies d'abord) et les colonnes Conf., Bilan et Série (`3px | 20px | 1fr | 38px | 46px | 36px`, la série disparaît à 320 px). Dans les lignes de match, le rang du Top 25 précède le nom en 11 px 700 gris. Les tuiles des équipes NCAA sont blanches (beaucoup de logos ont la couleur de leur université) ; la couleur passe au fond de l'en-tête de la page club.
  - Coupe du monde et EURO (23 décembre 2026) : en-tête « Édition 2026 » au lieu de « Saison » ; classement un groupe à la fois, une puce par lettre (A à L) avec le nom du groupe en sous-titre ; boîte « Sélections » à la place de « Clubs » ; légende des joueurs « Sur toute la compétition ». Zones : vert pour les qualifiés, bleu pour les meilleurs troisièmes, rouge pour les éliminés.
  - Compétitions des sélections (23 décembre 2026) : une seule bulle pour toutes les compétitions de sélections suivies, chevron et boîte de choix comme une ligue et ses coupes (ligne : logo, nom, confédération en petit gris). Ligue des nations : deux rangées de puces (« Ligue A » à « Ligue D », puis « A1 » à « A4 »), 8 px entre les deux, le nom du groupe en sous-titre. Amicaux : l'unité est la fenêtre internationale, titrée par son mois ; dépliée, la carte « Tes sélections » d'abord, puis les jours. Page d'une sélection : la forme montre la date (« 15/11 ») à la place de la journée.
  - Formule 1 (23 décembre 2026) : les boîtes habituelles (`bx`), Inter partout. Séance sur une ligne (`.f1sr` : nom en gras, jour en gris dessous, heure à droite). Podium en trois photos (72 px, 92 px pour le vainqueur au centre), un filet à la couleur de l'écurie dessous. Pilotes : un filet de 3 px à la couleur de l'écurie avant le rang. Constructeurs : tuiles sur deux colonnes à la couleur de l'écurie, texte noir ou blanc selon la clarté du fond. Page d'un pilote : en-tête à la couleur de son écurie, tuile blanche ; Forme en cinq cases avec le sigle du Grand Prix (« MEX ») au-dessus et les points dessous. Une boîte sans données disparaît.
  - Retirés en version 3 : la photo et les logos en filigrane derrière le match, les trois chiffres de l'en-tête, la grille d'actus en deux colonnes, le score en Anton de 62 px et les entrées en cascade.
- **Grand écran (768 px et plus) :** navigation verticale de 96 px à gauche, avec un filet à droite, et des entrées de 76 px de haut. L'Accueil est sur deux colonnes (`1fr | 340px`), la colonne d'actus étant séparée par un filet doux et collée sous l'en-tête. Les autres vues font 760 px de large.
- **Onglet Équipes d'une ligue :** une ligne par club (logo carré de 48 px sur la couleur du club, nom en 14 px 600, « Dans tes favoris » en légende), puis un bouton rond de 44 px : + sur Surface, ou coche sur fond blanc pour un club suivi. Toucher le logo ou le nom ouvre la page du club.
- **Écran vide :** seulement quand tout l'écran est vide. Un titre de 17 px, une phrase grise et une pilule blanche. Une ligne sans contenu est masquée sans message.

## Logos

- **Tailles :** 30 px dans les lignes, 48 px (tuile) dans le rail, 64 px (rayon 18) dans le centre de match. 22 px dans les lignes compactes.
- **Règles :** le logo vient du fournisseur de données (ESPN) et n'est jamais redessiné. Il est affiché en contain à environ 78 %, sur un rond Surface haute. Repli sur le sigle (3 ou 4 lettres, 700). Un logo n'est jamais seul : il est toujours accompagné du nom.

## Icônes

Uniquement en SVG au trait (épaisseur 1,8, extrémités arrondies). Aucun emoji.

## Splash

- **Décor :** fond noir.
- **Monogramme :** un F en Anton 82 px, blanc, qui monte en fondu (0,55 s, départ à 50 ms). Il remplace le sifflet dessiné au trait de l'ancienne identité SIFFLET.
- **Mot FANSIGHT :** en Anton 46 px (espacement 0,06em), les huit lettres montent l'une après l'autre (décalage de 60 ms, de 0,30 s à 0,72 s).
- **Trait Golden Rose :** 72 × 3 px (Golden Rose dans les deux thèmes, sur le noir du splash), il s'allonge à 1 s.
- **Signature :** « Scores · Actus · Direct » en capitales grises.
- **Sortie :** fondu avec un léger zoom.
- **Timing :** 1,7 s au minimum. Un toucher le passe. Version courte si l'utilisateur a réduit les animations.

## Icône d'app

- **Dessin :** le F en Anton, blanc, centré sur fond noir `#000`, avec un trait Golden Rose `#ffcc32` dessous (citron jusqu'au 23 décembre 2026). C'est l'option B, validée le 17 décembre 2026.
- **Proportions, pour une icône de côté T :** F haut de 0,56 T, remonté de 0,03 T ; trait de 0,18 T de large et de 0,028 T d'épaisseur (2 px au minimum), à 0,07 T sous le F.
- **Formats :** à la racine du dépôt : 180 px pour Apple (`apple-touch-icon.png`, iOS arrondit lui-même les coins), 192 et 512 px pour le manifeste, plus deux versions « maskable » (192 et 512 px) où tout est réduit à 80 % pour tenir dans le cercle de sécurité d'Android. Elles sont dessinées avec la vraie police Anton, sans transparence.
