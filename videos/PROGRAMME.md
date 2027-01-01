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

## Publier sur YouTube, TikTok et Instagram avec Buffer

**Depuis le 29 décembre 2026, Buffer gratuit ne publie plus tout seul sur YouTube** ([page d'aide de Buffer](https://support.buffer.com/en-us/articles/temporary-youtube-shorts-limits-Ao73PFhXaG)) : limite « temporaire », sans date de fin. La n° 8 a échoué le 29 au soir, et les huit Shorts encore dans la file (25, 10, 30, 12, 35, 14, 15, 40) vont échouer aussi. Toute création ou modification est refusée (« maximum par jour (0) »). Restent : YouTube Studio (le propriétaire programme lui-même, dossier Drive `1_xtzHQr1tcIOKwOVPIg7YxHHACB-ZF8G`, 17 vidéos), « Notify Me » ou l'offre payante. S'il passe par YouTube Studio, vider la file YouTube de Buffer pour éviter les doublons. TikTok et Instagram ne sont pas touchés. Ce qui suit sur YouTube vaut pour le jour où Buffer le permettra de nouveau.

Demandé par le propriétaire le 25 décembre : **une vidéo par jour**, publiée toute seule, sans lui redemander à chaque fois. La chaîne « Parkavoo » est reliée à son compte Buffer. Depuis le 25 décembre au soir, les comptes `parkavoo` de TikTok et d'Instagram aussi : **deux vidéos par jour** sur chacun, à sa demande.

1. Regarder ce qui est déjà publié ou programmé (`list_posts`) : jamais deux fois la même vidéo.
2. Compléter jusqu'à 10 vidéos en attente (le maximum de l'offre gratuite). **Buffer gratuit n'accepte qu'un Short par jour, et un seul par 24 heures** : programmer vers 19 h, chaque jour 2 minutes plus tard que la veille, pour toujours garder plus de 24 heures d'écart. Ne pas suivre le calendrier de la chaîne, ses heures sont parfois trop proches.
3. Envoyer le fichier (`upload_asset`, puis l'adresse reçue), attendre `ready`, puis créer la publication : Short public, catégorie 2 (Autos), pas pour les enfants, « contenu généré par l'IA » activé (la voix est artificielle).
4. Titre court, sous forme de question quand c'est possible. Texte : la légende de la vidéo, puis « Parkavoo, une place à vous 👉 https://parkavoo.com ».
5. Une vidéo mise en ligne ne peut plus être retirée depuis Buffer : tout vérifier avant.

Publié ou programmé : 1 à 4 (en ligne, mises par le propriétaire) ; 5, 6 et 20 (en ligne) ; le reste ci-dessous. **Depuis le 27 décembre, les questions de code passent en premier** (choix du propriétaire, ce sont les plus vues) : sur YouTube, une question de code chaque jour tant qu'il y en a en stock. File actuelle : 8, 25, 10, 30, 12, 35, 14, 15, 40 (jusqu'au 6 janvier, 19 h 22). Ensuite : 44 (le 7 janvier à 19 h 24 ; refusée par Buffer le 29 décembre, « maximum par jour (0) », à réessayer), 45, 47, 49, les nouvelles questions de code, puis, quand il n'y en a plus, les autres (7, 9, 11, 13, 16 à 19, 21 à 24, 26 à 29, 31 à 34, 36 à 39, 41 à 43, 46, 48). Le propriétaire a choisi de rester à une vidéo par jour (Buffer gratuit n'en permet pas deux sur YouTube).

**Mêmes vidéos sur les trois applis (demandé par le propriétaire le 29 décembre) :** autant de vidéos, et les mêmes, sur YouTube, TikTok et Instagram, au rythme le plus élevé possible, donc deux par jour. Buffer gratuit reste à un Short par 24 heures. La deuxième vidéo YouTube (12 h 30) passe par YouTube Studio, si le propriétaire veut bien la programmer lui-même (proposé le 29 décembre, réponse à venir). Dossier Drive `1_xtzHQr1tcIOKwOVPIg7YxHHACB-ZF8G`, copies des n° 7, 9, 11, 13, 16, 17, 18, 19 (une par jour, du 30 décembre au 6 janvier). Pour que les trois comptes aient les mêmes vidéos le 6 janvier au soir, programmer sur TikTok et Instagram : 3 janvier 17 et 25 (déjà programmées) ; 4 janvier 18 et 30 ; 5 janvier 19 et 35 (4 et 5 janvier : fait) ; 6 janvier 20 et 40 (12 h 30 et 19 h 30). Vérifier sur la page de la chaîne que les vidéos de Studio sont sorties. Ne pas remettre dans Buffer YouTube une vidéo déjà passée par Studio.

### TikTok et Instagram

- 10 vidéos en attente au maximum par compte, donc cinq jours d'avance : compléter à chaque lot.
- La même vidéo sur les deux, à **12 h 30** (l'appli, humour, écologie) et à **19 h 30** (question de code).
- Texte : la légende, puis « Parkavoo, une place à vous 👉 parkavoo.com ». Réutiliser le fichier déjà envoyé à Buffer pour YouTube.
- TikTok : « contenu généré par l'IA » et « contenu commercial, votre marque » activés. Instagram : Reel, montré aussi dans le fil, « contenu généré par l'IA » activé.
- Programmé : 1 à 16, du 26 décembre au 2 janvier. **La suite, à partir du 3 janvier : 17 à 12 h 30, 20 à 19 h 30**, puis à 19 h 30 toujours une question de code (25, 30, 35, 40, 44, 45, 47, 49, puis les nouvelles) et à 12 h 30 les autres dans l'ordre (18, 19, 21…).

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

YouTube : **l'essai Metricool a réussi** (n° 25, sortie seule le 31 décembre à 19 h 09). Gratuit : 20 publications par mois civil. Le rythme (gratuit ou payant) a été demandé au propriétaire ; ne rien programmer dans Metricool avant sa réponse. Ensuite : vider la file YouTube de Buffer, puis programmer d'abord les questions de code.

Avant l'essai : le propriétaire veut une solution **automatique**. Metricool (20 publications par mois en gratuit) est relié à Claude depuis le 30 ou 31 décembre ; faire un essai avec une vidéo avant le reste, puis vider la file YouTube de Buffer. Buffer payant : environ 15 $ par mois (trois comptes).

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

## Idées

Fait : place, voiture, fondateur, garage, telephone, semaine, double, trottoir, passage, contresens, ecologie, geste, vraifaux, types (1 à 14) ; moteur, phrases, vieplace, course, soir (15 à 19) ; carte, excuses, messages, cles, defi (20 à 24) ; borne, gps, rue, depart, pires (25 à 29) ; piste, bavardes, rdv, signaler, prefere (30 à 34) ; klaxon, creneau, chaine, laquelle, devinette (35 à 39) ; arretbus, meteo, dimanche, numero, clignote (40 à 44) ; dormir, espoir, livraison, note, vraifaux2 (45 à 49) ; disque, jeu, portiere, voisins, quinze (50 à 54) ; fuite, devant, calcul, plombier, vieplace2 (55 à 59) ; oreillette, augarage, visite, anniversaire, priorite (60 à 64).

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

**En réserve**
- Écarté : le pare-brise givré (article et montant différents selon les sources : 35, 68 ou 135 €)
- [ ] À trouver chaque matin, en suivant ce qui marche le mieux (les questions de code)
