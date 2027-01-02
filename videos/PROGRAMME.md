# Vidéos de pub : cinq par jour

## Fabriquer un lot (à suivre dans l'ordre)

1. `git pull`, puis `sh videos/installer.sh` (la voix ; rien à faire si elle est déjà là).
2. Prendre les cinq idées du jour dans la liste plus bas. Les dessiner dans `lots.js` et écrire voix, bruitages et légende dans `textes.json` (numéro `n` à la suite).
3. Planche de contrôle : `PLAYWRIGHT_PATH=… node videos/render.mjs <nom> <dossier>/<nom>.jpg`, la regarder, corriger les textes qui se touchent ou qui débordent.
4. Voix : essayer d'abord les phrases avec `python3 videos/voix.py --essai "…"` et garder celles qui font 0.95 ou plus, puis `python3 videos/voix.py <noms> <dossier>`.
5. Rendu (deux à la fois) : `node videos/render.mjs <nom> <dossier>/<nom>.mp4`, puis `sh videos/monter.sh <dossier> <noms>`.
6. Réécoute : `python3 videos/voix.py --ecoute <dossier>/fini/*.mp4`, puis regarder quelques images prises dans les vidéos finies.
7. Envoyer les cinq fichiers avec leur légende, cocher les idées ici, `npm test`, enregistrer sur `main`. Ne jamais mettre les MP4 dans le projet.
8. Remplir les files d'attente YouTube, TikTok et Instagram, et relever les vues (partie suivante).
9. Mettre à jour le dossier Google Drive (partie « Le dossier des vidéos »).
10. Finir le message du matin par le **récapitulatif des statistiques** (partie « Ce qui marche »).

## Nos personnages, l'accroche et les suites (demandé par le propriétaire le 2 janvier 2027)

« Nos propres personnages, de propres idées, de propres voix », pour ne pas se fondre dans la masse ; capter l'attention en une à trois secondes ; une suite prête dès qu'une vidéo fait beaucoup de vues.

**Nos personnages** (dessins dans `perso.js`, voix dans `PERSONNAGES` de `voix.py`, mélangées pour Parkavoo ; ne plus changer ni les dessins ni les voix, pour qu'on les reconnaisse) :
- **Bibi** (`bibi`), la petite voiture jaune : naïve, pressée, elle fait la bêtise. Ses essuie-glaces sont ses sourcils.
- **Madame Prune** (`prune`), l'amende en personne : une prune à casquette. Sa phrase : « Et hop, une prune ! ».
- **Pavé** (`pave`), le vieux pavé de la rue : lent, il a tout vu, il sort de la route et donne le conseil.

Dans `textes.json`, le troisième élément d'une réplique donne la voix : `[2.2, "Je vais la pousser !", "bibi"]`. Dans `lots.js`, `dialogue(D, t)` écrit les répliques, `parle(D, t, qui)` fait bouger la bouche, `choix(…)` pose la question, `secoue(…)` donne le coup de zoom. Essayer chaque phrase : `voix.py --essai bibi "…"` ; les petits mots isolés (« Hé ! », « Oh non ») se comprennent mal.

**Au moins trois vidéos sur cinq avec nos personnages**, et des situations inventées par nous : pas de format, de son ni de blague repris d'une autre chaîne.

**L'accroche, dans la première seconde :** dès la toute première image, un visage en très gros plan, le problème écrit en grand, et la voix qui part à 0,03 s. Pas d'étiquette, de logo ni de décor vide avant. Un changement de plan avant 3 s, puis toutes les 2 à 4 s. Vérifier l'image à 0 s et à 1 s.

**Les suites :** chaque matin, regarder les vues. Une vidéo qui dépasse 300 vues sur YouTube ou 100 sur Instagram dans ses 48 premières heures, ou qui repart d'un coup, a sa suite dans le lot du jour : même sujet, même sorte de titre, nouvelle question, avec nos personnages. Elle passe en premier, sous 48 h (Buffer : décaler une vidéo de 12 h 30 ; Metricool : prendre la date d'une vidéo prévue et repousser celle-ci, sans dépasser 20 par mois).

| Vidéo qui marche | Suite |
|---|---|
| 2 Devant ton propre garage | 70 Un inconnu bloque ton garage (faite) |
| 4 Le téléphone au feu rouge | 71 Arrêté avec les warnings (faite) |
| 25 Place de recharge | à faire |
| 20 Place handicapée | à faire |
| 12 Garé à l'envers (Instagram) | à faire |
| 1 Encore un tour | à faire |

**Hashtags :** cinq au maximum sur TikTok et Instagram (c'est leur limite), dont toujours #parkavoo en dernier ; sur YouTube, les mêmes plus #shorts. Des mots précis liés au sujet, pas #fyp ni #viral.

## Publier sur YouTube, TikTok et Instagram avec Buffer

**YouTube passe par Metricool, plus par Buffer** (Buffer gratuit n'y publie plus tout seul depuis le 29 décembre 2026 ; [page d'aide](https://support.buffer.com/en-us/articles/temporary-youtube-shorts-limits-Ao73PFhXaG)). Le 1er janvier 2027, le propriétaire a choisi **« Gratuit, 20 vidéos par mois »** : une par jour à 19 h, du lundi au vendredi, 20 au maximum par mois civil, sans rien lui demander.

- Marque Metricool 9403450, fuseau Europe/Paris, `createScheduledPost` : autoPublish, short, public, AUTOS_VEHICLES, pas pour les enfants, contenu IA déclaré. `media` : l'adresse publique du fichier envoyé à Buffer.
- Janvier, 20 sur 20 : 30 (le 1er, sortie), 70 (4), 71 (5), 40 (6), 15 (7), 12 (8), 44 (11), 10 (12), 45 (13), 14 (14), 60 (15), 47 (18), 50 (19), 55 (20), 52 (21), 56 (22), 61 (25), 49 (26), 35 (27), 8 (28). Une nouvelle suite prend une de ces dates (`updateScheduledPost`), et la vidéo remplacée passe en février. Février se programme à partir du 27 janvier.
- Chaque matin, vérifier avec `getScheduledPosts` que celle de la veille est sortie.

Ce qui suit sur Buffer vaut pour TikTok et Instagram.

Demandé par le propriétaire le 25 décembre : **une vidéo par jour**, publiée toute seule, sans lui redemander à chaque fois. La chaîne « Parkavoo » est reliée à son compte Buffer. Depuis le 25 décembre au soir, les comptes `parkavoo` de TikTok et d'Instagram aussi : **deux vidéos par jour** sur chacun, à sa demande.

1. Regarder ce qui est déjà publié ou programmé (`list_posts`) : jamais deux fois la même vidéo.
2. Compléter jusqu'à 10 vidéos en attente par compte (le maximum de l'offre gratuite).
3. Envoyer le fichier (`upload_asset`, puis l'adresse reçue), attendre `ready`, puis créer la publication, « contenu généré par l'IA » activé (la voix est artificielle).
4. Titre court, sous forme de question quand c'est possible. Texte : la légende de la vidéo, puis « Parkavoo, une place à vous 👉 https://parkavoo.com ».
5. Une vidéo mise en ligne ne peut plus être retirée depuis Buffer : tout vérifier avant.

Sur YouTube : 1 à 6, 20, 25 et 30 en ligne. **Depuis le 27 décembre, les questions de code passent en premier** (choix du propriétaire, ce sont les plus vues).

**Mêmes vidéos sur les trois applis (demandé par le propriétaire le 29 décembre) :** l'offre gratuite de Metricool en permet moins sur YouTube (20 par mois), et il l'a accepté le 1er janvier. TikTok et Instagram restent à deux par jour.

### TikTok et Instagram

- 10 vidéos en attente au maximum par compte, donc cinq jours d'avance : compléter à chaque lot.
- La même vidéo sur les deux, à **12 h 30** (l'appli, humour, écologie) et à **19 h 30** (question de code).
- Texte : la légende, puis « Parkavoo, une place à vous 👉 parkavoo.com ». Réutiliser le fichier déjà envoyé à Buffer pour YouTube.
- TikTok : « contenu généré par l'IA » et « contenu commercial, votre marque » activés. Instagram : Reel, montré aussi dans le fil, « contenu généré par l'IA » activé.
- Programmé jusqu'au 6 janvier : 16 et 15 (le 2), 17 et 25 (3), 70 et 30 (4), 35 (5 au soir ; **71 à ajouter le 5 à 12 h 30** dès qu'une place se libère dans Buffer), 20 et 40 (6), 18 (7 à 12 h 30), 19 (8 à 12 h 30). Ensuite, à 19 h 30 toujours une question de code (44, 45, 47, 49, 50, puis les nouvelles) et à 12 h 30 les autres dans l'ordre (21, 22, 23, 24, 26…).

### Le dossier des vidéos (Google Drive)

Demandé par le propriétaire le 26 décembre : un dossier toujours à jour avec toutes les vidéos pas encore postées. Dans son Drive : « Parkavoo – Vidéos », qui contient « Pas encore postées » et « Déjà postées ».

1. Ajouter les vidéos du jour dans « Pas encore postées » (`create_file`, le fichier donné par sa référence `sha256:…:/chemin`, type `video/mp4`). Nom : `30 - Titre court.mp4`, numéro sur deux chiffres, sans point d'interrogation.
2. Une vidéo sortie sur au moins une des trois applis passe dans « Déjà postées » (`update_file` avec le nouveau dossier). Se fier à Buffer (`list_posts`, état `sent`), pas à la date prévue. Ne rien supprimer.
3. Le dossier « Anciennes versions (ancien slogan) » garde les premières versions de 20 et 25 à 39 : ne pas les publier.
4. Vérifier le compte : les numéros des deux dossiers, sans trou ni doublon. Dire au propriétaire combien il en reste.

### Ce qui marche

**Chaque matin, un récapitulatif simple pour le propriétaire** : par appli, les vues, les « J'aime » et les commentaires de chaque vidéo en ligne, l'évolution depuis le relevé précédent, le total, puis une phrase sur ce qui marche le mieux. Buffer met les chiffres à jour une fois par jour (vers 17 h 30) : donner l'heure du relevé (`metricsUpdatedAt`), et dire quand rien n'a bougé. Ajouter chaque nouveau relevé ci-dessous.

Buffer donne les vues, les « J'aime » et les commentaires (`list_posts` avec `includeMetrics`). Comparer des vidéos en ligne depuis le même temps.

| Relevé du 25 décembre, 17 h 35 | En ligne depuis | Vues | J'aime |
|---|---|---|---|
| 1 Encore un tour (l'appli) | 28 h | 815 | 12 |
| 2 Devant ton propre garage (code) | 24 h | 985 | 11 |
| 3 Les 3 types de conducteurs (humour) | 5 h | 257 | 3 |
| 4 Le téléphone au feu rouge (code) | 5 h | 691 | 14 |

Premier signe, à confirmer avec plus de vidéos : les questions de code sont devant.

| Relevé du 26 décembre au soir | YouTube (22 h 19) | Instagram (22 h 37) | TikTok (21 h 37) |
|---|---|---|---|
| 1 Encore un tour (l'appli) | 1 061 vues, 12 J'aime | 125 vues, 5 J'aime | 0 vue |
| 2 Devant ton propre garage (code) | 1 161 vues, 6 J'aime | 20 vues, 0 J'aime | 0 vue |
| 3 Les 3 types de conducteurs (humour) | 507 vues, 5 J'aime | | |
| 4 Le téléphone au feu rouge (code) | 914 vues, 13 J'aime | | |
| 5 La voiture qui pollue pour rien (écologie) | 122 vues, 1 J'aime | | |

Aucun commentaire. TikTok affichait encore zéro vue : à surveiller.

| Relevé de la nuit du 27 au 28 décembre | YouTube (28, 3 h 27) | Instagram (27, 22 h 42) | TikTok (27, 20 h 37) |
|---|---|---|---|
| 1 Encore un tour (l'appli) | 1 060 vues, 12 J'aime | 149 vues, 5 J'aime | 0 vue |
| 2 Devant ton propre garage (code) | 1 166 vues, 6 J'aime | 106 vues, 0 J'aime | 0 vue |
| 3 Les 3 types de conducteurs (humour) | 638 vues, 5 J'aime | 94 vues, 0 J'aime | 0 vue |
| 4 Le téléphone au feu rouge (code) | 1 168 vues, 15 J'aime | 9 vues, 1 J'aime | 0 vue |
| 5 La voiture qui pollue pour rien (écologie) | 296 vues, 2 J'aime | | |
| 6 Combien de jours à la même place (code) | 1 vue, 1 J'aime | | |

Aucun commentaire. TikTok : les 4 vidéos sont bien sur le profil public, mais toujours sans vue ni J'aime. La 6 n'a presque pas démarré sur YouTube (8 h après sa sortie) : à revoir au relevé suivant.

| Relevé du 28 décembre au soir | YouTube | Instagram (22 h 48) | TikTok (19 h 38) |
|---|---|---|---|
| 1 Encore un tour (l'appli) | pas mis à jour | 149 vues, 5 J'aime | 0 vue |
| 2 Devant ton propre garage (code) | pas mis à jour | 106 vues, 0 J'aime | 0 vue |
| 3 Les 3 types de conducteurs (humour) | pas mis à jour | 113 vues, 0 J'aime | 0 vue |
| 4 Le téléphone au feu rouge (code) | pas mis à jour | 42 vues, 3 J'aime | 0 vue |
| 5 La voiture qui pollue pour rien (écologie) | pas mis à jour | 4 vues, 0 J'aime | 0 vue |
| 6 Combien de jours à la même place (code) | pas mis à jour | 46 vues, 0 J'aime | 0 vue |
| 20 Place handicapée (code) | sortie à 19 h 11, 0 vue à 19 h 14 | | |

Aucun commentaire. Pour YouTube, Buffer en était encore au relevé du 28 décembre à 3 h 27.

| Relevé du 29 au 30 décembre | YouTube (chaîne, 30, 7 h 09 ; * Buffer, 29, 9 h 03) | Instagram (29, 22 h 55) | TikTok (29, 18 h 40) |
|---|---|---|---|
| 1 Encore un tour | 1 060* vues, 12 J'aime | 149, 5 | 0 |
| 2 Garage (code) | 1 166*, 6 | 106, 0 | 0 |
| 3 Les 3 conducteurs | 639, 5 | 113, 0 | 0 |
| 4 Téléphone (code) | 1 169*, 15 | 42, 3 | 0 |
| 5 La voiture qui pollue | 321, 2 | 14, 1 | 0 |
| 6 Même place (code) | 1, 1 | 109, 0 | 0 |
| 7 Le petit geste | pas sortie | 6, 0 | 0 |
| 8 Double file (code) | échec Buffer | 11, 0 | pas de relevé |
| 20 Place handicapée (code) | 287, 1 | pas sortie | pas sortie |

| Relevé du 30 au 31 décembre | YouTube (chaîne, 31, 7 h 09 ; * Buffer, 30, 15 h 04) | Instagram (30, 23 h 01) | TikTok (30, 17 h 46) |
|---|---|---|---|
| 1 Encore un tour | 1 060* vues, 12 J'aime | 149, 5 | 0 |
| 2 Garage (code) | 1 167*, 6 | 106, 0 | 0 |
| 3 Les 3 conducteurs | 639, 5 | 113, 0 | 0 |
| 4 Téléphone (code) | 1 170*, 15 | 42, 3 | 0 |
| 5 La voiture qui pollue | 322, 3 | 14, 1 | 0 |
| 6 Même place (code) | 1, 1 | 109, 0 | 0 |
| 7 Le petit geste | pas sortie | 9, 0 | 0 |
| 8 Double file (code) | échec Buffer | 27, 0 | 0 |
| 9 Vrai ou faux | pas sortie | 0, 0 | 0 |
| 10 Trottoir (code) | pas sortie | 7, 0 | pas de relevé |
| 20 Place handicapée (code) | 344, 2 | pas sortie | pas sortie |

TikTok : vraiment 0 vue, le propriétaire le voit aussi (30 décembre). Compte public créé le 25 décembre, vidéo 1 publique, ni bloquée ni en examen. Conseillé : TikTok Studio > Vérification du compte, et publier la n° 24 à la main pour comparer (ne pas la remettre dans Buffer TikTok si c'est fait).

| Relevé du 31 décembre au 1er janvier | YouTube (Buffer, 31, 21 h 25 ; + chaîne, 1er, 7 h 09) | Instagram (31, 23 h 08) | TikTok (31, 16 h 48) |
|---|---|---|---|
| 1 Encore un tour | 1 061 vues, 12 J'aime | 149, 5 | 0 |
| 2 Garage (code) | 1 167, 6 | 106, 0 | 0 |
| 3 Les 3 conducteurs | 639, 5 | 113, 0 | 0 |
| 4 Téléphone (code) | 1 170, 15 | 42, 3 | 0 |
| 5 La voiture qui pollue | 322, 3 | 14, 1 | 0 |
| 6 Même place (code) | 1, 1 | 109, 0 | 0 |
| 7 Le petit geste | pas sortie | 9, 0 | 0 |
| 8 Double file (code) | échec Buffer | 27, 0 | 0 |
| 9 Vrai ou faux | pas sortie | 0, 0 | 0 |
| 10 Trottoir (code) | échec Buffer | 22, 0 | 0 |
| 11 Je me suis garé où | pas sortie | 5, 0 | 0 |
| 12 À l'envers (code) | pas sortie | 7, 0 | pas de relevé |
| 20 Place handicapée (code) | 347+, 2 | pas sortie | pas sortie |
| 25 Recharge (code) | 274+ en 12 h (Metricool) | pas sortie | pas sortie |

YouTube : l'essai Metricool a réussi (n° 25, sortie seule le 31 décembre à 19 h 09).

| Relevé du 1er au 2 janvier | YouTube (Buffer, 2, 4 h 10 ; + chaîne, 7 h 08) | Instagram (1er, 23 h 13) | TikTok (1er, 15 h 50) |
|---|---|---|---|
| 1 Encore un tour | 1 062 vues, 12 J'aime | 149, 5 | 0 |
| 2 Garage (code) | 1 168, 6 | 106, 0 | 0 |
| 3 Les 3 conducteurs | 639, 5 | 113, 0 | 0 |
| 4 Téléphone (code) | 1 171, 15 | 42, 3 | 0 |
| 5 La voiture qui pollue | 322, 3 | 14, 1 | 0 |
| 6 Même place (code) | 1, 1 | 109, 0 | 0 |
| 7 Le petit geste | pas sortie | 9, 0 | 0 |
| 8 Double file (code) | pas sortie | 27, 0 | 0 |
| 9 Vrai ou faux | pas sortie | 0, 0 | 0 |
| 10 Trottoir (code) | pas sortie | 22, 0 | 0 |
| 11 Je me suis garé où | pas sortie | 44, 0 | 0 |
| 12 À l'envers (code) | pas sortie | 113, 0 | 0 |
| 13 10 000 numéros | pas sortie | 3, 0 | 0 |
| 14 Passage piéton (code) | pas sortie | 29, 1 (4 h) | pas de relevé |
| 20 Place handicapée (code) | 347, 2 | pas sortie | pas sortie |
| 25 Recharge (code) | 448+, 3 | pas sortie | pas sortie |
| 30 Piste cyclable (code) | 2+ en 12 h, à surveiller (comme la 6) | pas sortie | pas sortie |

## Règles

- Chaque vidéo rappelle le principe : **celui qui part prévient celui qui cherche**.
- **Slogan, depuis le 27 décembre : « Parkavoo, une place à vous »** (choix du propriétaire ; avant : « Je pars, tu te gares », à ne plus utiliser). Les vidéos 20 et 25 à 39 ont été refaites avec lui ; 1 à 19 et 21 à 24 n'ont pas de slogan dans l'image. Chaque vidéo finit par `fin(t, a, question)` (logo, slogan, parkavoo.com) et non plus par `endcard` ; une question de code se fait avec `question({…})` et non plus `quiz({…})`. La voix dit « Parkavoo, une place à vous. » environ 0,4 s après le début de la fin, puis « C'est gratuit, sur Parkavoo point com. ». Garder 4,5 à 5,5 s pour la fin. Une question aux spectateurs se met en haut de la fin (et dans la légende).
- **QR code à la fin, à l'essai depuis le 27 décembre** (idée du propriétaire) : `fin()` le dessine tout seul, vers https://parkavoo.com, avec l'adresse en grand à côté pour ceux qui regardent sur leur téléphone. Après tout changement de la fin, vérifier qu'un lecteur de QR code lit bien une image de la vidéo finie. Déjà dans 20, 25 à 39 et dans toutes les vidéos à partir de la 40.
- 18 à 25 secondes, une accroche dans les deux premières, une question à la fin quand c'est possible.
- Varier dans un même lot : l'ambiance (`sky` : nuit, soir, jour), le format et l'accroche. Pas deux vidéos qui se ressemblent.
- **Rien d'inventé** : aucun chiffre d'utilisateurs, aucun avis, aucune promesse de place garantie. Une règle du code de la route se vérifie sur au moins deux sources avant de l'utiliser.
- On ne montre que des fonctions qui existent dans l'appli, avec de vraies captures (`shots/`). Les points se gagnent en aidant et rendent prioritaire quand plusieurs conducteurs veulent la même place ; ils ne s'achètent pas. Un don ou la carte de fondateur, eux, ne donnent ni points ni priorité.
- Personne ne touche son téléphone en conduisant : l'appli s'utilise à l'arrêt.
- Bruitage `klaxon` : à garder bas, et jamais pendant un mot important (la réécoute le montre tout de suite). Une voix rendue plus aiguë se comprend moins bien.
- Pas de vraie personne, pas de marque, pas de musique (elle s'ajoute dans TikTok).
- **Le style du premier lot (15 à 19) est validé : le garder.** Avec un peu d'humour de temps en temps : environ deux vidéos sur cinq vraiment drôles, et un petit clin d'œil possible dans les autres. Un humour gentil, sur les galères de tout le monde (jamais sur une personne, un quartier ou un handicap). La question du code et le principe de l'appli restent clairs.
- Tutoiement, phrases courtes. « sur Parkavoo point com » se comprend mieux que « Parkavoo point com » tout seul.

## Règles du code déjà vérifiées

| Sujet | Règle | Amende |
|---|---|---|
| Devant un garage, même le sien | R417-10 | 35 € |
| Double file | R417-10 | 35 € |
| Place de recharge sans recharger | R417-10 | 35 € |
| Arrêt de bus, même pour déposer quelqu'un | R417-10 | 35 € |
| Place de livraison, hors des heures indiquées sur place | R417-10 | 35 € |
| Devant une bouche d'incendie | R417-11 | 135 € |
| Dormir dans sa voiture bien garée | pas interdit par le Code ; des villes l'interdisent (Paris) | souvent 35 € dans ces villes |
| Quitter sa place sans clignotant | R412-10 | 35 € et 3 points |
| Contresens du stationnement | R417-1 | 35 € |
| Plus de 7 jours au même endroit | R417-12 | 35 € |
| Trottoir, passage piéton | R417-11 | 135 € |
| Place handicapée sans la carte, même un simple arrêt | R417-11 | 135 € |
| Piste ou bande cyclable, même un simple arrêt | R417-11 | 135 € |
| Téléphone en main, même au feu rouge | R412-6-1 | 135 € et 3 points |
| Klaxon en ville sans danger immédiat | R416-1 | 35 € |
| Délit de fuite, même pour une voiture garée rayée | L231-1 et Code pénal 434-10 | jusqu'à 3 ans de prison, 75 000 € et 6 points |
| Place dans la rue devant chez soi | domaine public : pas de place réservée au riverain | aucune (sauf entrée de garage : 35 €) |
| Une seule oreillette au volant | R412-6-1 | 135 € et 3 points |
| Voiture immobile mais en état de rouler | assurance obligatoire (pas le Code de la route) | jusqu'à 3 750 € |
| Moteur allumé, voiture garée | R318-1 et arrêté du 12 novembre 1963 | 135 € |
| Manger en conduisant | pas interdit en soi ; R412-6 si ça gêne pour manœuvrer | 35 €, aucun point |
| Téléphone en main, arrêté au bord de la route, même moteur coupé et warnings | R412-6-1, Cour de cassation 2 février 2018 ; permis seulement garé sur une vraie place, moteur coupé, ou en panne | 135 € et 3 points |
| Voiture d'un inconnu devant ton garage | appeler la police municipale (ou la gendarmerie), qui peut demander la fourrière ; ne pas la déplacer soi-même | 35 € pour elle |
| Mégot ou déchet jeté dans la rue | Code pénal R634-2 (pas le Code de la route) | 135 € |

## Idées

Fait : place, voiture, fondateur, garage, telephone, semaine, double, trottoir, passage, contresens, ecologie, geste, vraifaux, types (1 à 14) ; moteur, phrases, vieplace, course, soir (15 à 19) ; carte, excuses, messages, cles, defi (20 à 24) ; borne, gps, rue, depart, pires (25 à 29) ; piste, bavardes, rdv, signaler, prefere (30 à 34) ; klaxon, creneau, chaine, laquelle, devinette (35 à 39) ; arretbus, meteo, dimanche, numero, clignote (40 à 44) ; dormir, espoir, livraison, note, vraifaux2 (45 à 49) ; disque, jeu, portiere, voisins, quinze (50 à 54) ; fuite, devant, calcul, plombier, vieplace2 (55 à 59) ; oreillette, augarage, visite, anniversaire, priorite (60 à 64) ; sandwich, megot, etapes, film, charade (65 à 69) ; garage2, feu2 (70 et 71, les premières avec nos personnages).

**Jour 1**
- [x] Question : une place handicapé « juste deux minutes » ? (vérifié)
- [x] Humour : les excuses quand on arrive en retard parce qu'on cherchait une place
- [x] Histoire : la discussion par messages « T'es où ? — Je me gare. » vingt minutes plus tard
- [x] Appli : retrouver sa voiture garée, guidé à pied
- [x] Défi : trouve la place libre dans l'image avant la fin du compte à rebours

**Jour 2**
- [x] Question : se garer sur une place de recharge sans recharger ? (vérifié ; remplace « garder une place debout pour un ami », règle introuvable dans deux sources françaises)
- [x] Humour : le GPS qui s'énerve au dixième tour
- [x] Histoire : une journée vue par une rue, de 7 h à 22 h
- [x] Appli : annoncer son départ, étape par étape
- [x] Classement : les pires moments pour chercher une place

**Jour 3**
- [x] Question : se garer sur une piste cyclable juste une minute ? (vérifié)
- [x] Humour : les voitures garées discutent entre elles
- [x] Histoire : le premier rendez-vous, l'un attend, l'autre tourne
- [x] Appli : signaler une place libre qu'on voit en marchant
- [x] Choix : tu préfères tourner vingt minutes ou te garer à vingt minutes à pied ?

**Jour 4**
- [x] Question : klaxonner en ville pour presser quelqu'un qui part ? (vérifié)
- [x] Humour : le commentateur sportif raconte un créneau
- [x] Histoire : la chaîne, chacun prend la place de l'autre
- [x] Appli : reconnaître la voiture grâce à la couleur, au modèle et à la plaque
- [x] Devinette : « On me cherche tous les soirs, qui suis-je ? »

Depuis le 27 décembre : **deux questions de code par jour au lieu d'une** (choix du propriétaire). Sujets à vérifier sur deux sources avant usage : ouvrir sa portière sans regarder (R417-7, 11 €, les passagers aussi : montant trouvé dans une seule source), sortie de stationnement et priorité.

**Jour 5**
- [x] Question : s'arrêter sur un arrêt de bus pour déposer quelqu'un ? (vérifié)
- [x] Humour : bulletin météo des places de parking
- [x] Histoire : dimanche soir, retour de week-end, voiture pleine
- [x] Appli : la carte de membre fondateur, numérotée
- [x] Deuxième question de code : quitter sa place sans clignotant, combien de points ? (vérifié)

**Jour 6**
- [x] Question : dormir dans sa voiture garée ? (vérifié)
- [x] Humour : le clignotant qui espère
- [x] Deuxième question de code : la place de livraison (vérifié)
- [x] Appli : noter le conducteur après l'échange
- [x] Vrai ou faux, deuxième partie (vérifié)

**Jour 7**
- [x] Question : la zone bleue sans disque (vérifié)
- [x] Humour : si chercher une place était un jeu vidéo
- [x] Deuxième question de code : ouvrir sa portière sans regarder, 11 € (vérifié)
- [x] Appli : inviter ses voisins pour que ça marche dans sa rue
- [x] Résumé : Parkavoo expliqué en quinze secondes

**Jour 8** (31 décembre ; le propriétaire a choisi le 30 décembre « 5 nouvelles par jour » jusqu'au 6 janvier)
- [x] Question : rayer une voiture garée et partir, le délit de fuite (vérifié)
- [x] Deuxième question : la place dans la rue devant chez soi, elle est à toi ? (vérifié ; étiquette « LE SAVAIS-TU ? », ce n'est pas le Code de la route)
- [x] Calcul : dix minutes par jour à chercher, 60 h par an (10 × 365 = 3 650 min)
- [x] Histoire drôle : le plombier cherche une place pendant que l'eau monte
- [x] Histoire : la place parle, deuxième épisode (ses trois sortes de conducteurs)

**Jour 9** (1er janvier)
- [x] Question : une seule oreillette au volant (vérifié)
- [x] Deuxième question : la voiture qui dort au garage, à assurer quand même ? (vérifié ; étiquette « LE SAVAIS-TU ? »)
- [x] Humour : la visite d'une place, façon agence immobilière
- [x] Histoire drôle : l'anniversaire surprise, l'invitée cherche une place
- [x] Appli : deux conducteurs pour une place, qui passe d'abord (règles de `sortCandidates`)

**Jour 10** (2 janvier)
- [x] Question : un sandwich en conduisant (vérifié)
- [x] Deuxième question : le mégot jeté par la fenêtre (vérifié ; étiquette « LE SAVAIS-TU ? »)
- [x] Humour : on te prend ta place, les 5 étapes
- [x] Humour : « La Dernière Place », la bande-annonce
- [x] Jeu : la charade (pars + king)

**En réserve**
- Écarté : le pare-brise givré (article et montant différents selon les sources : 35, 68 ou 135 €)
- [ ] À trouver chaque matin, en suivant ce qui marche le mieux (les questions de code)
